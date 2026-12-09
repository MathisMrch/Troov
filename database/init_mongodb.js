// =============================================================================
// init_mongodb.js : initialisation MongoDB (84 annonces, 10 utilisateurs, 46 marques)
// Base cible : WebData
// =============================================================================

const SEED = true;
const database = db.getSiblingDB("WebData");

const I = NumberInt;
const D = NumberDecimal;

// -----------------------------------------------------------------------------
// Identifiants fixes (identiques dans Neo4j et Redis)
// -----------------------------------------------------------------------------
const U1  = ObjectId("64f0000000000000000000a1"); // marie_75  (Tours)
const U2  = ObjectId("64f0000000000000000000a2"); // lucas_37  (Tours)
const U3  = ObjectId("64f0000000000000000000a3"); // sofia_44  (Nantes)
const U4  = ObjectId("64f0000000000000000000a4"); // thomas_69 (Lyon)
const U5  = ObjectId("64f0000000000000000000a5"); // chloe_75  (Paris)
const U6  = ObjectId("64f0000000000000000000a6"); // hugo_33   (Bordeaux)
const U7  = ObjectId("64f0000000000000000000a7"); // emma_59   (Lille)
const U8  = ObjectId("64f0000000000000000000a8"); // leo_31    (Toulouse)
const U9  = ObjectId("64f0000000000000000000a9"); // jade_13   (Marseille)
const U10 = ObjectId("64f0000000000000000000aa"); // noah_67   (Strasbourg)

// Génère les ObjectId L1..L84 (64f0000000000000000000b1 -> 64f000000000000000000104)
const lid = (n) => ObjectId("64f00000000000000000" + (0xb0 + n).toString(16).padStart(4, "0"));

// -----------------------------------------------------------------------------
// Utilitaire : crée la collection ou met à jour son validateur
// -----------------------------------------------------------------------------
function ensureCollection(name, validator) {
  const exists = database.getCollectionNames().includes(name);
  const options = validator
    ? { validator: { $jsonSchema: validator }, validationLevel: "moderate", validationAction: "error" }
    : {};
  if (!exists) {
    database.createCollection(name, options);
    print(`+ collection créée : ${name}`);
  } else if (validator) {
    database.runCommand({ collMod: name, ...options });
    print(`~ validateur mis à jour : ${name}`);
  }
}

const intId = { bsonType: ["int", "long"] };

// -----------------------------------------------------------------------------
// 1. users
// -----------------------------------------------------------------------------
ensureCollection("users", {
  bsonType: "object",
  required: ["username", "email", "createdAt"],
  properties: {
    username: { bsonType: "string", minLength: 3, maxLength: 30 },
    email: { bsonType: "string", pattern: "^.+@.+\\..+$" },
    firstName: { bsonType: "string" },
    lastName: { bsonType: "string" },
    bio: { bsonType: "string", maxLength: 500 },
    city: { bsonType: "string" },
    passwordHash: { bsonType: "string" },
    preferences: { bsonType: "array", items: intId },
    createdAt: { bsonType: "date" }
  }
});

database.users.createIndex({ username: 1 }, { unique: true });
database.users.createIndex({ email: 1 }, { unique: true });

// -----------------------------------------------------------------------------
// 2. categories
// -----------------------------------------------------------------------------
ensureCollection("categories", {
  bsonType: "object",
  required: ["_id", "name", "slug"],
  properties: {
    _id: intId,
    name: { bsonType: "string" },
    slug: { bsonType: "string" }
  }
});
database.categories.createIndex({ slug: 1 }, { unique: true });

// -----------------------------------------------------------------------------
// 3. conditions
// -----------------------------------------------------------------------------
ensureCollection("conditions", {
  bsonType: "object",
  required: ["_id", "label", "slug"],
  properties: {
    _id: intId,
    label: { bsonType: "string" },
    slug: { bsonType: "string" }
  }
});
database.conditions.createIndex({ slug: 1 }, { unique: true });

