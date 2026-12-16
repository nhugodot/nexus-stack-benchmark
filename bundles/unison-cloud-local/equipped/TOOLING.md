# Outillage déclaré : unison-cloud-local, mode équipé

État : **FIGÉ** le 16 déc. 2026 (séance Opus, accord de Nicolas du 16 déc., 23 h 53 Tokyo). Versions épinglées ; empreintes dans `bundles/EQUIPPED.SHA256SUMS`, contrôlées par le workflow `benchmark` avant tout passage équipé. Toute modification exige un fait nouveau consigné au journal du dépôt Nexus et un nouveau gel.

| Composante | Outil | Version | Source |
|---|---|---|---|
| Chaîne locale | UCM (binaire officiel), codebases avec les bibliothèques de `libs.md` | 2.0.2, comme l'image | https://github.com/unisonweb/unison/releases |
| Boucle rapide | `./check.sh` (typage + compilation locale, sans Docker) | | |
| MCP | `ucm mcp` : 5 outils relevés le 16 déc. sur UCM 2.0.2 (`learn`, `transcript`, `transcript-all`, `transcript-io`, `transcript-read-only`), différents de la liste de la page officielle | 2.0.2 | https://www.unison-lang.org/docs/usage-topics/mcp-setup |
| Documentation hors web | `learn`, et `docs`/`view` via `transcript-read-only` | | |
| Consignes | `AGENTS.md` du banc + ajout `equipped/AGENTS.md` (sans indice métier) | | |

**Persistance, non réglée ici** : le Cloud local garde ses tables en mémoire, donc les tests `MIGRATION:` échouent par construction. Tant que la piste Unison Cloud auto-hébergé (BYOC, stockage S3 et DynamoDB locaux) n'est pas montée, le verdict d'Unison se lit **hors tests `MIGRATION:`** et reste hors classement.
