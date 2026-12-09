"""
GET /recommendations?limit=  ->  annonces recommandées pour l'utilisateur connecté

1. Cache Redis : reco:{userId} (JSON, TTL CACHE_TTL) contient les CACHE_SIZE meilleures
   annonces calculées : [{"id", "reason", "score"}, ...]. Si la clé existe, on ne refait
   ni Neo4j ni le calcul : on relit seulement ces annonces dans MongoDB (statut 'active'),
   donc une annonce vendue ou supprimée entre-temps n'est jamais affichée.
   Le cache est vidé (invalidate_cache) quand l'utilisateur suit / ne suit plus quelqu'un.
   Il est rempli à l'avance (warm_cache, tâche de fond) à la connexion et à l'inscription.
   Au démarrage de l'API, warm_up_neo4j fait compiler la requête Cypher une première fois.

2. Sinon, calcul complet. Neo4j (Cypher) note chaque annonce active :
   - catégorie préférée    poids Redis user:{id}:interest:category (normalisé 0..1)
   - marque préférée       poids Redis user:{id}:interest:brand    (normalisé 0..1)
   - vendeur suivi         (me)-[:FOLLOWS]->(vendeur)
   - social                aimée par des personnes que je suis
   - collaboratif          aimée par des personnes qui aiment les mêmes annonces que moi
   - affinité              même catégorie / marque que des annonces que j'ai aimées ou vues
   Seules les annonces avec au moins un signal (score > 0) sont gardées.
   Python trie (score, puis date), applique la diversité (2 annonces max par catégorie)
   et écrit le résultat dans le cache.

Exclut ses propres annonces et celles déjà likées. Liste vide si aucun signal :
le frontend masque alors la section (une liste vide est aussi mise en cache).
"""
import json
import logging
import time

from bson import ObjectId
from fastapi import APIRouter, Depends, Query
from redis.exceptions import RedisError

from app.db.mongo import db
from app.db.neo4j_db import run as cypher
from app.db.redis_db import r
from app.schemas.listing import ListingOut
from app.security import get_optional_user
from app.serializers import listings_out
from app.utils import best_effort

log = logging.getLogger("app")
router = APIRouter(prefix="/recommendations", tags=["recommendations"])

# Poids de chaque signal (score max théorique = 10)
WEIGHTS = {
    "category": 3.0,   # catégorie préférée (x poids normalisé)
    "follow": 2.0,     # vendeur suivi
    "social": 1.5,     # aimée par des personnes suivies (plafonné à 2 personnes)
    "collab": 1.5,     # filtrage collaboratif (plafonné à 3 personnes)
    "affinity": 1.0,   # proche d'annonces aimées / vues (plafonné à 3 occurrences)
    "brand": 1.0,      # marque préférée (x poids normalisé)
}
MAX_PER_CATEGORY = 2
CANDIDATES = 100       # nombre d'annonces remontées par Neo4j avant le re-classement
CACHE_SIZE = 12        # annonces gardées en cache (marge si certaines sont vendues entre-temps)
CACHE_TTL = 600        # durée de vie du cache, en secondes (10 min)