// -----------------------------------------------------------------------------
// 4. brands
// -----------------------------------------------------------------------------
ensureCollection("brands", {
  bsonType: "object",
  required: ["_id", "name", "slug"],
  properties: {
    _id: intId,
    name: { bsonType: "string" },
    slug: { bsonType: "string" }
  }
});
database.brands.createIndex({ name: 1 }, { unique: true });
database.brands.createIndex({ slug: 1 }, { unique: true });

// -----------------------------------------------------------------------------
// 5. listings
// -----------------------------------------------------------------------------
ensureCollection("listings", {
  bsonType: "object",
  required: ["title", "price", "categoryId", "brandId", "conditionId", "sellerId", "status", "createdAt"],
  properties: {
    title: { bsonType: "string", minLength: 3, maxLength: 100 },
    description: { bsonType: "string", maxLength: 2000 },
    price: { bsonType: "decimal", minimum: 0 },
    categoryId: intId,
    brandId: intId,
    conditionId: intId,
    images: { bsonType: "array", items: { bsonType: "string" } },
    location: {
      bsonType: "object",
      properties: {
        city: { bsonType: "string" },
        postalCode: { bsonType: "string" }
      }
    },
    sellerId: { bsonType: "objectId" },
    status: { enum: ["active", "sold", "deleted"] },
    createdAt: { bsonType: "date" }
  }
});

database.listings.createIndex({ sellerId: 1 });
database.listings.createIndex({ categoryId: 1, price: 1 });
database.listings.createIndex({ brandId: 1 });
database.listings.createIndex({ createdAt: -1 });

// -----------------------------------------------------------------------------
// 6. counters
// -----------------------------------------------------------------------------
ensureCollection("counters", null);

