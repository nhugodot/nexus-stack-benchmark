## Outillage de développement (mode équipé)

Tu travailles comme un développeur Rails outillé. Ce qui précède disait « pas de shell Ruby local » : en mode équipé, c'est faux, tu en as un.
- **Chaîne d'outils locale** : Ruby 3.4, `bundle`, `bin/rails` (générateurs : `bin/rails g migration|model|controller …`), `bin/rails console`, `bin/rails test`, `bundle exec rubocop` (le même contrôle que `./verify.sh`).
- **Serveur de développement déjà lancé** sur http://localhost:4000 (`RAILS_ENV=development`, rechargement de code), base `app_dev` (déjà configurée dans `config/database.yml` pour le développement) sur le Postgres de `docker compose` (port 55432). Il ne remplace pas l'appli de production sur :3000 que jugent les tests : vérifie toujours avec `./verify.sh` puis `docker compose up -d --build` et `curl localhost:3000/...`.
- **Serveur MCP `tidewave`** (déjà branché) : `project_eval` (évaluer du Ruby dans l'appli qui tourne), `get_docs` (documentation des versions installées), `get_source_location`, `execute_sql_query` (journaux : `log/development.log`). Si le serveur de développement est tombé : `rm -f tmp/pids/server.pid` puis relance `bin/rails server -b 127.0.0.1 -p 4000` en arrière-plan.
- La gem `tidewave` est dans le groupe `development` : elle n'est pas chargée en production.
