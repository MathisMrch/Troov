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

    pipe.execute()

    print("Synchronisation Redis terminée !")
    print("Nombre de clés :", r.dbsize())


if __name__ == "__main__":
    sync_redis()