# Stack : TypeScript + Next.js 15 (App Router) + Drizzle ORM + PostgreSQL 16

Lis d'abord `specs/` (contrat + étapes atteintes). L'appli sert sur :3000 (`next start`), `DATABASE_URL` pointe sur Postgres. Organisation façon SaaS (inspirée de Makerkit, version libre) : `src/app` (routes), `src/db` (schéma Drizzle + client), `migrations/` (SQL).

## Conventions
- API JSON : Route Handlers `src/app/api/**/route.ts` (`export async function GET/POST(req: Request, ctx)`), réponses `NextResponse.json`. `/health` existe déjà. Les handlers dynamiques doivent déclarer `export const dynamic = "force-dynamic"`.
- Schéma : décris les tables dans `src/db/schema.ts` (Drizzle) ET écris la migration SQL correspondante dans `migrations/NNN_nom.sql` (appliquée une fois au démarrage par `scripts/migrate.mjs`, jamais destructive). Pas de `drizzle-kit` dans le conteneur : les migrations sont du SQL écrit à la main.
- Validation : `zod`. Erreurs conformes au contrat (400/401/403/404/409/422 ; JSON non analysable = 400, mauvais types = 422).
- Authentification Bearer : table de jetons (hash), lecture de l'en-tête `authorization` dans un helper commun.
- Pages /login et /register avec les `data-testid` du contrat : composants serveur React (`src/app/login/page.tsx`, ...), HTML initial complet.
- Montants en centimes (entiers). `numeric` et `bigint` sortent de `pg` en chaînes : convertir, les nombres JSON restent des nombres.
- Numérotation sans trou : `db.transaction` + `select ... for update` sur un compteur par organisation.
- Tâches asynchrones (étape 7) : file en base + boucle de worker démarrée par `instrumentation.ts` (`register()`), reprise après redémarrage.

## Commandes
- `./verify.sh` : `npm install`, `tsc --noEmit`, ESLint strict (`next lint --max-warnings 0`), `next build` dans le build Docker. Code 0 = propre. Aucun avertissement toléré.
- `docker compose up -d --build` puis `curl localhost:3000/health`.
- Dépendances : modifier `package.json` (le build exécute `npm install`).

## Pièges
- Next.js met en cache les Route Handlers GET sans paramètres : ajoute `dynamic = "force-dynamic"`.
- `process.env.DATABASE_URL` est lu à l'exécution, pas au build.
