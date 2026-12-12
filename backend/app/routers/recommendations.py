"""
GET /recommendations?limit=  ->  annonces recommandées pour l'utilisateur connecté

1. Cache Redis : reco:{userId} (JSON, TTL CACHE_TTL) contient les CACHE_SIZE meilleures
   annonces calculées : [{"id", "reason", "score", "tier"}, ...]. Si la clé existe, on ne refait
   ni Neo4j ni le calcul : on relit seulement ces annonces dans MongoDB (statut 'active'),
   donc une annonce vendue ou supprimée entre-temps n'est jamais affichée.
   Il est rempli à l'avance (warm_cache, tâche de fond) à la connexion et à l'inscription.
   Il est vidé puis recalculé en tâche de fond (refresh_cache) dès qu'un signal change :
   like / unlike, follow / unfollow, centres d'intérêt du profil, recherche filtrée par
   catégorie ou marque, première consultation d'une annonce.
   Au démarrage de l'API, warm_up_neo4j fait compiler la requête Cypher une première fois.

2. Sinon, calcul complet, par PRIORITÉ puis par score.
   Niveaux (tier), calculés dans Neo4j :
   1. l'annonce est dans les centres d'intérêt déclarés (MongoDB users.preferences ;
      à défaut, les FALLBACK_PREFS catégories les plus fortes de l'historique Redis)
   2. hors centres d'intérêt, mais signal du réseau : vendeur suivi, aimée par des
      personnes suivies, ou filtrage collaboratif
   3. le reste, avec au moins un signal (historique de likes / recherches, affinité)
   À l'intérieur d'un niveau, un score pondéré départage :
   - catégorie / marque    historique Redis user:{id}:interest:category|brand (0..1)
                           (likes et recherches filtrées, PAS les centres d'intérêt)
   - vendeur suivi         (me)-[:FOLLOWS]->(vendeur)
   - social                aimée par des personnes que je suis
   - collaboratif          aimée par des personnes qui aiment les mêmes annonces que moi
   - affinité              même catégorie / marque que des annonces que j'ai aimées ou vues
   Python trie (niveau, score, date), applique la diversité dans chaque niveau
   (2 annonces max par catégorie) et écrit le résultat dans le cache.
   À l'affichage, une place sur `limit` est réservée à la meilleure annonce hors
   niveau 1 (« découverte »), pour que le réseau social reste visible.

Exclut ses propres annonces et celles déjà likées. Liste vide si aucun signal :
le frontend masque alors la section (une liste vide est aussi mise en cache).
"""
import json
import logging
import time

from bson import ObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, Query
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
FALLBACK_PREFS = 2     # sans centre d'intérêt déclaré : nb de catégories de l'historique prises comme niveau 1
NETWORK_SIGNALS = ("follow", "social", "collab")  # signaux qui placent une annonce au niveau 2
DISCOVERY_SLOTS = 1    # places réservées hors niveau 1 parmi les annonces affichées
DISCOVERY_SPARE = 3    # annonces hors niveau 1 gardées en cache (marge si certaines sont vendues)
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
     parts.category + parts.brand + parts.follow + parts.social + parts.collab + parts.affinity AS score,
     CASE
       WHEN c.id IN $prefs THEN 1
       WHEN parts.follow > 0 OR parts.social > 0 OR parts.collab > 0 THEN 2
       ELSE 3
     END AS tier
WHERE tier = 1 OR score > 0
RETURN p.id AS id, c.id AS categoryId, c.name AS categoryName, b.name AS brandName,
       seller.id AS sellerId, social, parts, score, tier
ORDER BY tier, score DESC
LIMIT $limit
"""


# --------------------------------------------------------------------------- cache Redis

def _cache_key(user_id: str) -> str:
    return f"reco:{user_id}"


def invalidate_cache(user_id: str):
    best_effort(r.delete, _cache_key(user_id))


def refresh_cache(user: dict, background: BackgroundTasks):
    """À appeler quand un signal de l'utilisateur change (like, follow, préférences, recherche...).
    Le cache est vidé tout de suite (une requête qui arrive entre-temps recalcule elle-même),
    puis recalculé en tâche de fond, après l'envoi de la réponse : à la prochaine visite de
    l'accueil, les recommandations sont déjà à jour."""
    invalidate_cache(str(user["_id"]))
    background.add_task(warm_cache, user)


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


def _diversify(rows: list[dict]) -> list[dict]:
    """Garde l'ordre mais limite à MAX_PER_CATEGORY par catégorie ; le surplus passe à la fin."""
    picked, rest, per_cat = [], [], {}
    for row in rows:
        n = per_cat.get(row["categoryId"], 0)
        if n < MAX_PER_CATEGORY:
            picked.append(row)
            per_cat[row["categoryId"]] = n + 1
        else:
            rest.append(row)
    return picked + rest


