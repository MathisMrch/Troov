// =============================================================================
// init_neo4j.cypher : initialisation Neo4j (10 utilisateurs, 46 marques, 84 produits)
// =============================================================================

// -----------------------------------------------------------------------------
// 1. Contraintes et index
// -----------------------------------------------------------------------------
CREATE CONSTRAINT user_id IF NOT EXISTS
FOR (u:User) REQUIRE u.id IS UNIQUE;

CREATE CONSTRAINT product_id IF NOT EXISTS
FOR (p:Product) REQUIRE p.id IS UNIQUE;

CREATE CONSTRAINT category_id IF NOT EXISTS
FOR (c:Category) REQUIRE c.id IS UNIQUE;

CREATE CONSTRAINT brand_id IF NOT EXISTS
FOR (b:Brand) REQUIRE b.id IS UNIQUE;

CREATE INDEX user_username IF NOT EXISTS
FOR (u:User) ON (u.username);

CREATE INDEX product_status IF NOT EXISTS
FOR (p:Product) ON (p.status);

CREATE INDEX category_slug IF NOT EXISTS
FOR (c:Category) ON (c.slug);

// -----------------------------------------------------------------------------
// 2. Données de test : 10 utilisateurs
// -----------------------------------------------------------------------------
UNWIND [
  {id: '64f0000000000000000000a1', username: 'marie_75'},
  {id: '64f0000000000000000000a2', username: 'lucas_37'},
  {id: '64f0000000000000000000a3', username: 'sofia_44'},
  {id: '64f0000000000000000000a4', username: 'thomas_69'},
  {id: '64f0000000000000000000a5', username: 'chloe_75'},
  {id: '64f0000000000000000000a6', username: 'hugo_33'},
  {id: '64f0000000000000000000a7', username: 'emma_59'},
  {id: '64f0000000000000000000a8', username: 'leo_31'},
  {id: '64f0000000000000000000a9', username: 'jade_13'},
  {id: '64f0000000000000000000aa', username: 'noah_67'}
] AS row
MERGE (u:User {id: row.id})
  ON CREATE SET u.username = row.username;

// -----------------------------------------------------------------------------
// 3. Données de test : 12 catégories et 46 marques (ids identiques à MongoDB)
// -----------------------------------------------------------------------------
UNWIND [
  {id: 1,  name: 'Informatique',           slug: 'informatique'},
  {id: 2,  name: 'Électronique',           slug: 'electronique'},
  {id: 3,  name: 'Jeux vidéo et consoles', slug: 'jeux_video'},
  {id: 4,  name: 'Ameublement',            slug: 'ameublement'},
  {id: 5,  name: 'Vêtements',              slug: 'vetements'},
  {id: 6,  name: 'Chaussures',             slug: 'chaussures'},
  {id: 7,  name: 'Sport',                  slug: 'sport'},
  {id: 8,  name: 'Jeux et jouets',         slug: 'jeux_jouets'},
  {id: 9,  name: 'Bébé et puériculture',   slug: 'bebe'},
  {id: 10, name: 'Livres et BD',           slug: 'livres'},
  {id: 11, name: 'Musique et instruments', slug: 'musique'},
  {id: 12, name: 'Autres',                 slug: 'autres'}
] AS row
MERGE (c:Category {id: row.id})
  SET c.name = row.name, c.slug = row.slug;

