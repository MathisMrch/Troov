"""
Diagnostic du login : vérifie ce que l'API voit réellement dans MongoDB.

Usage (PowerShell, depuis la racine du projet) :
    Get-Content backend/scripts/check_login.py | docker compose exec -T api python -

N'affiche jamais le hash, seulement son format.
"""
from app.config import settings
from app.db.mongo import client, db
from app.security import verify_password

EMAIL = "marie_75@example.com"
PASSWORD = "Password123!"

print("Base utilisée par l'API (MONGO_DB) :", settings.mongo_db)
print("Bases visibles sur le serveur      :", client.list_database_names())
print(f"Collections de {settings.mongo_db:<12}:", db.list_collection_names())
print("Nombre d'utilisateurs              :", db.users.count_documents({}))

user = db.users.find_one({"email": EMAIL})
if user is None:
    print(f"\nRésultat : utilisateur {EMAIL} INTROUVABLE dans {settings.mongo_db}.")
    print("-> l'init de la base n'a pas été exécutée sur cette base.")
else:
    stored = user.get("passwordHash")
    print(f"\nUtilisateur {EMAIL} trouvé. Champs :", sorted(user.keys()))
    print("passwordHash présent :", bool(stored), "| début :", (stored or "")[:7])
    ok = verify_password(PASSWORD, stored or "")
    print("Mot de passe", PASSWORD, "valide :", ok)
    if not ok:
        print("-> le compte existe mais son hash est absent ou invalide (relancer l'init).")
    else:
        print("-> la base est correcte : le problème est ailleurs (requête envoyée, etc.).")
