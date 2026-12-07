# Stack : Elixir 1.18 + Phoenix 1.8 + Ash 3 (ash_postgres) + PostgreSQL 16

Lis d'abord `specs/` (contrat + étapes atteintes). L'appli sert sur :3000 (Bandit), `DATABASE_URL` pointe sur Postgres, `MIX_ENV=prod`.

## Conventions
- Ash : ressources (`use Ash.Resource, data_layer: AshPostgres.DataLayer`) regroupées en domaines (`use Ash.Domain`). `App.Repo` doit passer à `use AshPostgres.Repo` (méthode `installed_extensions/0`, `min_pg_version/0`) et le domaine/ressources se déclarent dans `config :app, ash_domains: [...]`. Les dépendances `ash`, `ash_postgres`, `ash_phoenix` sont déjà dans `mix.exs`.
- Migrations : les migrations Ecto se placent dans `priv/repo/migrations` et s'appliquent au démarrage (`mix ecto.migrate`). Sans CLI Ash locale, écris-les à la main (jamais destructives). Elles doivent correspondre aux attributs des ressources.
- API JSON : routes sous `scope "/api"` avec `pipeline :api` dans `lib/app_web/router.ex`, contrôleurs JSON ; `/health` existe déjà. Authentification Bearer par plug maison.
- Pages /login et /register avec les `data-testid` du contrat : contrôleur + HEEx (LiveView facultatif).
- Montants en centimes (entiers). `Decimal`/`numeric` sortent en chaînes ou structs : convertir, les nombres JSON restent des nombres.
- Numérotation sans trou : transaction + verrou (`FOR UPDATE`) sur un compteur par organisation.
- Tâches asynchrones (étape 7) : `Task.Supervisor`/GenServer ou file en base ; reprise après redémarrage à ta charge.
- Erreurs : respecte le contrat JSON (400/401/403/404/409/422), `FallbackController` ou `action_fallback`.

## Commandes
- `./verify.sh` : `deps.get`, `mix format --check-formatted`, `mix compile --warnings-as-errors`. Code 0 = propre. Écris du code déjà formaté (`mix format` : lignes de 98 colonnes, parenthèses).
- `docker compose up -d --build` puis `curl localhost:3000/health`.
- Dépendances : modifier `mix.exs` (le build exécute `mix deps.get`).

## Pièges
- Le build de production compile tout : tout avertissement fait échouer le build (`--warnings-as-errors`).
- `config/runtime.exs` lit `DATABASE_URL`, `SECRET_KEY_BASE`, `PORT` ; ne les code pas en dur.