RECO_Q = """
MATCH (me:User {id: $uid})
MATCH (seller:User)-[:PUBLISHED]->(p:Product {status: 'active'})-[:IN_CATEGORY]->(c:Category),
      (p)-[:HAS_BRAND]->(b:Brand)
WHERE seller <> me AND NOT (me)-[:LIKES]->(p)
WITH me, p, c, b, seller,
     coalesce($cats[toString(c.id)], 0.0)    AS catW,
     coalesce($brands[toString(b.id)], 0.0)  AS brandW,
     EXISTS { (me)-[:FOLLOWS]->(seller) }    AS followed,
     COUNT { (me)-[:LIKES|VIEWED]->(q:Product)-[:IN_CATEGORY]->(c) WHERE q <> p }
       + COUNT { (me)-[:LIKES|VIEWED]->(q:Product)-[:HAS_BRAND]->(b) WHERE q <> p } AS affinity
OPTIONAL MATCH (me)-[:FOLLOWS]->(f:User)-[:LIKES]->(p)
WITH me, p, c, b, seller, catW, brandW, followed, affinity, count(DISTINCT f) AS social
OPTIONAL MATCH (me)-[:LIKES]->(:Product)<-[:LIKES]-(o:User)-[:LIKES]->(p)
WHERE o <> me
WITH p, c, b, seller, catW, brandW, followed, affinity, social, count(DISTINCT o) AS collab
WITH p, c, b, seller, social, collab, {
       category: $w.category * catW,
       brand:    $w.brand * brandW,
       follow:   CASE WHEN followed THEN $w.follow ELSE 0.0 END,
       social:   $w.social * CASE WHEN social > 2 THEN 1.0 ELSE social / 2.0 END,
       collab:   $w.collab * CASE WHEN collab > 3 THEN 1.0 ELSE collab / 3.0 END,
       affinity: $w.affinity * CASE WHEN affinity > 3 THEN 1.0 ELSE affinity / 3.0 END
     } AS parts
WITH p, c, b, seller, social, parts,
     parts.category + parts.brand + parts.follow + parts.social + parts.collab + parts.affinity AS score
WHERE score > 0
RETURN p.id AS id, c.id AS categoryId, c.name AS categoryName, b.name AS brandName,
       seller.id AS sellerId, social, parts, score
ORDER BY score DESC
LIMIT $limit
"""


# --------------------------------------------------------------------------- cache Redis

def _cache_key(user_id: str) -> str:
    return f"reco:{user_id}"


def invalidate_cache(user_id: str):
    """À appeler quand un signal de l'utilisateur change (follow, like, préférences)."""
    best_effort(r.delete, _cache_key(user_id))


def _read_cache(user_id: str) -> list[dict] | None:
    """Recommandations en cache, ou None si absentes / Redis indisponible (on recalcule alors)."""
    try:
        raw = r.get(_cache_key(user_id))
    except RedisError:
        log.exception("Lecture du cache de recommandations impossible")
        return None
    return json.loads(raw) if raw is not None else None


def _write_cache(user_id: str, entries: list[dict]):
    best_effort(r.set, _cache_key(user_id), json.dumps(entries), ex=CACHE_TTL)


# --------------------------------------------------------------------------- calcul

def _normalize(pairs: list[tuple[str, float]]) -> dict[str, float]:
    """[(membre, score)] trié décroissant -> {membre: score / score_max} (valeurs entre 0 et 1)."""
    if not pairs or pairs[0][1] <= 0:
        return {}
    top = pairs[0][1]
    return {member: score / top for member, score in pairs if score > 0}


def _diversify(rows: list[dict], size: int) -> list[dict]:
    """Garde l'ordre du score mais limite à MAX_PER_CATEGORY par catégorie ; complète si besoin."""
    picked, rest, per_cat = [], [], {}
    for row in rows:
        n = per_cat.get(row["categoryId"], 0)
        if n < MAX_PER_CATEGORY:
            picked.append(row)
            per_cat[row["categoryId"]] = n + 1
        else:
            rest.append(row)
    return (picked + rest)[:size]


def _reason(row: dict, seller_names: dict) -> str:
    """Phrase expliquant la recommandation, d'après le signal qui pèse le plus."""
    signal = max(row["parts"], key=row["parts"].get)
    if signal == "follow":
        return f"Vendu par {seller_names.get(row['sellerId'], 'ce vendeur')}, que vous suivez"
    if signal == "social":
        n = row["social"]
        return f"Aimé par {n} personne{'s' if n > 1 else ''} que vous suivez"
    if signal == "collab":
        return "Aimé par des personnes aux goûts proches des vôtres"
    if signal == "affinity":
        return "Proche d'annonces que vous avez aimées ou consultées"
    if signal == "brand" and row.get("brandName"):
        return f"Vous aimez la marque {row['brandName']}"
    return f"Vous aimez la catégorie {row['categoryName']}"


