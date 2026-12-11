# Stack : Python 3.13 + FastAPI + SQLModel + PostgreSQL 16 (uvicorn)

Lis d'abord `specs/` (contrat + étapes atteintes). L'appli sert sur :3000 (uvicorn, 1 processus), `DATABASE_URL` pointe sur Postgres (lu dans `app/db.py`).

## Conventions
- Points d'entrée : `app/main.py` (application FastAPI, `/health` déjà là), `app/db.py` (moteur SQLModel/SQLAlchemy, session, exécuteur de migrations). Range le reste en routeurs (`app/routers/`), modèles (`app/models.py`) et schémas Pydantic à ta convenance.
- Migrations : fichiers SQL `app/migrations/NNNN_nom.sql`, numérotés à la main, appliqués une fois chacun au démarrage dans l'ordre (table `schema_migrations`), jamais destructifs. Pas d'Alembic fourni ; tu peux l'ajouter à `requirements.txt` si tu préfères.
- Pas de shell Python local : tout se construit et se vérifie dans le build Docker.
- Authentification Bearer : à la main (table de jetons, dépendance FastAPI qui lit `Authorization`), ou via une librairie de ton choix.
- Les erreurs respectent le contrat JSON : 400/401/403/404/409/422. FastAPI renvoie 422 pour une validation Pydantic échouée avec son propre format : adapte les gestionnaires d'exception (`@app.exception_handler`) pour coller au contrat.
- Montants en centimes (entiers). Numérotation sans trou : transaction + `SELECT ... FOR UPDATE` sur un compteur par organisation.
- Les pages `/login` et `/register` sont des réponses HTML (`HTMLResponse` ou Jinja2 ajouté à `requirements.txt`).
- Tâches asynchrones (étape 7) : thread ou `BackgroundTasks`/boucle asyncio dans le processus unique ; reprise après redémarrage à ta charge.

## Commandes
- `./verify.sh` : `pip install -r requirements.txt`, `ruff check .`, `ruff format --check .` (style ruff, lignes de 100 colonnes) et import de `app.main`. Code 0 = propre. Écris du code déjà formaté (`ruff format`).
- `docker compose up -d --build` puis `curl localhost:3000/health`.
- Paquets : modifier `requirements.txt`.

## Pièges
- Pas de Redis ni Celery : une seule base.
- `app/migrations/` est lu depuis le dossier du paquet : garde les `.sql` dedans.
