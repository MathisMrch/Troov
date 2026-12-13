"""Profil d'affinités Redis : user:{id}:affinity:category et user:{id}:affinity:brand.

Sorted sets (membre = id de catégorie / de marque) qui cumulent TOUS les signaux d'un
utilisateur. Indépendants de user:{id}:interest:* (lus par les recommandations), qui
ne sont pas modifiés ici. Toute écriture passe par best_effort chez l'appelant.
"""
from app.db.redis_db import r

A_VIEW = 1          # consultation d'une annonce (catégorie + marque), à chaque fois
A_PREFERENCE = 2    # centre d'intérêt déclaré (catégorie), retiré au retrait
A_PUBLISH = 3       # publication d'une annonce (catégorie + marque), pour le vendeur
A_LIKE = 5          # favori (catégorie + marque), retiré au retrait
A_SEARCH = 1        # recherche filtrée (catégorie et/ou marque filtrée)


def category_key(user_id: str) -> str:
    return f"user:{user_id}:affinity:category"


def brand_key(user_id: str) -> str:
    return f"user:{user_id}:affinity:brand"


def queue(pipe, user_id: str, points: int, category=None, brand=None):
    """Ajoute à un pipeline existant ±points sur la catégorie et/ou la marque.
    Si points < 0, les membres tombés à 0 ou moins sont supprimés."""
    for key, member in ((category_key(user_id), category), (brand_key(user_id), brand)):
        if member is None:
            continue
        pipe.zincrby(key, points, member)
        if points < 0:
            pipe.zremrangebyscore(key, "-inf", 0)


def add(user_id: str, points: int, category=None, brand=None):
    """±points sur la catégorie et/ou la marque, en un seul pipeline."""
    pipe = r.pipeline()
    queue(pipe, user_id, points, category, brand)
    pipe.execute()


def update_preferences(user_id: str, added, removed):
    """+A_PREFERENCE par catégorie déclarée ajoutée, −A_PREFERENCE par catégorie retirée."""
    if not added and not removed:
        return
    pipe = r.pipeline()
    for cid in added:
        queue(pipe, user_id, A_PREFERENCE, category=cid)
    for cid in removed:
        queue(pipe, user_id, -A_PREFERENCE, category=cid)
    pipe.execute()
