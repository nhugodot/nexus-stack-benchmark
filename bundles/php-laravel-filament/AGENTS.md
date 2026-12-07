# Stack : PHP 8.4 + Laravel 13 + Filament 5 + PostgreSQL 16

Lis d'abord `specs/` (contrat + étapes atteintes). L'appli sert sur :3000 via `php artisan serve` (4 workers), Postgres via `DB_*`.

## Conventions
- API JSON : routes dans `routes/api.php` (à créer et à enregistrer dans `bootstrap/app.php` avec `api: __DIR__.'/../routes/api.php'`, préfixe `/api`). `/health` est dans `routes/web.php`.
- Authentification par jetons Bearer : à implémenter à la main (table de jetons) ou via Sanctum (`laravel/sanctum` dans `composer.json`).
- Schéma : migrations Eloquent (`database/migrations`), appliquées au démarrage (`php artisan migrate --force`), jamais destructives (pas de `migrate:fresh`).
- Interface : panneau Filament possible, mais seuls /login et /register avec les `data-testid` du contrat sont testés ; pages Blade simples acceptées.
- Montants en centimes (entiers). Les colonnes `decimal`/`numeric` sortent en chaînes via PDO : convertir, les nombres JSON restent des nombres.
- Numérotation sans trou : transaction + `lockForUpdate()` sur un compteur par organisation.
- Tâches asynchrones (étape 7) : jobs Laravel sur la file `database` + un worker lancé par le démarrage (adapte la commande CMD du Dockerfile), reprise après redémarrage.
- Les erreurs respectent le contrat JSON : 400/401/403/404/409/422 (personnalise le handler d'exceptions pour `/api/*`).

## Commandes
- `./verify.sh` : `composer install`, autoload, découverte des paquets, Pint en mode `--test` (style strict), `php -l`. Code 0 = propre.
- `docker compose up -d --build` puis `curl localhost:3000/health`.
- Dépendances : modifier `composer.json` (le build exécute `composer install`).

## Pièges
- `APP_KEY` et variables d'environnement sont fixés dans `docker-compose.yml`.
- `php artisan serve` : toutes les routes passent par `public/index.php`.