// -----------------------------------------------------------------------------
// 7. Données de test (idempotentes)
// -----------------------------------------------------------------------------
if (SEED) {
  const now = new Date();
  const upsertAll = (coll, docs) =>
    docs.forEach(d => database[coll].replaceOne({ _id: d._id }, d, { upsert: true }));

  // 12 catégories
  upsertAll("categories", [
    { _id: I(1),  name: "Informatique",           slug: "informatique" },
    { _id: I(2),  name: "Électronique",           slug: "electronique" },
    { _id: I(3),  name: "Jeux vidéo et consoles", slug: "jeux_video" },
    { _id: I(4),  name: "Ameublement",            slug: "ameublement" },
    { _id: I(5),  name: "Vêtements",              slug: "vetements" },
    { _id: I(6),  name: "Chaussures",             slug: "chaussures" },
    { _id: I(7),  name: "Sport",                  slug: "sport" },
    { _id: I(8),  name: "Jeux et jouets",         slug: "jeux_jouets" },
    { _id: I(9),  name: "Bébé et puériculture",   slug: "bebe" },
    { _id: I(10), name: "Livres et BD",           slug: "livres" },
    { _id: I(11), name: "Musique et instruments", slug: "musique" },
    { _id: I(12), name: "Autres",                 slug: "autres" }
  ]);

  // 5 états
  upsertAll("conditions", [
    { _id: I(1), label: "Neuf avec emballage/étiquette", slug: "scelle" },
    { _id: I(2), label: "Neuf sans emballage",           slug: "neuf" },
    { _id: I(3), label: "Très bon état",                 slug: "tres_bon_etat" },
    { _id: I(4), label: "Bon état",                      slug: "bon_etat" },
    { _id: I(5), label: "État correct",                  slug: "etat_correct" }
  ]);

  // 46 marques
  upsertAll("brands", [
    { _id: I(1),  name: "Apple",            slug: "apple" },
    { _id: I(2),  name: "Dell",             slug: "dell" },
    { _id: I(3),  name: "HP",               slug: "hp" },
    { _id: I(4),  name: "Lenovo",           slug: "lenovo" },
    { _id: I(5),  name: "Asus",             slug: "asus" },
    { _id: I(6),  name: "Samsung",          slug: "samsung" },
    { _id: I(7),  name: "Sony",             slug: "sony" },
    { _id: I(8),  name: "Bose",             slug: "bose" },
    { _id: I(9),  name: "JBL",              slug: "jbl" },
    { _id: I(10), name: "Canon",            slug: "canon" },
    { _id: I(11), name: "Nintendo",         slug: "nintendo" },
    { _id: I(12), name: "PlayStation",      slug: "playstation" },
    { _id: I(13), name: "Xbox",             slug: "xbox" },
    { _id: I(14), name: "Dyson",            slug: "dyson" },
    { _id: I(15), name: "Bosch",            slug: "bosch" },
    { _id: I(16), name: "Whirlpool",        slug: "whirlpool" },
    { _id: I(17), name: "Moulinex",         slug: "moulinex" },
    { _id: I(18), name: "Ikea",             slug: "ikea" },
    { _id: I(19), name: "Maisons du Monde", slug: "maisons_du_monde" },
    { _id: I(20), name: "Kärcher",          slug: "karcher" },
    { _id: I(21), name: "Weber",            slug: "weber" },
    { _id: I(22), name: "Zara",             slug: "zara" },
    { _id: I(23), name: "H&M",              slug: "hm" },
    { _id: I(24), name: "Levi's",           slug: "levis" },
    { _id: I(25), name: "Uniqlo",           slug: "uniqlo" },
    { _id: I(26), name: "Nike",             slug: "nike" },
    { _id: I(27), name: "Adidas",           slug: "adidas" },
    { _id: I(28), name: "Converse",         slug: "converse" },
    { _id: I(29), name: "Vans",             slug: "vans" },
    { _id: I(30), name: "Dr. Martens",      slug: "dr_martens" },
    { _id: I(31), name: "Decathlon",        slug: "decathlon" },
    { _id: I(32), name: "Salomon",          slug: "salomon" },
    { _id: I(33), name: "Garmin",           slug: "garmin" },
    { _id: I(34), name: "Lego",             slug: "lego" },
    { _id: I(35), name: "Playmobil",        slug: "playmobil" },
    { _id: I(36), name: "Mattel",           slug: "mattel" },
    { _id: I(37), name: "Hasbro",           slug: "hasbro" },
    { _id: I(38), name: "Chicco",           slug: "chicco" },
    { _id: I(39), name: "Cybex",            slug: "cybex" },
    { _id: I(40), name: "Stokke",           slug: "stokke" },
    { _id: I(41), name: "Gallimard",        slug: "gallimard" },
    { _id: I(42), name: "Hachette",         slug: "hachette" },
    { _id: I(43), name: "Fender",           slug: "fender" },
    { _id: I(44), name: "Gibson",           slug: "gibson" },
    { _id: I(45), name: "Yamaha",           slug: "yamaha" },
    { _id: I(46), name: "Autre",            slug: "autre" }
  ]);

  [["categories", 12], ["conditions", 5], ["brands", 46]].forEach(([name, seq]) =>
    database.counters.updateOne({ _id: name }, { $max: { seq: I(seq) } }, { upsert: true })
  );

  // Mot de passe commun : Password123!
  const PWD = "scrypt$16384$8$1$a9d759519bd65b8b761cfb51624583bd$c1b9791d9be6dca72f561e8a42917872076ee2d86bd5571155851b2bc63a7417";

  upsertAll("users", [
    { _id: U1,  username: "marie_75",  email: "marie_75@example.com",  passwordHash: PWD, firstName: "Marie",  lastName: "Martin",   city: "Tours",      bio: "High-tech Apple, mode et maison à Tours.",          preferences: [I(1), I(5)],       createdAt: now },
    { _id: U2,  username: "lucas_37",  email: "lucas_37@example.com",  passwordHash: PWD, firstName: "Lucas",  lastName: "Bernard",  city: "Tours",      bio: "Informatique, gaming et vélo autour de Tours.",      preferences: [I(1), I(3), I(7)], createdAt: now },
    { _id: U3,  username: "sofia_44",  email: "sofia_44@example.com",  passwordHash: PWD, firstName: "Sofia",  lastName: "Petit",    city: "Nantes",     bio: "Étudiante à Nantes : vêtements, déco et romans.",   preferences: [I(4), I(5), I(10)],createdAt: now },
    { _id: U4,  username: "thomas_69", email: "thomas_69@example.com", passwordHash: PWD, firstName: "Thomas", lastName: "Roux",     city: "Lyon",       bio: "Musicien et sportif à Lyon.",                       preferences: [I(7), I(11)],      createdAt: now },
    { _id: U5,  username: "chloe_75",  email: "chloe_75@example.com",  passwordHash: PWD, firstName: "Chloé",  lastName: "Moreau",   city: "Paris",      bio: "Jeune maman à Paris : puériculture, déco et mode.", preferences: [I(2), I(4), I(9)], createdAt: now },
    { _id: U6,  username: "hugo_33",   email: "hugo_33@example.com",   passwordHash: PWD, firstName: "Hugo",   lastName: "Laurent",  city: "Bordeaux",   bio: "Photo, glisse et musique à Bordeaux.",              preferences: [I(2), I(6), I(11)],createdAt: now },
    { _id: U7,  username: "emma_59",   email: "emma_59@example.com",   passwordHash: PWD, firstName: "Emma",   lastName: "Lefebvre", city: "Lille",      bio: "Bricolage, électroménager et BD à Lille.",          preferences: [I(4), I(10), I(12)],createdAt: now },
    { _id: U8,  username: "leo_31",    email: "leo_31@example.com",    passwordHash: PWD, firstName: "Léo",    lastName: "Garcia",   city: "Toulouse",   bio: "Running, jeux vidéo et outillage à Toulouse.",      preferences: [I(3), I(7), I(12)],createdAt: now },
    { _id: U9,  username: "jade_13",   email: "jade_13@example.com",   passwordHash: PWD, firstName: "Jade",   lastName: "Fournier", city: "Marseille",  bio: "Sportwear, smartphones et articles bébé.",          preferences: [I(2), I(5), I(9)], createdAt: now },
    { _id: U10, username: "noah_67",   email: "noah_67@example.com",   passwordHash: PWD, firstName: "Noah",   lastName: "Meyer",    city: "Strasbourg", bio: "Ski, randonnée et guitares acoustiques.",           preferences: [I(6), I(7), I(11)],createdAt: now }
  ]);

  const listing = (num, sellerId, title, price, categoryId, brandId, conditionId, city, postalCode, description) => {
    const _id = lid(num);
    return {
      _id, title, description,
      price: D(price),
      categoryId: I(categoryId), brandId: I(brandId), conditionId: I(conditionId),
      images: [`https://cdn.example.com/listings/${_id.toHexString()}/1.jpg`],
      location: { city, postalCode },
      sellerId,
      status: "active",
      createdAt: new Date(now.getTime() - num * 3600000)
    };
  };

  // 84 annonces couvrant les 12 catégories, 46 marques, 5 états et 9 villes
  upsertAll("listings", [
    // --- Cat 1 : Informatique (1..7) ---
    listing(1,  U1,  "MacBook Air M2 13 pouces 256 Go",          "780.00",  1,  1, 3, "Tours",      "37000", "Batterie à 96 %, vendu avec chargeur MagSafe d'origine."),
    listing(2,  U5,  "MacBook Pro 14 pouces M1 Pro 512 Go",      "1150.00", 1,  1, 3, "Paris",      "75011", "16 Go RAM, écran Liquid Retina XDR impeccable."),
    listing(3,  U2,  "PC Portable Dell XPS 13 Core i7",           "540.00",  1,  2, 4, "Tours",      "37000", "16 Go RAM, SSD 512 Go, léger accroc sur le capot."),
    listing(4,  U6,  "PC Portable HP Envy x360 tactile",         "460.00",  1,  3, 3, "Bordeaux",   "33000", "Charnière 360 degrés, stylet inclus."),
    listing(5,  U4,  "Écran PC Lenovo ThinkVision 27 pouces",     "160.00",  1,  4, 3, "Lyon",       "69001", "Dalle IPS QHD idéale pour le télétravail."),
    listing(6,  U7,  "PC Gamer Asus ROG Strix G15 RTX 3060",     "690.00",  1,  5, 4, "Lille",      "59000", "Écran 144 Hz, parfait pour jouer en Full HD."),
    listing(7,  U8,  "Tablette iPad Air 5 64 Go Wi-Fi",          "410.00",  1,  1, 2, "Toulouse",   "31000", "Puce M1, utilisée 3 fois, avec coque magnétique."),

    // --- Cat 2 : Électronique (8..15) ---
    listing(8,  U5,  "iPhone 14 128 Go Bleu nuit",                "520.00",  2,  1, 3, "Paris",      "75011", "Toujours protégé par verre trempé et coque."),
    listing(9,  U9,  "iPhone 13 128 Go Minuit",                   "340.00",  2,  1, 5, "Marseille",  "13001", "Batterie à 83 %, micro-rayures sur le contour."),
    listing(10, U4,  "iPhone 15 Pro 256 Go Titane naturel",       "890.00",  2,  1, 1, "Lyon",       "69002", "Boîte scellée avec facture d'achat."),
    listing(11, U7,  "Smartphone Samsung Galaxy S23 256 Go",      "450.00",  2,  6, 3, "Lille",      "59000", "Coloris noir fantôme, charge rapide 25 W."),
    listing(12, U3,  "Casque Bluetooth Sony WH-1000XM4",          "175.00",  2,  7, 2, "Nantes",     "44000", "Réduction de bruit active, housse de transport incluse."),
    listing(13, U10, "Enceinte Bose SoundLink Revolve+ II",       "165.00",  2,  8, 3, "Strasbourg", "67000", "Son à 360 degrés, autonomie 17 heures."),
    listing(14, U1,  "Enceinte portable JBL Flip 6",              "75.00",   2,  9, 1, "Tours",      "37000", "Neuve dans sa boîte scellée, cadeau en double."),
    listing(15, U6,  "Appareil photo hybride Canon EOS R50",      "560.00",  2, 10, 3, "Bordeaux",   "33000", "Vendu avec objectif 18-45 mm et carte SD 64 Go."),

    // --- Cat 3 : Jeux vidéo et consoles (16..22) ---
    listing(16, U2,  "Console Nintendo Switch OLED Blanche",      "230.00",  3, 11, 3, "Tours",      "37000", "Complète avec dock, Joy-Con et câble HDMI."),
    listing(17, U8,  "Console Nintendo Switch Lite Turquoise",    "130.00",  3, 11, 4, "Toulouse",   "31000", "Vendue avec pochette de transport rigide."),
    listing(18, U6,  "Console Nintendo Switch OLED + Zelda TOTK", "265.00",  3, 11, 2, "Bordeaux",   "33000", "État quasi neuf, jeu en boîte inclus."),
    listing(19, U5,  "Console PlayStation 5 Édition Standard",    "390.00",  3, 12, 3, "Paris",      "75015", "Lecteur Blu-ray, une manette DualSense incluse."),
    listing(20, U4,  "Manette DualSense PS5 Sony",                "45.00",   3, 12, 4, "Lyon",       "69002", "Aucun drift sur les joysticks, très réactive."),
    listing(21, U3,  "Console Xbox Series S 512 Go",              "180.00",  3, 13, 3, "Nantes",     "44000", "Compacte et silencieuse, avec une manette sans fil."),
    listing(22, U9,  "Console Xbox Series X 1 To",                "360.00",  3, 13, 3, "Marseille",  "13006", "4K 120 FPS, boîte d'origine conservée."),

    // --- Cat 4 : Ameublement (23..29) ---
    listing(23, U5,  "Fauteuil scandinave tissu gris Ikea",       "85.00",   4, 18, 4, "Paris",      "75015", "Assise confortable, pieds en chêne massif."),
    listing(24, U1,  "Bureau assis-debout blanc Ikea Trotten",    "140.00",  4, 18, 3, "Tours",      "37000", "Plateau 160x80 cm, réglage manuel par manivelle."),
    listing(25, U3,  "Miroir verrière industriel Maisons du Monde","65.00",   4, 19, 3, "Nantes",     "44000", "Cadre métal noir 80x110 cm, parfait état."),
    listing(26, U6,  "Table basse bois massif Maisons du Monde",  "120.00",  4, 19, 4, "Bordeaux",   "33000", "Style industriel avec tiroir de rangement."),
    listing(27, U7,  "Lave-linge hublot 8 kg Bosch Série 6",      "280.00",  4, 15, 3, "Lille",      "59000", "Silencieux, classe énergétique A."),
    listing(28, U8,  "Micro-ondes encastrable inox Whirlpool",    "95.00",   4, 16, 4, "Toulouse",   "31000", "Fonction grill et décongélation rapide."),
    listing(29, U10, "Lampe sur pied trépied bois naturel",       "40.00",   4, 46, 3, "Strasbourg", "67000", "Abat-jour en lin beige, ampoule LED fournie."),

    // --- Cat 5 : Vêtements (30..37) ---
    listing(30, U1,  "Robe fleurie Zara taille M",                "25.00",   5, 22, 3, "Tours",      "37000", "Portée deux fois, tissu fluide."),
    listing(31, U3,  "Veste blazer noire Zara taille S",          "35.00",   5, 22, 2, "Nantes",     "44000", "Jamais portée, étiquette coupée."),
    listing(32, U5,  "Manteau laine camel Zara taille L",         "55.00",   5, 22, 1, "Paris",      "75003", "Neuf avec étiquette, collection hiver."),
    listing(33, U7,  "Pull en maille beige H&M taille M",         "15.00",   5, 23, 4, "Lille",      "59000", "Doux et chaud, aucun accroc."),
    listing(34, U2,  "Jean droit 501 Levi's taille 38",           "42.00",   5, 24, 4, "Tours",      "37000", "Denim brut authentique, coupe droite."),
    listing(35, U6,  "Veste en jean sherpa Levi's taille L",      "65.00",   5, 24, 3, "Bordeaux",   "33000", "Doublure mouton synthétique très chaude."),
    listing(36, U10, "Doudoune ultra légère Uniqlo taille M",     "38.00",   5, 25, 3, "Strasbourg", "67000", "Coloris bleu marine, se range dans sa pochette."),
    listing(37, U9,  "Survêtement complet Adidas Originals T.L",  "48.00",   5, 27, 3, "Marseille",  "13008", "Veste zippée et pantalon assorti noirs."),

    // --- Cat 6 : Chaussures (38..45) ---
    listing(38, U1,  "Baskets Nike Air Max 90 pointure 39",       "60.00",   6, 26, 3, "Tours",      "37000", "Semelles propres, peu portées."),
    listing(39, U5,  "Baskets Nike Air Force 1 blanches T42",     "50.00",   6, 26, 4, "Paris",      "75011", "Cuir entretenu régulièrement."),
    listing(40, U8,  "Chaussures running Nike Pegasus 40 T43",    "75.00",   6, 26, 1, "Toulouse",   "31000", "Neuves dans leur boîte d'origine."),
    listing(41, U4,  "Baskets Adidas Stan Smith blanches T41",    "40.00",   6, 27, 3, "Lyon",       "69003", "Talon vert classique, très bon état."),
    listing(42, U3,  "Baskets montantes Converse Chuck Taylor T38","32.00",  6, 28, 4, "Nantes",     "44000", "Toile noire classique, lacets blancs."),
    listing(43, U6,  "Baskets skate Vans Old Skool noires T42",   "38.00",   6, 29, 3, "Bordeaux",   "33000", "Daim et toile, peu utilisées."),
    listing(44, U5,  "Boots cuir noir Dr. Martens 1460 T40",      "95.00",   6, 30, 4, "Paris",      "75003", "Cuir déjà assoupli, lacets d'origine."),
    listing(45, U10, "Chaussures randonnée Salomon X Ultra 4 T43","85.00",   6, 32, 3, "Strasbourg", "67000", "Membrane Gore-Tex imperméable."),

    // --- Cat 7 : Sport (46..52) ---
    listing(46, U2,  "VTT Rockrider ST 530 Decathlon",            "210.00",  7, 31, 4, "Tours",      "37000", "Freins à disque hydrauliques, taille L."),
    listing(47, U7,  "Vélo de ville Elops 520 Decathlon",         "165.00",  7, 31, 3, "Lille",      "59000", "Panier avant, porte-bagages et éclairage dynamo."),
    listing(48, U10, "Skis alpins Salomon QST 92 + fixations",    "240.00",  7, 32, 3, "Strasbourg", "67000", "Taille 177 cm, fartés et affûtés."),
    listing(49, U4,  "Montre GPS running Garmin Forerunner 255",  "190.00",  7, 33, 3, "Lyon",       "69006", "Idéale triathlon et course à pied, câble inclus."),
    listing(50, U9,  "Compteur vélo GPS Garmin Edge 530",         "145.00",  7, 33, 4, "Marseille",  "13008", "Cartographie Europe intégrée, support cintre."),
    listing(51, U8,  "Sac de sport Adidas Duffel 50L",            "25.00",   7, 27, 2, "Toulouse",   "31000", "Compartiment séparé pour chaussures."),
    listing(52, U1,  "Tapis de yoga et haltères 2x5 kg Decathlon","28.00",   7, 31, 3, "Tours",      "37000", "Lot complet pour fitness à domicile."),

    // --- Cat 8 : Jeux et jouets (53..58) ---
    listing(53, U4,  "Boîte Lego Star Wars Faucon Millenium",     "110.00",  8, 34, 1, "Lyon",       "69003", "Boîte neuve jamais ouverte, 1351 pièces."),
    listing(54, U2,  "Set Lego Technic Porsche 911 RSR",          "95.00",   8, 34, 3, "Tours",      "37000", "Monté une fois, notice et boîte fournies."),
    listing(55, U5,  "Château fort Playmobil Novelmore",          "55.00",   8, 35, 3, "Paris",      "75017", "Complet avec personnages et accessoires."),
    listing(56, U3,  "Maison de poupée Barbie Mattel",            "48.00",   8, 36, 4, "Nantes",     "44000", "3 étages avec mobilier inclus."),
    listing(57, U7,  "Jeu de société Monopoly Classique Hasbro",  "18.00",   8, 37, 3, "Lille",      "59000", "Toutes les cartes et pions métalliques présents."),
    listing(58, U8,  "Puzzle 1000 pièces Carte du Monde",         "12.00",   8, 46, 2, "Toulouse",   "31000", "Fait une seule fois, complet."),

    // --- Cat 9 : Bébé et puériculture (59..64) ---
    listing(59, U5,  "Poussette compacte Cybex Libelle",          "145.00",  9, 39, 3, "Paris",      "75017", "Ultra légère, homologuée bagage cabine avion."),
    listing(60, U6,  "Siège auto pivotant Cybex Sirona Z",        "185.00",  9, 39, 3, "Bordeaux",   "33000", "Fixation Isofix, housses lavées."),
    listing(61, U1,  "Lit parapluie pliable Chicco Good Night",   "45.00",   9, 38, 4, "Tours",      "37000", "Avec matelas et sac de transport."),
    listing(62, U9,  "Transat bébé balancelle Chicco",            "35.00",   9, 38, 3, "Marseille",  "13006", "Arche de jeux amovible, dossier inclinable."),
    listing(63, U10, "Chaise haute évolutive Stokke Tripp Trapp", "130.00",  9, 40, 4, "Strasbourg", "67000", "Bois de hêtre naturel, très robuste."),
    listing(64, U3,  "Baignoire pliable bébé Stokke Flexi Bath",  "25.00",   9, 40, 3, "Nantes",     "44000", "Gain de place idéal pour salle de bain."),

    // --- Cat 10 : Livres et BD (65..70) ---
    listing(65, U3,  "Coffret intégrale Harry Potter Gallimard",  "48.00",  10, 41, 3, "Nantes",     "44000", "Les 7 tomes en édition française grand format."),
    listing(66, U5,  "Le Petit Prince édition reliée Gallimard",   "18.00",  10, 41, 2, "Paris",      "75005", "Illustrations originales en couleur."),
    listing(67, U7,  "Lot de 10 BD Astérix édition Hachette",     "45.00",  10, 42, 4, "Lille",      "59000", "Albums cartonnés en bon état général."),
    listing(68, U8,  "Encyclopédie illustrée de l'Espace Hachette","16.00", 10, 42, 3, "Toulouse",   "31000", "Grand format relié, idéal ado."),
    listing(69, U1,  "Intégrale Le Seigneur des Anneaux",         "32.00",  10, 46, 3, "Tours",      "37000", "Trilogie complète en un volume broché."),
    listing(70, U4,  "Lot de 15 mangas One Piece tomes 1 à 15",   "50.00",  10, 46, 4, "Lyon",       "69001", "Édition française, pages non jaunies."),

    // --- Cat 11 : Musique et instruments (71..76) ---
    listing(71, U4,  "Guitare électrique Fender Stratocaster",    "490.00", 11, 43, 3, "Lyon",       "69001", "Finition Sunburst, livrée avec housse rembourrée."),
    listing(72, U6,  "Ampli guitare Fender Mustang LT25",         "115.00", 11, 43, 3, "Bordeaux",   "33000", "25 watts avec effets intégrés."),
    listing(73, U5,  "Guitare électrique Gibson Les Paul Studio", "790.00", 11, 44, 3, "Paris",      "75011", "Fabriquée aux USA, étui rigide inclus."),
    listing(74, U2,  "Clavier synthétiseur Yamaha PSR-E373",      "135.00", 11, 45, 5, "Tours",      "37000", "61 touches dynamiques, quelques rayures sur le châssis."),
    listing(75, U10, "Guitare acoustique folk Yamaha F310",       "95.00",  11, 45, 4, "Strasbourg", "67000", "Cordes neuves, idéale pour débuter."),
    listing(76, U9,  "Batterie électronique Yamaha DTX402K",      "290.00", 11, 45, 3, "Marseille",  "13001", "Casque et tabouret offerts."),

    // --- Cat 12 : Autres (77..84) ---
    listing(77, U1,  "Aspirateur balai sans fil Dyson V8",        "155.00", 12, 14, 4, "Tours",      "37000", "Vendu avec brosse motorisée et support mural."),
    listing(78, U5,  "Aspirateur sans fil Dyson V15 Detect",      "380.00", 12, 14, 3, "Paris",      "75015", "Laser détecteur de poussière, batterie impeccable."),
    listing(79, U3,  "Robot cuiseur Companion XL Moulinex",       "260.00", 12, 17, 3, "Nantes",     "44000", "Tous les accessoires inox et panier vapeur."),
    listing(80, U7,  "Nettoyeur haute pression Kärcher K4",       "120.00", 12, 20, 4, "Lille",      "59000", "Avec rotabuse et lance terrasse."),
    listing(81, U6,  "Barbecue charbon Weber Original Kettle 57", "135.00", 12, 21, 4, "Bordeaux",   "33000", "Grille acier inoxydable et housse de protection."),
    listing(82, U8,  "Perceuse visseuse sans fil Bosch 18V",      "75.00",  12, 15, 3, "Toulouse",   "31000", "Mallette avec 2 batteries lithium et chargeur."),
    listing(83, U9,  "Climatiseur mobile programmable Whirlpool", "195.00", 12, 16, 4, "Marseille",  "13008", "Gaine d'évacuation et télécommande fournies."),
    listing(84, U2,  "Valise cabine rigide 4 roues",              "40.00",  12, 46, 3, "Tours",      "37000", "Serrure à code TSA, format avion.")
  ]);
}

print("Initialisation MongoDB terminée.");
database.getCollectionNames().forEach(n =>
  print(`  ${n.padEnd(12)} ${database[n].countDocuments()} document(s)`)
);