"""GET /users/{id}, /users/{id}/listings, /users/{id}/favorites, POST|DELETE /users/{id}/follow"""
from bson import ObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app import affinity
from app.db.mongo import db
from app.db.neo4j_db import run as cypher
from app.db.redis_db import r
from app.routers.auth import resolve_categories
from app.routers.recommendations import refresh_cache
from app.schemas.listing import ListingOut
from app.schemas.user import UserOut, UserProfile, UserUpdate
from app.security import get_current_user, get_optional_user
from app.serializers import listings_out, user_out
from app.utils import best_effort, to_oid

router = APIRouter(prefix="/users", tags=["users"])

PROFILE_Q = """
MATCH (u:User {id: $id})
RETURN size([(u)<-[:FOLLOWS]-(x) | x]) AS followers,
       size([(u)-[:FOLLOWS]->(x) | x]) AS following,
       $viewer <> '' AND EXISTS { (:User {id: $viewer})-[:FOLLOWS]->(u) } AS isFollowing
"""
FOLLOW_Q = """
MERGE (a:User {id: $a}) MERGE (b:User {id: $b})
MERGE (a)-[r:FOLLOWS]->(b) ON CREATE SET r.followedAt = datetime()
"""
UNFOLLOW_Q = "MATCH (:User {id: $a})-[r:FOLLOWS]->(:User {id: $b}) DELETE r"
LIKED_Q = "MATCH (:User {id: $id})-[:LIKES]->(p:Product) RETURN p.id AS id"
RENAME_Q = "MERGE (u:User {id: $id}) SET u.username = $username"


def get_user_or_404(user_id: str) -> dict:
    oid = to_oid(user_id)
    doc = db.users.find_one({"_id": oid}) if oid else None
    if not doc:
        raise HTTPException(404, "Utilisateur introuvable")
    return doc

@router.patch("/me", response_model=UserOut, response_model_exclude_none=True)
def update_me(body: UserUpdate, background: BackgroundTasks, me: dict = Depends(get_current_user)):
    changes = body.model_dump(exclude_unset=True)
    to_set, to_unset = {}, {}

    for field in ("firstName", "lastName", "bio", "city"):
        if field in changes:
            if changes[field]:
                to_set[field] = changes[field]
            else:
                to_unset[field] = ""

    username = changes.get("username")
    username_changed = bool(username) and username != me["username"]
    if username_changed:
        if db.users.find_one({"username": username, "_id": {"$ne": me["_id"]}}, {"_id": 1}):
            raise HTTPException(409, "Ce nom d’utilisateur est déjà pris")
        to_set["username"] = username

    old_prefs = me.get("preferences", [])
    new_prefs = old_prefs
    if "interests" in changes:
        new_prefs = resolve_categories(changes["interests"] or [])
        if new_prefs:
            to_set["preferences"] = new_prefs
        else:
            to_unset["preferences"] = ""

    update = {**({"$set": to_set} if to_set else {}), **({"$unset": to_unset} if to_unset else {})}
    if not update:
        return user_out(me, with_email=True)
    try:
        doc = db.users.find_one_and_update({"_id": me["_id"]}, update, return_document=ReturnDocument.AFTER)
    except DuplicateKeyError:
        raise HTTPException(409, "Ce nom d’utilisateur est déjà pris")
    if doc is None:
        raise HTTPException(404, "Utilisateur introuvable")

    if username_changed:
        best_effort(cypher, RENAME_Q, id=str(me["_id"]), username=username)
    if set(new_prefs) != set(old_prefs):
        best_effort(affinity.update_preferences, str(me["_id"]),
                    set(new_prefs) - set(old_prefs), set(old_prefs) - set(new_prefs))
        refresh_cache(doc, background)
    return user_out(doc, with_email=True)


def _affinity_list(key: str, collection: str) -> list[dict]:
    pairs = [(int(m), s) for m, s in r.zrevrange(key, 0, -1, withscores=True)]
    names = {d["_id"]: d.get("name")
             for d in db[collection].find({"_id": {"$in": [i for i, _ in pairs]}}, {"name": 1})}
    return [{"id": i, "name": names.get(i), "score": int(s) if s.is_integer() else s}
            for i, s in pairs]


@router.get("/me/affinities")
def get_my_affinities(me: dict = Depends(get_current_user)):
    """Profil d'affinités Redis (lecture seule), trié par score décroissant."""
    uid = str(me["_id"])
    return {"categories": _affinity_list(affinity.category_key(uid), "categories"),
            "brands": _affinity_list(affinity.brand_key(uid), "brands")}


@router.get("/{user_id}", response_model=UserProfile, response_model_exclude_none=True)
def get_user(user_id: str, viewer: dict | None = Depends(get_optional_user)):
    user = get_user_or_404(user_id)
    row = (cypher(PROFILE_Q, id=str(user["_id"]), viewer=str(viewer["_id"]) if viewer else "")
           or [{"followers": 0, "following": 0, "isFollowing": False}])[0]
    is_me = viewer is not None and viewer["_id"] == user["_id"]
    return {
        **user_out(user, with_email=is_me),
        "followersCount": row["followers"],
        "followingCount": row["following"],
        "listingsCount": db.listings.count_documents({"sellerId": user["_id"], "status": "active"}),
        "isFollowing": bool(row["isFollowing"]),
    }