UNWIND [
  {id: 1,  name: 'Apple'},
  {id: 2,  name: 'Dell'},
  {id: 3,  name: 'HP'},
  {id: 4,  name: 'Lenovo'},
  {id: 5,  name: 'Asus'},
  {id: 6,  name: 'Samsung'},
  {id: 7,  name: 'Sony'},
  {id: 8,  name: 'Bose'},
  {id: 9,  name: 'JBL'},
  {id: 10, name: 'Canon'},
  {id: 11, name: 'Nintendo'},
  {id: 12, name: 'PlayStation'},
  {id: 13, name: 'Xbox'},
  {id: 14, name: 'Dyson'},
  {id: 15, name: 'Bosch'},
  {id: 16, name: 'Whirlpool'},
  {id: 17, name: 'Moulinex'},
  {id: 18, name: 'Ikea'},
  {id: 19, name: 'Maisons du Monde'},
  {id: 20, name: 'Kärcher'},
  {id: 21, name: 'Weber'},
  {id: 22, name: 'Zara'},
  {id: 23, name: 'H&M'},
  {id: 24, name: "Levi's"},
  {id: 25, name: 'Uniqlo'},
  {id: 26, name: 'Nike'},
  {id: 27, name: 'Adidas'},
  {id: 28, name: 'Converse'},
  {id: 29, name: 'Vans'},
  {id: 30, name: 'Dr. Martens'},
  {id: 31, name: 'Decathlon'},
  {id: 32, name: 'Salomon'},
  {id: 33, name: 'Garmin'},
  {id: 34, name: 'Lego'},
  {id: 35, name: 'Playmobil'},
  {id: 36, name: 'Mattel'},
  {id: 37, name: 'Hasbro'},
  {id: 38, name: 'Chicco'},
  {id: 39, name: 'Cybex'},
  {id: 40, name: 'Stokke'},
  {id: 41, name: 'Gallimard'},
  {id: 42, name: 'Hachette'},
  {id: 43, name: 'Fender'},
  {id: 44, name: 'Gibson'},
  {id: 45, name: 'Yamaha'},
  {id: 46, name: 'Autre'}
] AS row
MERGE (b:Brand {id: row.id})
  SET b.name = row.name;

