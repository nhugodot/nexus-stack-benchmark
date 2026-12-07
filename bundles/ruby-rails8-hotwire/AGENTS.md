# Stack : Ruby 3.4 + Rails 8.1 + Hotwire (Turbo/Stimulus) + PostgreSQL 16

Lis d'abord `specs/` (contrat + étapes atteintes). L'appli sert sur :3000 (Puma), `DATABASE_URL` pointe sur Postgres, `RAILS_ENV=production`.

## Conventions
- Générateurs Rails autorisés en pensée, mais tu n'as pas de shell Ruby local : écris migrations (`db/migrate/AAAAMMJJHHMMSS_nom.rb`), modèles et contrôleurs à la main. Les migrations s'appliquent au démarrage (`rails db:prepare`), jamais destructives.
- API JSON : contrôleurs sous `app/controllers/api/`, routes `namespace :api, defaults: { format: :json }` dans `config/routes.rb`, `/health` à la racine. Hérite d'`ActionController::API` ou désactive la protection CSRF (`protect_from_forgery with: :null_session`) pour `/api`.
- Authentification Bearer : à la main (table de jetons, `authenticate_with_http_token`).
- Pages /login et /register avec les `data-testid` du contrat : vues ERB simples (Turbo/Stimulus facultatifs).
- Montants en centimes (entiers). Les `decimal` ActiveRecord sortent en chaînes JSON (BigDecimal) : convertir, les nombres JSON restent des nombres.
- Numérotation sans trou : transaction + `with_lock` / `lock!` sur un compteur par organisation.
- Tâches asynchrones (étape 7) : ActiveJob adaptateur `:async` (en processus) ou thread/file en base ; reprise après redémarrage à ta charge.
- Les erreurs respectent le contrat JSON : 400/401/403/404/409/422 (`rescue_from` dans le contrôleur de base).

## Commandes
- `./verify.sh` : `bundle install`, RuboCop strict (`rubocop -f quiet`, config `.rubocop.yml` omakase), syntaxe des routes. Code 0 = propre. Écris du code déjà conforme (guillemets doubles, espaces dans les tableaux `[ 1, 2 ]` : style Rails omakase).
- `docker compose up -d --build` puis `curl localhost:3000/health`.
- Gems : modifier `Gemfile` (le build exécute `bundle install`, `Gemfile.lock` régénéré).

## Pièges
- `config.force_ssl` est désactivé (pas de TLS derrière localhost).
- Pas de Redis, pas de Solid Queue/Cache/Cable : une seule base.
