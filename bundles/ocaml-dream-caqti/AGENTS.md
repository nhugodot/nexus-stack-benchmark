# Stack : OCaml 5 + Dream + Caqti + PostgreSQL 16

Lis d'abord `specs/` (contrat + étapes atteintes). L'appli sert sur :3000 (Dream), `DATABASE_URL` pointe sur Postgres. Aucun runner de migrations n'est fourni : c'est à toi de l'écrire (étape 1).

## Conventions
- Point d'entrée `bin/main.ml` (`Dream.run`, `Dream.router`). `/health` existe déjà. Découpe en modules (`bin/*.ml`) dès que le fichier grossit.
- Base de données : Caqti (`caqti-lwt`, driver `caqti-driver-postgresql`) ; pool partagé via `Dream.sql_pool` ou un pool Caqti créé au démarrage. Requêtes typées avec `Caqti_request` / `Caqti_type` (API Caqti 2.x).
- Migrations : fichiers `priv/migrations/NNN_nom.sql` appliqués dans l'ordre, une fois, au démarrage, enregistrés dans une table `schema_migrations`. Jamais destructives. Copie `priv/` dans l'image si le Dockerfile ne le fait pas déjà (le `COPY . .` le fait).
- JSON : `yojson` (+ `ppx_yojson_conv` déjà installé ; ne pas combiner avec `ppx_deriving_yojson`, conflit). Les erreurs respectent le contrat (400/401/403/404/409/422).
- Authentification Bearer : en-tête `Authorization`, table de jetons en base. Hachage de mot de passe : ajoute une bibliothèque (ex. `opam install` via le Dockerfile) ou implémente un hachage salé avec `digestif`/`mirage-crypto`.
- Pages /login et /register avec les `data-testid` du contrat : HTML rendu côté serveur (Dream fournit `Dream.html`, `Dream_html` n'est pas installé).
- Montants en centimes (entiers). Numérotation sans trou : transaction + `SELECT ... FOR UPDATE` sur un compteur par organisation.
- Tâches asynchrones (étape 7) : `Lwt.async` + file en base ; reprise après redémarrage à ta charge.

## Commandes
- `./verify.sh` : `dune build` dans le build Docker (profil dev : avertissements = erreurs). Code 0 = propre.
- `docker compose up -d --build` puis `curl localhost:3000/health`.
- Dépendances : ajoute-les à `bin/dune` (`libraries`) **et** à la ligne `opam install --no-depexts` du `Dockerfile` (sinon le build échoue). Les paquets système (client Postgres, openssl…) sont déjà installés via `apk`.

## Pièges
- Pas d'OCaml en local : tout passe par le build Docker (long la première fois : compilation des dépendances opam, puis en cache).
- APIs Dream et Caqti : lis les sources/`.mli` dans `~/.opam/5.2/lib/<paquet>/` dans l'image si une signature t'est inconnue.