// -----------------------------------------------------------------------------
// 4. Données de test : 84 produits, vendeurs, catégories, marques
// -----------------------------------------------------------------------------
UNWIND [
  // Cat 1 : Informatique
  {id: '64f0000000000000000000b1', seller: '64f0000000000000000000a1', category: 1,  brand: 1},
  {id: '64f0000000000000000000b2', seller: '64f0000000000000000000a5', category: 1,  brand: 1},
  {id: '64f0000000000000000000b3', seller: '64f0000000000000000000a2', category: 1,  brand: 2},
  {id: '64f0000000000000000000b4', seller: '64f0000000000000000000a6', category: 1,  brand: 3},
  {id: '64f0000000000000000000b5', seller: '64f0000000000000000000a4', category: 1,  brand: 4},
  {id: '64f0000000000000000000b6', seller: '64f0000000000000000000a7', category: 1,  brand: 5},
  {id: '64f0000000000000000000b7', seller: '64f0000000000000000000a8', category: 1,  brand: 1},
  // Cat 2 : Électronique
  {id: '64f0000000000000000000b8', seller: '64f0000000000000000000a5', category: 2,  brand: 1},
  {id: '64f0000000000000000000b9', seller: '64f0000000000000000000a9', category: 2,  brand: 1},
  {id: '64f0000000000000000000ba', seller: '64f0000000000000000000a4', category: 2,  brand: 1},
  {id: '64f0000000000000000000bb', seller: '64f0000000000000000000a7', category: 2,  brand: 6},
  {id: '64f0000000000000000000bc', seller: '64f0000000000000000000a3', category: 2,  brand: 7},
  {id: '64f0000000000000000000bd', seller: '64f0000000000000000000aa', category: 2,  brand: 8},
  {id: '64f0000000000000000000be', seller: '64f0000000000000000000a1', category: 2,  brand: 9},
  {id: '64f0000000000000000000bf', seller: '64f0000000000000000000a6', category: 2,  brand: 10},
  // Cat 3 : Jeux vidéo et consoles
  {id: '64f0000000000000000000c0', seller: '64f0000000000000000000a2', category: 3,  brand: 11},
  {id: '64f0000000000000000000c1', seller: '64f0000000000000000000a8', category: 3,  brand: 11},
  {id: '64f0000000000000000000c2', seller: '64f0000000000000000000a6', category: 3,  brand: 11},
  {id: '64f0000000000000000000c3', seller: '64f0000000000000000000a5', category: 3,  brand: 12},
  {id: '64f0000000000000000000c4', seller: '64f0000000000000000000a4', category: 3,  brand: 12},
  {id: '64f0000000000000000000c5', seller: '64f0000000000000000000a3', category: 3,  brand: 13},
  {id: '64f0000000000000000000c6', seller: '64f0000000000000000000a9', category: 3,  brand: 13},
  // Cat 4 : Ameublement
  {id: '64f0000000000000000000c7', seller: '64f0000000000000000000a5', category: 4,  brand: 18},
  {id: '64f0000000000000000000c8', seller: '64f0000000000000000000a1', category: 4,  brand: 18},
  {id: '64f0000000000000000000c9', seller: '64f0000000000000000000a3', category: 4,  brand: 19},
  {id: '64f0000000000000000000ca', seller: '64f0000000000000000000a6', category: 4,  brand: 19},
  {id: '64f0000000000000000000cb', seller: '64f0000000000000000000a7', category: 4,  brand: 15},
  {id: '64f0000000000000000000cc', seller: '64f0000000000000000000a8', category: 4,  brand: 16},
  {id: '64f0000000000000000000cd', seller: '64f0000000000000000000aa', category: 4,  brand: 46},
  // Cat 5 : Vêtements
  {id: '64f0000000000000000000ce', seller: '64f0000000000000000000a1', category: 5,  brand: 22},
  {id: '64f0000000000000000000cf', seller: '64f0000000000000000000a3', category: 5,  brand: 22},
  {id: '64f0000000000000000000d0', seller: '64f0000000000000000000a5', category: 5,  brand: 22},
  {id: '64f0000000000000000000d1', seller: '64f0000000000000000000a7', category: 5,  brand: 23},
  {id: '64f0000000000000000000d2', seller: '64f0000000000000000000a2', category: 5,  brand: 24},
  {id: '64f0000000000000000000d3', seller: '64f0000000000000000000a6', category: 5,  brand: 24},
  {id: '64f0000000000000000000d4', seller: '64f0000000000000000000aa', category: 5,  brand: 25},
  {id: '64f0000000000000000000d5', seller: '64f0000000000000000000a9', category: 5,  brand: 27},
  // Cat 6 : Chaussures
  {id: '64f0000000000000000000d6', seller: '64f0000000000000000000a1', category: 6,  brand: 26},
  {id: '64f0000000000000000000d7', seller: '64f0000000000000000000a5', category: 6,  brand: 26},
  {id: '64f0000000000000000000d8', seller: '64f0000000000000000000a8', category: 6,  brand: 26},
  {id: '64f0000000000000000000d9', seller: '64f0000000000000000000a4', category: 6,  brand: 27},
  {id: '64f0000000000000000000da', seller: '64f0000000000000000000a3', category: 6,  brand: 28},
  {id: '64f0000000000000000000db', seller: '64f0000000000000000000a6', category: 6,  brand: 29},
  {id: '64f0000000000000000000dc', seller: '64f0000000000000000000a5', category: 6,  brand: 30},
  {id: '64f0000000000000000000dd', seller: '64f0000000000000000000aa', category: 6,  brand: 32},
  // Cat 7 : Sport
  {id: '64f0000000000000000000de', seller: '64f0000000000000000000a2', category: 7,  brand: 31},
  {id: '64f0000000000000000000df', seller: '64f0000000000000000000a7', category: 7,  brand: 31},
  {id: '64f0000000000000000000e0', seller: '64f0000000000000000000aa', category: 7,  brand: 32},
  {id: '64f0000000000000000000e1', seller: '64f0000000000000000000a4', category: 7,  brand: 33},
  {id: '64f0000000000000000000e2', seller: '64f0000000000000000000a9', category: 7,  brand: 33},
  {id: '64f0000000000000000000e3', seller: '64f0000000000000000000a8', category: 7,  brand: 27},
  {id: '64f0000000000000000000e4', seller: '64f0000000000000000000a1', category: 7,  brand: 31},
  // Cat 8 : Jeux et jouets
  {id: '64f0000000000000000000e5', seller: '64f0000000000000000000a4', category: 8,  brand: 34},
  {id: '64f0000000000000000000e6', seller: '64f0000000000000000000a2', category: 8,  brand: 34},
  {id: '64f0000000000000000000e7', seller: '64f0000000000000000000a5', category: 8,  brand: 35},
  {id: '64f0000000000000000000e8', seller: '64f0000000000000000000a3', category: 8,  brand: 36},
  {id: '64f0000000000000000000e9', seller: '64f0000000000000000000a7', category: 8,  brand: 37},
  {id: '64f0000000000000000000ea', seller: '64f0000000000000000000a8', category: 8,  brand: 46},
  // Cat 9 : Bébé et puériculture
  {id: '64f0000000000000000000eb', seller: '64f0000000000000000000a5', category: 9,  brand: 39},
  {id: '64f0000000000000000000ec', seller: '64f0000000000000000000a6', category: 9,  brand: 39},
  {id: '64f0000000000000000000ed', seller: '64f0000000000000000000a1', category: 9,  brand: 38},
  {id: '64f0000000000000000000ee', seller: '64f0000000000000000000a9', category: 9,  brand: 38},
  {id: '64f0000000000000000000ef', seller: '64f0000000000000000000aa', category: 9,  brand: 40},
  {id: '64f0000000000000000000f0', seller: '64f0000000000000000000a3', category: 9,  brand: 40},
  // Cat 10 : Livres et BD
  {id: '64f0000000000000000000f1', seller: '64f0000000000000000000a3', category: 10, brand: 41},
  {id: '64f0000000000000000000f2', seller: '64f0000000000000000000a5', category: 10, brand: 41},
  {id: '64f0000000000000000000f3', seller: '64f0000000000000000000a7', category: 10, brand: 42},
  {id: '64f0000000000000000000f4', seller: '64f0000000000000000000a8', category: 10, brand: 42},
  {id: '64f0000000000000000000f5', seller: '64f0000000000000000000a1', category: 10, brand: 46},
  {id: '64f0000000000000000000f6', seller: '64f0000000000000000000a4', category: 10, brand: 46},
  // Cat 11 : Musique et instruments
  {id: '64f0000000000000000000f7', seller: '64f0000000000000000000a4', category: 11, brand: 43},
  {id: '64f0000000000000000000f8', seller: '64f0000000000000000000a6', category: 11, brand: 43},
  {id: '64f0000000000000000000f9', seller: '64f0000000000000000000a5', category: 11, brand: 44},
  {id: '64f0000000000000000000fa', seller: '64f0000000000000000000a2', category: 11, brand: 45},
  {id: '64f0000000000000000000fb', seller: '64f0000000000000000000aa', category: 11, brand: 45},
  {id: '64f0000000000000000000fc', seller: '64f0000000000000000000a9', category: 11, brand: 45},
  // Cat 12 : Autres
  {id: '64f0000000000000000000fd', seller: '64f0000000000000000000a1', category: 12, brand: 14},
  {id: '64f0000000000000000000fe', seller: '64f0000000000000000000a5', category: 12, brand: 14},
  {id: '64f0000000000000000000ff', seller: '64f0000000000000000000a3', category: 12, brand: 17},
  {id: '64f000000000000000000100', seller: '64f0000000000000000000a7', category: 12, brand: 20},
  {id: '64f000000000000000000101', seller: '64f0000000000000000000a6', category: 12, brand: 21},
  {id: '64f000000000000000000102', seller: '64f0000000000000000000a8', category: 12, brand: 15},
  {id: '64f000000000000000000103', seller: '64f0000000000000000000a9', category: 12, brand: 16},
  {id: '64f000000000000000000104', seller: '64f0000000000000000000a2', category: 12, brand: 46}
] AS row
MERGE (p:Product {id: row.id})
  ON CREATE SET p.status = 'active'
