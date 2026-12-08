# Stack : Gleam (cible Erlang) + Wisp + Mist + Lustre + pog + PostgreSQL 16

Lis d'abord `specs/` (contrat + étapes atteintes). L'appli sert sur :3000 (Mist), `DATABASE_URL` pointe sur Postgres.

## Conventions
- Serveur : `src/app.gleam` démarre le pool `pog`, applique les migrations, puis sert `wisp_mist.handler(...)`. Les handlers sont des fonctions `fn(Request, Context) -> Response` ; `/health` existe déjà.
- Migrations : fichiers `priv/migrations/NNN_nom.sql` appliqués dans l'ordre, une fois, au démarrage (`src/app/migrate.gleam`). Plusieurs instructions par fichier sont séparées par `;` (découpage naïf : pas de `;` dans un corps de fonction). Jamais destructives.
- JSON : `gleam_json` (`json.object`, `json.to_string`) ; lecture du corps : `wisp.read_body_bits` / `wisp.require_json` puis `decode`. Les erreurs respectent le contrat (400/401/403/404/409/422).
- Authentification Bearer : en-tête `authorization`, table de jetons en base.
- Pages /login et /register avec les `data-testid` du contrat : HTML rendu côté serveur (chaînes ou `lustre/element` + `element.to_string`). Lustre côté client est facultatif.
- Montants en centimes (entiers). `numeric` via pog sort en `Float`/chaîne selon le décodeur : préfère `bigint`/`int`.
- Numérotation sans trou : `pog.transaction` + `select ... for update` sur un compteur par organisation.
- Tâches asynchrones (étape 7) : processus Erlang (`gleam/otp`, `process.spawn`) + file en base ; reprise après redémarrage à ta charge.

## Commandes
- `./verify.sh` : `gleam format --check src` puis `gleam build` (tout avertissement venant de `src/` fait échouer le build) dans le build Docker. Code 0 = propre. Formate toujours ton code comme `gleam format` (2 espaces, pipes sur lignes séparées). Un avertissement du projet (import ou variable inutilisés) fait échouer le build ; ceux des dépendances sont ignorés.
- `docker compose up -d --build` puis `curl localhost:3000/health`.
- Dépendances : ajouter dans `gleam.toml` (`[dependencies]`) ; `manifest.toml` est résolu au build.

## Pièges
- Pas de `gleam` en local : tout passe par le build Docker (lent la première fois, puis en cache).
- API de bibliothèques récentes (wisp 2, pog 4, mist 6, gleam_stdlib 1.x) : lis les sources dans `build/packages/<paquet>/src/` si une signature t'est inconnue (après un premier build, dans l'image).
