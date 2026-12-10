# Stack : Python 3.13 + Django 5.2 + PostgreSQL 16 (gunicorn)

Lis d'abord `specs/` (contrat + étapes atteintes). L'appli sert sur :3000 (gunicorn, 1 worker, 8 threads), `DATABASE_URL` pointe sur Postgres (lu par `dj-database-url` dans `app/settings.py`), `DEBUG=False`.

## Conventions
- Pas de shell Python local : écris migrations (`core/migrations/NNNN_nom.py`, numérotées à la main), modèles et vues à la main. Les migrations s'appliquent au démarrage (`manage.py migrate`), jamais destructives.
- API JSON : tu peux rester en Django pur (`JsonResponse`, `json.loads(request.body)`) ou ajouter Django REST framework / Django Ninja dans `requirements.txt` (le build exécute `pip install`). Routes sous `/api/...` dans `app/urls.py` (ou `core/urls.py` inclus), `/health` à la racine. `APPEND_SLASH = False` : les chemins du contrat n'ont pas de `/` final.
- Protection CSRF : ne s'applique pas aux routes `/api` (Bearer) : `@csrf_exempt` ou retire le middleware pour elles. Les pages `/login` et `/register` sont de simples vues HTML (templates dans `templates/`, déjà déclaré dans `TEMPLATES["DIRS"]`).
- Authentification Bearer : à la main (table de jetons, en-tête `Authorization`), ou via une librairie de ton choix.
- Montants en centimes (entiers). `DecimalField` sort en `Decimal` : convertir, les nombres JSON restent des nombres.
- Numérotation sans trou : `transaction.atomic()` + `select_for_update()` sur un compteur par organisation.
- Tâches asynchrones (étape 7) : thread ou file en base (processus unique) ; reprise après redémarrage à ta charge.
- Les erreurs respectent le contrat JSON : 400/401/403/404/409/422 (renvoie-les toi-même depuis les vues ou un middleware).

## Commandes
- `./verify.sh` : `pip install -r requirements.txt`, `ruff check .`, `ruff format --check .` (style ruff, lignes de 100 colonnes, guillemets doubles) et `python manage.py check`. Code 0 = propre. Écris du code déjà formaté (`ruff format`).
- `docker compose up -d --build` puis `curl localhost:3000/health`.
- Paquets : modifier `requirements.txt`.

## Pièges
- `ALLOWED_HOSTS = ["*"]`, pas de TLS derrière localhost.
- Pas de Redis ni Celery : une seule base.
- Le projet est `app/` (réglages), l'application métier est `core/` (modèles, vues, migrations).
