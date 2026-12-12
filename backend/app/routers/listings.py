"""Annonces : CRUD + recherche"""
import re
from typing import Literal, Optional

from bson import Decimal128, ObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Response, status

from app import graph_sync
from app.db import neo4j_db
from app.db.mongo import db
from app.db.redis_db import r
from app.routers.recommendations import invalidate_cache, refresh_cache, warm_cache
from app.schemas.listing import ListingOut, ListingCreate, ListingUpdate
from app.security import get_current_user, get_optional_user
from app.serializers import listings_out
from app.utils import best_effort, now, to_oid

router = APIRouter(prefix="/listings", tags=["listings"])

W_SEARCH = 1  # poids d'un filtre de recherche dans les intérêts (favori : 5, inscription : 2)

# Première consultation -> nouvelle relation (compte dans le signal "affinité"),
# consultations suivantes -> compteur incrémenté
VIEWED_Q = """
MATCH (u:User {id: $uid}), (p:Product {id: $pid})
OPTIONAL MATCH (u)-[old:VIEWED]->(p)
WITH u, p, old IS NULL AS created
MERGE (u)-[v:VIEWED]->(p)
ON CREATE SET v.viewCount = 1, v.lastViewedAt = datetime()
ON MATCH SET v.viewCount = coalesce(v.viewCount, 0) + 1, v.lastViewedAt = datetime()
RETURN created
"""

SORTS = {
    "relevance": [("createdAt", -1), ("_id", -1)],
    "recent": [("createdAt", -1), ("_id", -1)],
    "price_asc": [("price", 1), ("_id", -1)],
    "price_desc": [("price", -1), ("_id", -1)],
}


def _dec(value) -> Decimal128:
    return Decimal128(str(value))


def _ensure_refs(category_id=None, brand_id=None, condition_id=None):
    """Pas de clés étrangères dans Mongo : vérification manuelle."""
    for coll, value, label in (("categories", category_id, "Catégorie"),
                               ("brands", brand_id, "Marque"),
                               ("conditions", condition_id, "État")):
        if value is not None and db[coll].count_documents({"_id": value}, limit=1) == 0:
            raise HTTPException(422, f"{label} inconnue")


def _get_or_404(listing_id: str) -> dict:
    oid = to_oid(listing_id)
    doc = db.listings.find_one({"_id": oid}) if oid else None
    if not doc or doc["status"] == "deleted":
        raise HTTPException(404, "Annonce introuvable")
    return doc


def _check_owner(doc: dict, user: dict):
    if doc["sellerId"] != user["_id"]:
        raise HTTPException(403, "Vous n'êtes pas le vendeur de cette annonce")


# route pour recuperer la liste des marques dans mongodb
@router.get("/brands")
def get_brands():
    brands = db.brands.find().sort("name", 1)
    resultat = []
    for brand in brands:
        resultat.append({
            "id": brand["_id"],
            "name": brand["name"],
            "slug": brand.get("slug", ""),
        })
    return resultat

# route pour recuperer la liste des etats dans mongodb
@router.get("/conditions")
def get_conditions():
    conditions = db.conditions.find().sort("_id", 1)
    resultat = []
    for cond in conditions:
        resultat.append({
            "id": cond["_id"],
            "name": cond.get("label", ""),
            "slug": cond.get("slug", ""),
        })
    return resultat

def _record_search(user_id: str, category: int | None, brand: int | None):
    pipe = r.pipeline()
    if category is not None:
        pipe.zincrby(f"user:{user_id}:interest:category", W_SEARCH, category)
    if brand is not None:
        pipe.zincrby(f"user:{user_id}:interest:brand", W_SEARCH, brand)
    pipe.execute()


def _record_view(user: dict, listing_id: str):
    """Tâche de fond : relation VIEWED dans Neo4j ; à la première consultation,
    le signal "affinité" change, donc les recommandations sont recalculées."""
    rows = neo4j_db.run(VIEWED_Q, uid=str(user["_id"]), pid=listing_id)
    if rows and rows[0]["created"]:
        invalidate_cache(str(user["_id"]))
        warm_cache(user)


