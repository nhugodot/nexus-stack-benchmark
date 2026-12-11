# Stack : TypeScript (strict) + Hono + JSX serveur + htmx + postgres.js + PostgreSQL 16

Lis d'abord `specs/` (contrat + étapes atteintes). L'appli sert sur :3000 (Node 22, `@hono/node-server`), `DATABASE_URL` pointe sur Postgres (lu dans `src/db.ts`).

## Conventions
- Points d'entrée : `src/index.ts` (démarrage, migrations puis serveur), `src/app.tsx` (application Hono, `/health` déjà là), `src/db.ts` (client `postgres` et exécuteur de migrations). Range le reste en routeurs (`src/routes/`), composants JSX (`src/views/`) et accès base (`src/repo/`).
- Les pages HTML sont rendues côté serveur avec le JSX de Hono (`hono/jsx`, déjà configuré dans `tsconfig.json`), et `htmx` pour l'interactivité : balise `<script src="https://unpkg.com/htmx.org@2">` dans la mise en page (les tests ne lisent que le HTML et les `data-testid` du contrat).
- Migrations : fichiers SQL `migrations/NNNN_nom.sql` (à la racine du projet), numérotés à la main, appliqués une fois chacun au démarrage dans l'ordre (table `schema_migrations`), jamais destructifs.
- Pas de shell Node local : tout se construit et se vérifie dans le build Docker.
- API JSON sous `/api/...`. Authentification Bearer : middleware Hono à la main (table de jetons). Les erreurs respectent le contrat JSON : 400/401/403/404/409/422. Validation : à la main ou via une librairie (zod, `@hono/zod-validator`) ajoutée à `package.json`.
- Montants en centimes (entiers). Numérotation sans trou : transaction `sql.begin` + `SELECT ... FOR UPDATE` sur un compteur par organisation.
- Tâches asynchrones (étape 7) : boucle ou file en base dans le processus unique ; reprise après redémarrage à ta charge.

## Commandes
- `./verify.sh` : `npm install`, `tsc --noEmit` (strict), `prettier --check src` (lignes de 100 colonnes, guillemets doubles) et `tsc`. Code 0 = propre. Écris du code déjà formaté.
- `docker compose up -d --build` puis `curl localhost:3000/health`.
- Paquets : modifier `package.json` (pas de lockfile).

## Pièges
- Modules ES : les imports relatifs gardent l'extension `.js` (`import { app } from "./app.js"`), même pour un fichier `.tsx`.
- Pas de Redis : une seule base.
