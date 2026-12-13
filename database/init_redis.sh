#!/usr/bin/env bash
# =============================================================================
# init_redis.sh : initialisation Redis (activité temps réel + recommandations)
# =============================================================================
set -euo pipefail

REDIS_HOST="${REDIS_HOST:-127.0.0.1}"
REDIS_PORT="${REDIS_PORT:-6379}"
REDIS_DB="${REDIS_DB:-0}"

ARGS=(-h "$REDIS_HOST" -p "$REDIS_PORT" -n "$REDIS_DB")
[ -n "${REDIS_PASSWORD:-}" ] && ARGS+=(-a "$REDIS_PASSWORD" --no-auth-warning)

r() { redis-cli "${ARGS[@]}" "$@" > /dev/null; }

redis-cli "${ARGS[@]}" PING > /dev/null || { echo "Redis injoignable"; exit 1; }

# -----------------------------------------------------------------------------
# Identifiants (identiques à MongoDB et Neo4j)
# -----------------------------------------------------------------------------
U1=64f0000000000000000000a1   # marie_75
U2=64f0000000000000000000a2   # lucas_37
U3=64f0000000000000000000a3   # sofia_44
U4=64f0000000000000000000a4   # thomas_69
U5=64f0000000000000000000a5   # chloe_75
U6=64f0000000000000000000a6   # hugo_33
U7=64f0000000000000000000a7   # emma_59
U8=64f0000000000000000000a8   # leo_31
U9=64f0000000000000000000a9   # jade_13
U10=64f0000000000000000000aa  # noah_67

# Définit automatiquement L1..L84 (64f0000000000000000000b1 -> 64f000000000000000000104)
for i in $(seq 1 84); do
  printf -v "L$i" "64f00000000000000000%04x" $((0xb0 + i))
done

NOW=$(date +%s)
DAY=86400

# -----------------------------------------------------------------------------
# 0. Nettoyage des clés de test
# -----------------------------------------------------------------------------
for pattern in "user:*" "listing:*" "trending:*" "reco:*"; do
  redis-cli "${ARGS[@]}" --scan --pattern "$pattern" | xargs -r redis-cli "${ARGS[@]}" DEL > /dev/null
done

# -----------------------------------------------------------------------------
# 1. Vues : ZSET user:{id}:viewed
# -----------------------------------------------------------------------------
r ZADD user:$U1:viewed $((NOW - 2*DAY)) $L3 $((NOW - 1*DAY)) $L59
r ZADD user:$U2:viewed $((NOW - 1*DAY)) $L16
r ZADD user:$U3:viewed $((NOW - 2*DAY)) $L12
r ZADD user:$U4:viewed $((NOW - 1*DAY)) $L49
r ZADD user:$U5:viewed $((NOW - 2*DAY)) $L23
for u in $U1 $U2 $U3 $U4 $U5 $U6 $U7 $U8 $U9 $U10; do r EXPIRE user:$u:viewed $((30*DAY)); done

# -----------------------------------------------------------------------------
# 2. Favoris : SET user:{id}:likes (miroir de Neo4j LIKES)
# -----------------------------------------------------------------------------
r SADD user:$U1:likes $L8 $L23
r SADD user:$U2:likes $L1 $L19
r SADD user:$U3:likes $L30 $L65
r SADD user:$U4:likes $L16 $L73
r SADD user:$U5:likes $L1 $L77
r SADD user:$U6:likes $L12
r SADD user:$U7:likes $L79
r SADD user:$U8:likes $L49
r SADD user:$U9:likes $L59
r SADD user:$U10:likes $L71

# -----------------------------------------------------------------------------
# 3. Centres d'intérêt par utilisateur
# -----------------------------------------------------------------------------
r ZINCRBY user:$U1:interest:category 10 1
r ZINCRBY user:$U1:interest:category 7  2
r ZINCRBY user:$U1:interest:brand 10 1
r HSET user:$U1:interest:price avg 310 min 25 max 780

r ZINCRBY user:$U2:interest:category 10 1
r ZINCRBY user:$U2:interest:category 9  3
r ZINCRBY user:$U2:interest:brand 8 1
r HSET user:$U2:interest:price avg 240 min 40 max 540

r ZINCRBY user:$U3:interest:category 9 5
r ZINCRBY user:$U3:interest:category 8 10
r ZINCRBY user:$U3:interest:brand 9 22
r HSET user:$U3:interest:price avg 85 min 25 max 260

r ZINCRBY user:$U4:interest:category 10 11
r ZINCRBY user:$U4:interest:category 8  7
r ZINCRBY user:$U4:interest:brand 8 43
r HSET user:$U4:interest:price avg 290 min 45 max 890

