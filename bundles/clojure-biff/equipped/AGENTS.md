## Outillage de développement (mode équipé)

Tu travailles comme un développeur Clojure outillé. En plus de ce qui précède :
- **Chaîne d'outils locale** : `clojure`/`clj` (CLI officielle) et `clj-kondo` (`clj-kondo --lint src`, le même contrôle que `./verify.sh`, en 0,1 s).
- **Appli de développement déjà lancée** (`clojure -M -m com.example`) : serveur HTTP sur http://localhost:4000, **nREPL sur le port 7888**, SQLite dans `.dev/main.db`. Elle ne remplace pas l'appli de production sur :3000 que jugent les tests : vérifie toujours avec `./verify.sh` puis `docker compose up -d --build` et `curl localhost:3000/...`.
- **Boucle REPL** : évalue tes changements dans l'appli qui tourne au lieu de reconstruire l'image Docker à chaque essai. `repl.clj` montre `(refresh)` (redémarre le système après un changement de schéma) et l'accès au contexte. Les fonctions de route sont prises en compte dès qu'un espace de noms est réévalué.
- **Serveur MCP `clojure-mcp`** (profil `:repl`, branché sur ce nREPL) : `clojure_eval` (évaluer dans l'appli qui tourne), réparation des parenthèses, découverte des ports nREPL. Si l'appli de développement est tombée, relance-la : `HOST=127.0.0.1 PORT=4000 NREPL_PORT=7888 SECURE=false SKIP_CAPTCHA=true COOKIE_SECRET=MDEyMzQ1Njc4OWFiY2RlZg== SQLITE_DB_PATH=$PWD/.dev/main.db nohup clojure -M -m com.example > /tmp/nexus-dev-server.log 2>&1 &`.
- **Tests natifs** : `clojure.test` (dossier `test/`), lançables depuis le REPL (`(clojure.test/run-tests 'mon.ns)`).
