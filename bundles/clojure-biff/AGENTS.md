# Stack : Clojure 1.12 + Biff 2 (Reitit, Chassis/Hiccup, Datastar, biff.fx) + SQLite

Lis d'abord `specs/` (contrat + étapes atteintes). Le projet est le starter officiel Biff 2 : lis `src/com/example/` (modules `app/` pour les routes, `model/` pour les données, `schema.clj` pour le schéma SQLite). L'appli sert sur :3000, la base est un fichier SQLite persisté sur un volume (`/data/main.db`, pas de service Postgres).

## Conventions
- Routes : chaque module expose `:biff.ring/routes` (données Reitit) ; `/health` est dans `app/landing.clj`. Nouveaux modules à ajouter dans `src/com/example/modules.clj` (vecteur `modules`).
- Schéma : `schema.clj` décrit les colonnes ; `resources/schema.sql` est généré à partir de lui (sans outil CLI ici, tiens les deux à jour à la main si besoin). Migrations automatiques non destructives : ajoute des colonnes/tables, ne supprime jamais de données. `biff.sqlite` applique les instructions de `extra-init-sql` au démarrage.
- API JSON : `cheshire.core/generate-string`, en-tête `content-type: application/json`. Contrat d'erreurs (400/401/403/404/409/422) à gérer dans tes handlers/middleware.
- Authentification Bearer : à la main (table de jetons SQLite). Le login par code e-mail de Biff n'est pas utilisé par les tests.
- Pages /login et /register avec les `data-testid` du contrat : rendu Chassis/Hiccup côté serveur (`lib/ui.clj`).
- Montants en centimes (entiers). SQLite stocke les entiers sur 64 bits : pas de flottants pour l'argent.
- Numérotation sans trou : transaction SQLite (écriture sérialisée) + compteur par organisation.
- Tâches asynchrones (étape 7) : `biff.background`/`future`/file en base ; reprise après redémarrage à ta charge.

## Commandes
- `./verify.sh` : résolution des dépendances (`deps.edn`), analyse statique clj-kondo de `src/` (un avertissement fait échouer le build), puis chargement de tous les espaces de noms (`require 'com.example.modules`) dans le build Docker. Code 0 = propre.
- `docker compose up -d --build` puis `curl localhost:3000/health`.
- Dépendances : modifier `deps.edn`.

## Pièges
- Variables d'environnement fixées dans le Dockerfile : `HOST`, `PORT`, `SECURE=false`, `SKIP_CAPTCHA=true`, `COOKIE_SECRET`, `SQLITE_DB_PATH`.
- Premier démarrage : le JVM met quelques dizaines de secondes (attends `/health`).