def _compute(user: dict) -> list[dict]:
    """Calcul complet -> [{"id", "reason", "score"}] (CACHE_SIZE annonces max, meilleures d'abord)."""
    uid = str(user["_id"])

    # Préférences Redis en un seul aller-retour ; à défaut, préférences déclarées dans MongoDB
    pipe = r.pipeline()
    pipe.zrevrange(f"user:{uid}:interest:category", 0, -1, withscores=True)
    pipe.zrevrange(f"user:{uid}:interest:brand", 0, -1, withscores=True)
    cat_pairs, brand_pairs = pipe.execute()
    cats = _normalize(cat_pairs) or {str(c): 1.0 for c in user.get("preferences", [])}
    brands = _normalize(brand_pairs)

    rows = cypher(RECO_Q, uid=uid, cats=cats, brands=brands, w=WEIGHTS, limit=CANDIDATES)
    if not rows:
        return []

    # MongoDB reste la source de vérité : on écarte les annonces désynchronisées / plus actives
    dates = {str(d["_id"]): d["createdAt"] for d in db.listings.find(
        {"_id": {"$in": [ObjectId(row["id"]) for row in rows]}, "status": "active"},
        {"createdAt": 1})}
    rows = [row for row in rows if row["id"] in dates]
    rows.sort(key=lambda row: (row["score"], dates[row["id"]]), reverse=True)
    rows = _diversify(rows, CACHE_SIZE)

    followed = [ObjectId(row["sellerId"]) for row in rows if row["parts"]["follow"] > 0]
    names = {str(s["_id"]): s.get("firstName") or s["username"]
             for s in db.users.find({"_id": {"$in": followed}}, {"username": 1, "firstName": 1})}
    return [{"id": row["id"], "reason": _reason(row, names), "score": round(row["score"], 2)}
            for row in rows]


# --------------------------------------------------------------------------- préchauffage

def warm_cache(user: dict):
    """Calcule et met en cache les recommandations si elles n'y sont pas déjà.
    Lancé en tâche de fond à la connexion / l'inscription : quand la page d'accueil
    s'ouvre juste après, le cache est déjà prêt."""
    uid = str(user["_id"])
    try:
        if _read_cache(uid) is None:
            _write_cache(uid, _compute(user))
    except Exception:
        log.exception("Préchauffage du cache de recommandations échoué")


def warm_up_neo4j(attempts: int = 30, delay: float = 2.0):
    """Exécute une fois RECO_Q au démarrage de l'API : Neo4j compile la requête et garde
    son plan en cache, le premier utilisateur n'a donc pas à payer cette compilation.
    Réessaie tant que Neo4j n'est pas prêt (docker compose ne l'attend pas)."""
    for _ in range(attempts):
        try:
            cypher(RECO_Q, uid="", cats={}, brands={}, w=WEIGHTS, limit=CANDIDATES)
            log.info("Neo4j préchauffé (requête de recommandations compilée)")
            return
        except Exception:
            time.sleep(delay)
    log.warning("Préchauffage Neo4j abandonné : la première recommandation sera plus lente")


# --------------------------------------------------------------------------- route

@router.get("", response_model=list[ListingOut], response_model_exclude_none=True)
def get_recommendations(limit: int = Query(4, ge=1, le=CACHE_SIZE),
                        user: dict | None = Depends(get_optional_user)):
    if user is None:
        return []
    uid = str(user["_id"])

    entries = _read_cache(uid)
    if entries is None:
        entries = _compute(user)
        _write_cache(uid, entries)
    if not entries:
        return []

    # Relecture des annonces : seules celles encore actives, dans l'ordre du cache
    docs = {d["_id"]: d for d in db.listings.find(
        {"_id": {"$in": [ObjectId(e["id"]) for e in entries]}, "status": "active"})}
    kept = [e for e in entries if ObjectId(e["id"]) in docs][:limit]

    items = listings_out([docs[ObjectId(e["id"])] for e in kept])
    for entry, item in zip(kept, items):
        item["reason"] = entry["reason"]
        item["score"] = entry["score"]
    return items