def _signal_text(signal: str, row: dict, seller_names: dict) -> str:
    if signal == "follow":
        return f"vendu par {seller_names.get(row['sellerId'], 'ce vendeur')}, que vous suivez"
    if signal == "social":
        n = row["social"]
        return f"aimé par {n} personne{'s' if n > 1 else ''} que vous suivez"
    if signal == "collab":
        return "aimé par des personnes aux goûts proches des vôtres"
    if signal == "affinity":
        return "proche d'annonces que vous avez aimées ou consultées"
    if signal == "brand" and row.get("brandName"):
        return f"vous aimez la marque {row['brandName']}"
    return f"vous aimez la catégorie {row['categoryName']}"


def _reason(row: dict, seller_names: dict, declared: bool) -> str:
    """Phrase affichée sur la carte.
    Niveau 1 (centre d'intérêt déclaré) : « Chaussures · vendu par Lucas, que vous suivez ».
    Niveau 2 : le signal du réseau qui l'a fait entrer (suivi, social, collaboratif).
    Sinon : le signal qui pèse le plus."""
    parts = row["parts"]
    if row["tier"] == 2:
        parts = {k: parts[k] for k in NETWORK_SIGNALS}
    elif row["tier"] == 1 and declared:
        others = {k: v for k, v in parts.items() if k != "category" and v > 0}
        if not others:
            return f"Dans vos centres d'intérêt : {row['categoryName']}"
        return f"{row['categoryName']} · {_signal_text(max(others, key=others.get), row, seller_names)}"
    text = _signal_text(max(parts, key=parts.get), row, seller_names)
    return text[0].upper() + text[1:]


def _keep_for_cache(rows: list[dict]) -> list[dict]:
    """CACHE_SIZE annonces, dont jusqu'à DISCOVERY_SPARE hors niveau 1 même si le niveau 1
    suffirait à remplir le cache (sinon la place « découverte » n'aurait rien à afficher)."""
    top = [row for row in rows if row["tier"] == 1]
    rest = [row for row in rows if row["tier"] != 1]
    n_rest = min(len(rest), max(DISCOVERY_SPARE, CACHE_SIZE - len(top)))
    return top[:CACHE_SIZE - n_rest] + rest[:n_rest]


def _compute(user: dict) -> list[dict]:
    """Calcul complet -> [{"id", "reason", "score"}] (CACHE_SIZE annonces max, meilleures d'abord)."""
    uid = str(user["_id"])

    # Préférences Redis en un seul aller-retour ; à défaut, préférences déclarées dans MongoDB
    pipe = r.pipeline()
    pipe.zrevrange(f"user:{uid}:interest:category", 0, -1, withscores=True)
    pipe.zrevrange(f"user:{uid}:interest:brand", 0, -1, withscores=True)
    cat_pairs, brand_pairs = pipe.execute()
    cats, brands = _normalize(cat_pairs), _normalize(brand_pairs)

    # Niveau 1 : centres d'intérêt déclarés ; à défaut, catégories les plus fortes de l'historique
    declared = [int(c) for c in user.get("preferences", [])]
    prefs = declared or [int(c) for c in list(cats)[:FALLBACK_PREFS] if str(c).isdigit()]

    rows = cypher(RECO_Q, uid=uid, cats=cats, brands=brands, prefs=prefs, w=WEIGHTS, limit=CANDIDATES)
    if not rows:
        return []

    # MongoDB reste la source de vérité : on écarte les annonces désynchronisées / plus actives
    dates = {str(d["_id"]): d["createdAt"] for d in db.listings.find(
        {"_id": {"$in": [ObjectId(row["id"]) for row in rows]}, "status": "active"},
        {"createdAt": 1})}
    rows = [row for row in rows if row["id"] in dates]
    rows.sort(key=lambda row: (-row["tier"], row["score"], dates[row["id"]]), reverse=True)
    rows = _keep_for_cache([row for tier in (1, 2, 3)
                            for row in _diversify([x for x in rows if x["tier"] == tier])])

    followed = [ObjectId(row["sellerId"]) for row in rows if row["parts"]["follow"] > 0]
    names = {str(s["_id"]): s.get("firstName") or s["username"]
             for s in db.users.find({"_id": {"$in": followed}}, {"username": 1, "firstName": 1})}
    return [{"id": row["id"], "reason": _reason(row, names, bool(declared)),
             "score": round(row["score"], 2), "tier": row["tier"]}
            for row in rows]


def _pick(entries: list[dict], limit: int) -> list[dict]:
    """Les `limit` premières annonces, en réservant DISCOVERY_SLOTS places à la meilleure
    annonce hors niveau 1 quand le niveau 1 remplirait tout."""
    top = [e for e in entries if e.get("tier", 1) == 1]
    rest = [e for e in entries if e.get("tier", 1) != 1]
    n_top = min(len(top), max(limit - DISCOVERY_SLOTS, 1)) if rest else limit
    return (top[:n_top] + rest)[:limit]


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
            cypher(RECO_Q, uid="", cats={}, brands={}, prefs=[], w=WEIGHTS, limit=CANDIDATES)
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
    kept = _pick([e for e in entries if ObjectId(e["id"]) in docs], limit)

    items = listings_out([docs[ObjectId(e["id"])] for e in kept])
    for entry, item in zip(kept, items):
        item["reason"] = entry["reason"]
        item["score"] = entry["score"]
    return items