WITH p, row
MATCH (u:User {id: row.seller})
MATCH (c:Category {id: row.category})
MATCH (b:Brand {id: row.brand})
MERGE (u)-[:PUBLISHED]->(p)
MERGE (p)-[:IN_CATEGORY]->(c)
MERGE (p)-[:HAS_BRAND]->(b);

// -----------------------------------------------------------------------------
// 5. Données de test : FOLLOWS
// -----------------------------------------------------------------------------
UNWIND [
  {a: '64f0000000000000000000a1', b: '64f0000000000000000000a2'},
  {a: '64f0000000000000000000a1', b: '64f0000000000000000000a5'},
  {a: '64f0000000000000000000a2', b: '64f0000000000000000000a3'},
  {a: '64f0000000000000000000a2', b: '64f0000000000000000000a4'},
  {a: '64f0000000000000000000a3', b: '64f0000000000000000000a1'},
  {a: '64f0000000000000000000a4', b: '64f0000000000000000000a6'},
  {a: '64f0000000000000000000a5', b: '64f0000000000000000000a1'},
  {a: '64f0000000000000000000a6', b: '64f0000000000000000000a4'},
  {a: '64f0000000000000000000a7', b: '64f0000000000000000000a3'},
  {a: '64f0000000000000000000a8', b: '64f0000000000000000000a2'},
  {a: '64f0000000000000000000a9', b: '64f0000000000000000000a5'},
  {id: '64f0000000000000000000aa', a: '64f0000000000000000000aa', b: '64f0000000000000000000a4'}
] AS row
MATCH (a:User {id: row.a}), (b:User {id: row.b})
MERGE (a)-[r:FOLLOWS]->(b)
  ON CREATE SET r.followedAt = datetime();