@router.get("/{user_id}/listings", response_model=list[ListingOut], response_model_exclude_none=True)
def get_user_listings(user_id: str):
    user = get_user_or_404(user_id)
    docs = db.listings.find({"sellerId": user["_id"], "status": "active"}).sort("createdAt", -1)
    return listings_out(list(docs))


@router.get("/{user_id}/favorites", response_model=list[ListingOut], response_model_exclude_none=True)
def get_user_favorites(user_id: str):
    user = get_user_or_404(user_id)
    ids = [ObjectId(row["id"]) for row in cypher(LIKED_Q, id=str(user["_id"]))]
    docs = db.listings.find({"_id": {"$in": ids}, "status": "active"}).sort("createdAt", -1)
    return listings_out(list(docs))


@router.post("/{user_id}/follow", status_code=204)
def follow_user(user_id: str, background: BackgroundTasks, me: dict = Depends(get_current_user)):
    target = get_user_or_404(user_id)
    if target["_id"] == me["_id"]:
        raise HTTPException(400, "Vous ne pouvez pas vous suivre vous-même")
    cypher(FOLLOW_Q, a=str(me["_id"]), b=str(target["_id"]))
    refresh_cache(me, background)
    return Response(status_code=204)


@router.delete("/{user_id}/follow", status_code=204)
def unfollow_user(user_id: str, background: BackgroundTasks, me: dict = Depends(get_current_user)):
    target = get_user_or_404(user_id)
    cypher(UNFOLLOW_Q, a=str(me["_id"]), b=str(target["_id"]))
    refresh_cache(me, background)
    return Response(status_code=204)

W_LIKE = 5

ADD_FAVORITE_Q = """
MATCH (u:User {id: $userId})
MATCH (p:Product {id: $productId})
MERGE (u)-[r:LIKES]->(p)
ON CREATE SET r.likedAt = datetime()
RETURN p.id AS id
"""
REMOVE_FAVORITE_Q = """
MATCH (u:User {id: $userId})-[r:LIKES]->(p:Product {id: $productId})
DELETE r
RETURN count(r) AS removed
"""


def get_product_or_404(product_id: str) -> dict:
    oid = to_oid(product_id)
    doc = db.listings.find_one({"_id": oid, "status": "active"}) if oid else None
    if not doc:
        raise HTTPException(404, "Annonce introuvable")
    return doc


def sync_like(user_id: str, product: dict, liked: bool):
    """Projection Redis d'un favori : ensemble des likes, compteur de l'annonce et
    poids des intérêts (catégorie / marque). Ne fait rien si Redis est déjà à jour."""
    pid = str(product["_id"])
    changed = r.sadd(f"user:{user_id}:likes", pid) if liked else r.srem(f"user:{user_id}:likes", pid)
    if not changed:
        return
    cat_key, brand_key = f"user:{user_id}:interest:category", f"user:{user_id}:interest:brand"
    delta = W_LIKE if liked else -W_LIKE
    pipe = r.pipeline()
    if liked:
        pipe.incr(f"listing:{pid}:likes_count")
    elif int(r.get(f"listing:{pid}:likes_count") or 0) > 0:
        pipe.decr(f"listing:{pid}:likes_count")
    pipe.zincrby(cat_key, delta, product["categoryId"])
    pipe.zincrby(brand_key, delta, product["brandId"])
    if not liked:
        pipe.zremrangebyscore(cat_key, "-inf", 0)
        pipe.zremrangebyscore(brand_key, "-inf", 0)
    affinity.queue(pipe, user_id, affinity.A_LIKE if liked else -affinity.A_LIKE,
                   product["categoryId"], product["brandId"])
    pipe.execute()


@router.post("/me/favorites/{product_id}", status_code=204)
def add_favorite(product_id: str, background: BackgroundTasks, me: dict = Depends(get_current_user)):
    product = get_product_or_404(product_id)
    uid = str(me["_id"])

    if not cypher(ADD_FAVORITE_Q, userId=uid, productId=str(product["_id"])):
        raise HTTPException(409, "Utilisateur ou produit absent de Neo4j")

    best_effort(sync_like, uid, product, True)
    refresh_cache(me, background)
    return Response(status_code=204)


@router.delete("/me/favorites/{product_id}", status_code=204)
def remove_favorite(product_id: str, background: BackgroundTasks, me: dict = Depends(get_current_user)):
    oid = to_oid(product_id)
    if not oid:
        raise HTTPException(400, "Identifiant invalide")
    uid = str(me["_id"])

    cypher(REMOVE_FAVORITE_Q, userId=uid, productId=str(oid))

    product = db.listings.find_one({"_id": oid}, {"categoryId": 1, "brandId": 1})
    if product:
        best_effort(sync_like, uid, product, False)
    refresh_cache(me, background)
    return Response(status_code=204)