# route de recherche avec tous les filtres combines
@router.get("/search", response_model=list[ListingOut], response_model_exclude_none=True)
def search_listings(
    background: BackgroundTasks,
    q: Optional[str] = Query(None),
    category: Optional[int] = Query(None),
    brand: Optional[int] = Query(None),
    condition: Optional[int] = Query(None),
    minPrice: Optional[float] = Query(None, ge=0),
    maxPrice: Optional[float] = Query(None, ge=0),
    city: Optional[str] = Query(None),
    sort: Literal["relevance", "recent", "price_asc", "price_desc"] = Query("recent"),
    limit: int = Query(60, ge=1, le=100),
    skip: int = Query(0, ge=0),
    user: dict | None = Depends(get_optional_user),
):
    filtre = {"status": "active"}

    # Utilisateur connecté qui filtre par catégorie / marque : intérêt renforcé dans Redis.
    # Seulement sur la première page, pour ne pas compter deux fois la même recherche.
    if user is not None and skip == 0 and (category is not None or brand is not None):
        best_effort(_record_search, str(user["_id"]), category, brand)
        refresh_cache(user, background)

    # requete cypher sur neo4j pour trouver les produits selon la categorie ou la marque
    if category is not None or brand is not None:
        requete_cypher = """
        MATCH (p:Product {status: 'active'})
        WHERE ($cat_id IS NULL OR EXISTS { (p)-[:IN_CATEGORY]->(:Category {id: $cat_id}) })
          AND ($brand_id IS NULL OR EXISTS { (p)-[:HAS_BRAND]->(:Brand {id: $brand_id}) })
        RETURN p.id AS id
        """
        lignes = neo4j_db.run(requete_cypher, cat_id=category, brand_id=brand)

        # on transforme les id en objectid pour pouvoir chercher dans mongodb
        ids_produits = []
        for ligne in lignes:
            ids_produits.append(ObjectId(ligne["id"]))

        if len(ids_produits) == 0:
            return []

        filtre["_id"] = {"$in": ids_produits}

    # filtre mongodb pour chercher le mot cle dans le titre ou la description
    if q is not None and q.strip() != "":
        mot = re.escape(q.strip())
        filtre["$or"] = [
            {"title": {"$regex": mot, "$options": "i"}},
            {"description": {"$regex": mot, "$options": "i"}},
        ]

    # filtre mongodb pour la fourchette de prix
    if minPrice is not None or maxPrice is not None:
        filtre["price"] = {}
        if minPrice is not None:
            filtre["price"]["$gte"] = _dec(minPrice)
        if maxPrice is not None:
            filtre["price"]["$lte"] = _dec(maxPrice)

    # filtre mongodb pour l etat de l annonce
    if condition is not None:
        filtre["conditionId"] = condition

    # filtre mongodb pour la ville
    if city is not None and city.strip() != "":
        ville = re.escape(city.strip())
        filtre["location.city"] = {"$regex": ville, "$options": "i"}

    # execution de la requete mongodb avec le tri et la limite de resultats
    docs = (
        db.listings.find(filtre)
        .sort(SORTS[sort])
        .skip(skip)
        .limit(limit)
    )
    return listings_out(list(docs))


@router.get("", response_model=list[ListingOut], response_model_exclude_none=True)
def get_listings(
    limit: int = Query(12, ge=1, le=100),
    page: int = Query(1, ge=1),
):
    pipeline = [
        {"$match": {"status": {"$in": ["active", "sold"]}}},
        {"$addFields": {"_soldRank": {"$cond": [{"$eq": ["$status", "sold"]}, 1, 0]}}},
        {"$sort": {"_soldRank": 1, "createdAt": -1, "_id": -1}},
        {"$skip": (page - 1) * limit},
        {"$limit": limit},
    ]
    return listings_out(list(db.listings.aggregate(pipeline)))


@router.get("/{listing_id}", response_model=ListingOut, response_model_exclude_none=True)
def get_listing(listing_id: str, background: BackgroundTasks,
                user: dict | None = Depends(get_optional_user)):
    doc = _get_or_404(listing_id)
    if user is not None and doc["sellerId"] != user["_id"]:
        background.add_task(best_effort, _record_view, user, str(doc["_id"]))
    return listings_out([doc])[0]


@router.post("", response_model=ListingOut, response_model_exclude_none=True,
             status_code=status.HTTP_201_CREATED)
def create_listing(payload: ListingCreate, user: dict = Depends(get_current_user)):
    _ensure_refs(payload.categoryId, payload.brandId, payload.conditionId)
    doc = {
        "title": payload.title.strip(),
        "description": payload.description,
        "price": _dec(payload.price),
        "categoryId": payload.categoryId,
        "brandId": payload.brandId,
        "conditionId": payload.conditionId,
        "images": payload.images,
        "location": payload.location.model_dump() if payload.location
                    else {"city": user.get("city", ""), "postalCode": ""},
        "sellerId": user["_id"],
        "status": "active",
        "createdAt": now(),
    }
    doc["_id"] = db.listings.insert_one(doc).inserted_id
    best_effort(graph_sync.publish_product, str(doc["_id"]), str(user["_id"]),
                payload.categoryId, payload.brandId)
    return listings_out([doc])[0]


@router.patch("/{listing_id}", response_model=ListingOut, response_model_exclude_none=True)
def update_listing(listing_id: str, payload: ListingUpdate, user: dict = Depends(get_current_user)):
    doc = _get_or_404(listing_id)
    changes = payload.model_dump(exclude_unset=True)

    is_purchase = (changes == {"status": "sold"}
               and doc["status"] == "active"
               and doc["sellerId"] != user["_id"])
    if not is_purchase:
        _check_owner(doc, user)

    
    if not changes:
        raise HTTPException(422, "Aucune modification fournie")
    if any(v is None for v in changes.values()):
        raise HTTPException(422, "Valeur null interdite")

    _ensure_refs(changes.get("categoryId"), changes.get("brandId"), changes.get("conditionId"))
    if "price" in changes:
        changes["price"] = _dec(changes["price"])
    if "title" in changes:
        changes["title"] = changes["title"].strip()

    db.listings.update_one({"_id": doc["_id"]}, {"$set": changes})

    if changes.get("categoryId", doc["categoryId"]) != doc["categoryId"]:
        best_effort(graph_sync.change_category, listing_id, changes["categoryId"])
    if changes.get("brandId", doc["brandId"]) != doc["brandId"]:
        best_effort(graph_sync.change_brand, listing_id, changes["brandId"])
    if changes.get("status", doc["status"]) != doc["status"]:
        best_effort(graph_sync.set_status, listing_id, changes["status"])

    return listings_out([db.listings.find_one({"_id": doc["_id"]})])[0]


@router.delete("/{listing_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_listing(listing_id: str, user: dict = Depends(get_current_user)):
    doc = _get_or_404(listing_id)
    _check_owner(doc, user)
    db.listings.update_one({"_id": doc["_id"]}, {"$set": {"status": "deleted"}})
    best_effort(graph_sync.set_status, listing_id, "deleted")
    return Response(status_code=status.HTTP_204_NO_CONTENT)