## Outillage de développement (mode équipé)

Tu travailles comme un développeur Django outillé. En plus de ce qui précède :
- **Chaîne d'outils locale** : un environnement virtuel Python 3.13 dans `~/.venv-nexus` (dépendances de `requirements-dev.txt`). Commandes : `DJANGO_DEBUG=1 ~/.venv-nexus/bin/python manage.py makemigrations|migrate|shell|test`, `~/.venv-nexus/bin/ruff check .` et `ruff format` (le même contrôle que `./verify.sh`). Une dépendance de production s'ajoute à `requirements.txt`, puis `uv pip install --python ~/.venv-nexus/bin/python -r requirements-dev.txt`.
- **Serveur de développement déjà lancé** sur http://localhost:4000 (`DJANGO_DEBUG=1`, rechargement automatique), base `app_dev` sur le Postgres de `docker compose` (port 55432). Il ne remplace pas l'appli de production sur :3000 que jugent les tests : vérifie toujours avec `./verify.sh` puis `docker compose up -d --build` et `curl localhost:3000/...`.
- **Serveur MCP `tidewave`** (déjà branché) : `project_eval` (évaluer du Python dans l'appli qui tourne), `get_docs`, `get_source_location`, `get_logs`, `execute_sql_query`, `get_models`. Si le serveur de développement est tombé : `DJANGO_DEBUG=1 nohup ~/.venv-nexus/bin/python manage.py runserver 127.0.0.1:4000 > /tmp/nexus-dev-server.log 2>&1 &`.
- En production `DJANGO_DEBUG` n'est jamais défini : Tidewave n'y est ni installé ni chargé.
