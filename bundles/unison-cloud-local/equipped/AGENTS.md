## Outillage de développement (mode équipé)

Ce qui précède disait « aucun `ucm` n'est installé dans ton espace de travail » : en mode équipé, c'est faux.
- **UCM 2.0.2 local** (`ucm`), avec les bibliothèques du projet installées. `./check.sh` fait le même typage et la même compilation que `./verify.sh`, en quelques secondes et sans Docker : utilise-le à chaque modification, garde `./verify.sh` pour la vérification finale.
- **Serveur MCP `unison`** (`ucm mcp`, déjà branché, codebase `/opt/unison-cb` avec les mêmes bibliothèques) : `learn` (guide d'Unison et de UCM), `transcript-read-only` (exécuter des commandes UCM sans rien modifier : `view`, `docs`, `find`, recherche par type `find : Text -> Nat`…), `transcript`, `transcript-io`, `transcript-all`. Préfère-les à l'aide-mémoire ci-dessus pour vérifier une signature.
- Le cycle reste : éditer `src/*.u`, `./check.sh`, puis `./verify.sh`, `docker compose up -d --build` et `curl localhost:3000/...`.
