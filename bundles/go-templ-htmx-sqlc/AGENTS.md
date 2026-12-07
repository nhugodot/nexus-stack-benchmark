# Stack : Go 1.25 + templ + HTMX + sqlc + pgx (net/http standard)

Lis d'abord `specs/` (contrat + étapes atteintes). L'appli écoute sur :3000 (`PORT`), `DATABASE_URL` pointe sur Postgres 16.

## Conventions
- Routeur : `net/http` (`http.ServeMux`, motifs `GET /api/clients/{id}`), pas de framework.
- SQL : fichiers dans `migrations/` (NNN_nom.sql, appliqués dans l'ordre au démarrage, jamais destructifs) et requêtes dans `queries/*.sql` ;
  `sqlc generate` produit `internal/db`. Ne jamais éditer le code généré à la main.
- Vues : composants `templ` (`*.templ`), `templ generate` produit `*_templ.go`. Pages /login et /register avec les `data-testid` du contrat.
- Montants en centimes (int64), arrondi half-up. Les `numeric` Postgres sortent en chaînes avec pgx : convertir, les nombres JSON restent des nombres.
- Concurrence : numérotation sans trou via transaction + verrou (`SELECT ... FOR UPDATE` sur un compteur par organisation).
- Tâches asynchrones (étape 7) : goroutine + file en base, redémarrage sûr.

## Commandes
- `./verify.sh` : génère (templ, sqlc), gofmt, go vet, compile, via `docker compose build app`. Code 0 = propre.
- `docker compose up -d --build` puis `curl localhost:3000/health`.
- Ajouter une dépendance : modifier `go.mod` (le build exécute `go mod tidy`).

## Pièges
- Le fichier `**/*_templ.go` et `internal/db/*.go` sont générés au build : ne pas les créer à la main.
- gofmt strict : tout fichier non formaté fait échouer le build.
