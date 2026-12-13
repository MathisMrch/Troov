from app import affinity
from app.db.mongo import db
from app.db.neo4j_db import run as cypher
from app.db.redis_db import r
from bson import ObjectId

W_LIKE = 5


def sync_redis():

    if r.dbsize() != 0:
        print("Redis n'est pas vide. Synchronisation annulée.")
        return

    pipe = r.pipeline(transaction=True)


    for product in db.listings.find():
        pid = str(product["_id"])
        pipe.set(f"listing:{pid}:likes_count", 0)

    likes = cypher("""
        MATCH (u:User)-[:LIKES]->(p:Product)
        RETURN DISTINCT u.id AS userId,
                        p.id AS productId
    """)

    for like in likes:

        uid = like["userId"]
        pid = like["productId"]

        product = db.listings.find_one({
            "_id": ObjectId(pid)
        })

        if not product:
            continue

        pipe.sadd(f"user:{uid}:likes", pid)

        pipe.incr(f"listing:{pid}:likes_count")

        pipe.zincrby(
            f"user:{uid}:interest:category",
            W_LIKE,
            product["categoryId"]
        )

        pipe.zincrby(
            f"user:{uid}:interest:brand",
            W_LIKE,
            product["brandId"]
        )

    _sync_affinities(pipe)

    pipe.execute()

    print("Synchronisation Redis terminée !")
    print("Nombre de clés :", r.dbsize())


def _sync_affinities(pipe):
    """Reconstruit user:{id}:affinity:* depuis les sources de vérité."""
    for user in db.users.find({"preferences": {"$exists": True}}, {"preferences": 1}):
        for cid in user["preferences"]:
            affinity.queue(pipe, str(user["_id"]), affinity.A_PREFERENCE, category=cid)

    for product in db.listings.find({"status": {"$ne": "deleted"}},
                                    {"sellerId": 1, "categoryId": 1, "brandId": 1}):
        affinity.queue(pipe, str(product["sellerId"]), affinity.A_PUBLISH,
                       product["categoryId"], product["brandId"])

    signals = cypher("""
        MATCH (u:User)-[x:LIKES|VIEWED]->(p:Product)
        RETURN u.id AS userId, p.id AS productId, type(x) AS kind,
               coalesce(x.viewCount, 1) AS viewCount
    """)
    products = {str(p["_id"]): p for p in db.listings.find(
        {"_id": {"$in": [ObjectId(s["productId"]) for s in signals]}},
        {"categoryId": 1, "brandId": 1})}
    for s in signals:
        product = products.get(s["productId"])
        if not product:
            continue
        points = affinity.A_LIKE if s["kind"] == "LIKES" else affinity.A_VIEW * s["viewCount"]
        affinity.queue(pipe, s["userId"], points, product["categoryId"], product["brandId"])


if __name__ == "__main__":
    sync_redis()