r ZINCRBY user:$U5:interest:category 9 9
r ZINCRBY user:$U5:interest:category 8 4
r ZINCRBY user:$U5:interest:brand 8 1
r HSET user:$U5:interest:price avg 380 min 50 max 1150

# -----------------------------------------------------------------------------
# 3 bis. Profil d'affinités (app/affinity.py) : ZSET user:{id}:affinity:category|brand
#        Cohérent avec les LIKES (+5) et VIEWED (+1 x viewCount) de init_neo4j.cypher.
# -----------------------------------------------------------------------------
# U1 : aime L8 (cat 2, marque 1) et L23 (cat 4, marque 18) ; a vu L3 x2 (cat 1, marque 2), L59 x1 (cat 9, marque 39)
r ZINCRBY user:$U1:affinity:category 5 2
r ZINCRBY user:$U1:affinity:category 5 4
r ZINCRBY user:$U1:affinity:category 2 1
r ZINCRBY user:$U1:affinity:category 1 9
r ZINCRBY user:$U1:affinity:brand 5 1
r ZINCRBY user:$U1:affinity:brand 5 18
r ZINCRBY user:$U1:affinity:brand 2 2
r ZINCRBY user:$U1:affinity:brand 1 39

# U2 : aime L1 (cat 1, marque 1) et L19 (cat 3, marque 12) ; a vu L21 x1 (cat 3, marque 13)
r ZINCRBY user:$U2:affinity:category 6 3
r ZINCRBY user:$U2:affinity:category 5 1
r ZINCRBY user:$U2:affinity:brand 5 1
r ZINCRBY user:$U2:affinity:brand 5 12
r ZINCRBY user:$U2:affinity:brand 1 13

# U3 : aime L30 (cat 5, marque 22) et L65 (cat 10, marque 41) ; a vu L12 x3 (cat 2, marque 7)
r ZINCRBY user:$U3:affinity:category 5 5
r ZINCRBY user:$U3:affinity:category 5 10
r ZINCRBY user:$U3:affinity:category 3 2
r ZINCRBY user:$U3:affinity:brand 5 22
r ZINCRBY user:$U3:affinity:brand 5 41
r ZINCRBY user:$U3:affinity:brand 3 7

# U4 : aime L16 (cat 3, marque 11) et L73 (cat 11, marque 44) ; a vu L49 x2 (cat 7, marque 33)
r ZINCRBY user:$U4:affinity:category 5 3
r ZINCRBY user:$U4:affinity:category 5 11
r ZINCRBY user:$U4:affinity:category 2 7
r ZINCRBY user:$U4:affinity:brand 5 11
r ZINCRBY user:$U4:affinity:brand 5 44
r ZINCRBY user:$U4:affinity:brand 2 33

# U5 : aime L1 (cat 1, marque 1) et L77 (cat 12, marque 14) ; a vu L25 x1 (cat 4, marque 19)
r ZINCRBY user:$U5:affinity:category 5 1
r ZINCRBY user:$U5:affinity:category 5 12
r ZINCRBY user:$U5:affinity:category 1 4
r ZINCRBY user:$U5:affinity:brand 5 1
r ZINCRBY user:$U5:affinity:brand 5 14
r ZINCRBY user:$U5:affinity:brand 1 19

# -----------------------------------------------------------------------------
# 4. Compteurs et tendances globales
# -----------------------------------------------------------------------------
for i in $(seq 1 84); do
  var="L$i"
  id="${!var}"
  r SET "listing:${id}:likes_count" 0
  r SET "listing:${id}:views_count" 0
done

r SET listing:$L1:likes_count 2
r SET listing:$L16:likes_count 1
r SET listing:$L19:likes_count 1
r SET listing:$L30:likes_count 1
r SET listing:$L71:likes_count 1

r ZADD trending:listings 10 $L1 9 $L16 8 $L19 7 $L8 6 $L30 5 $L71

# -----------------------------------------------------------------------------
# 5. Recommandations en cache : ZSET reco:user:{id}, TTL 15 min
# -----------------------------------------------------------------------------
r ZADD reco:user:$U1 48.0 $L2 42.0 $L12 36.0 $L32
r ZADD reco:user:$U2 47.0 $L8 43.0 $L46 39.0 $L53
r ZADD reco:user:$U3 45.0 $L32 40.0 $L66
r ZADD reco:user:$U4 46.0 $L73 41.0 $L48
r ZADD reco:user:$U5 49.0 $L60 44.0 $L24
for u in $U1 $U2 $U3 $U4 $U5 $U6 $U7 $U8 $U9 $U10; do r EXPIRE reco:user:$u 900; done

echo "Initialisation Redis terminée."
echo "Clés présentes : $(redis-cli "${ARGS[@]}" DBSIZE)"