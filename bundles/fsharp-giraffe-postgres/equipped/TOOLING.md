# Outillage déclaré : fsharp-giraffe-postgres, mode équipé

État : **PROPOSÉ, NON FIGÉ** (27-29 déc. 2026). Ce jeu de fichiers sera figé en séance Opus avec Nicolas (règle du gel du 3 déc.) ; ses empreintes iront alors dans `bundles/EQUIPPED.SHA256SUMS`. Modèle : les fiches Django et Clojure du 16 déc.

| Composante | Outil | Version | Source |
|---|---|---|---|
| Chaîne locale | SDK .NET 9, extrait de l'image de build (`docker cp`), dans `/opt/dotnet` | 9.0.321 | https://mcr.microsoft.com/dotnet/sdk |
| Boucle vive | `dotnet watch run` (rechargement, sans rechargement à chaud), `dotnet fsi` (REPL) ; appli de dev sur :4000, base `app_dev` | SDK 9.0.321 | |
| MCP | aucun (pas de serveur MCP F# mûr : l'équivalent de Tidewave ou de clojure-mcp n'existe pas) | | |
| Statique | compilation avec avertissements-erreurs (`dotnet build`), identique à `verify.sh` | | |
| Formateur | Fantomas, à titre indicatif (hors `verify.sh`) | 7.0.6 | https://www.nuget.org/packages/fantomas |
| Tests natifs | aucun fourni (pas de projet de test dans le starter) | | |
| Base | `psql` via `docker compose exec db` | | |
| Consignes | `AGENTS.md` du banc + ajout `equipped/AGENTS.md` (sans indice métier) | | |

Le critère de réussite (`verify.sh`, suite boîte noire sur l'appli de production :3000) est **identique** au mode nu. L'écart avec les autres piles équipées (pas de MCP) est réel et à lire dans les résultats.