// -----------------------------------------------------------------------------
// 6. Données de test : LIKES
// -----------------------------------------------------------------------------
UNWIND [
  {u: '64f0000000000000000000a1', p: '64f0000000000000000000b8'},
  {u: '64f0000000000000000000a1', p: '64f0000000000000000000c7'},
  {u: '64f0000000000000000000a2', p: '64f0000000000000000000b1'},
  {u: '64f0000000000000000000a2', p: '64f0000000000000000000c3'},
  {u: '64f0000000000000000000a3', p: '64f0000000000000000000ce'},
  {u: '64f0000000000000000000a3', p: '64f0000000000000000000f1'},
  {u: '64f0000000000000000000a4', p: '64f0000000000000000000c0'},
  {u: '64f0000000000000000000a4', p: '64f0000000000000000000f9'},
  {u: '64f0000000000000000000a5', p: '64f0000000000000000000b1'},
  {u: '64f0000000000000000000a5', p: '64f0000000000000000000fd'},
  {u: '64f0000000000000000000a6', p: '64f0000000000000000000bc'},
  {u: '64f0000000000000000000a7', p: '64f0000000000000000000ff'},
  {u: '64f0000000000000000000a8', p: '64f0000000000000000000e1'},
  {u: '64f0000000000000000000a9', p: '64f0000000000000000000eb'},
  {u: '64f0000000000000000000aa', p: '64f0000000000000000000f7'}
] AS row
MATCH (u:User {id: row.u}), (p:Product {id: row.p})
MERGE (u)-[:LIKES]->(p);

// -----------------------------------------------------------------------------
// 7. Données de test : VIEWED
// -----------------------------------------------------------------------------
UNWIND [
  {u: '64f0000000000000000000a1', p: '64f0000000000000000000b3', n: 2},
  {u: '64f0000000000000000000a1', p: '64f0000000000000000000eb', n: 1},
  {u: '64f0000000000000000000a2', p: '64f0000000000000000000c5', n: 1},
  {u: '64f0000000000000000000a3', p: '64f0000000000000000000bc', n: 3},
  {u: '64f0000000000000000000a4', p: '64f0000000000000000000e1', n: 2},
  {u: '64f0000000000000000000a5', p: '64f0000000000000000000c9', n: 1},
  {u: '64f0000000000000000000a6', p: '64f0000000000000000000d6', n: 2},
  {u: '64f0000000000000000000a7', p: '64f0000000000000000000f1', n: 1},
  {u: '64f0000000000000000000a8', p: '64f0000000000000000000c3', n: 2},
  {u: '64f0000000000000000000a9', p: '64f0000000000000000000d0', n: 1},
  {u: '64f0000000000000000000aa', p: '64f0000000000000000000dd', n: 2}
] AS row
MATCH (u:User {id: row.u}), (p:Product {id: row.p})
MERGE (u)-[r:VIEWED]->(p)
  ON CREATE SET r.viewCount = row.n;

// -----------------------------------------------------------------------------
// 8. Vérification
//    Attendu : User 10, Product 84, Category 12, Brand 46
//              PUBLISHED 84, IN_CATEGORY 84, HAS_BRAND 84
// -----------------------------------------------------------------------------
MATCH (n)
RETURN 'node' AS kind, labels(n)[0] AS name, count(*) AS total
UNION
MATCH ()-[r]->()
RETURN 'relationship' AS kind, type(r) AS name, count(*) AS total;