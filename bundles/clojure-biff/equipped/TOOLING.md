# Outillage déclaré : clojure-biff, mode équipé

État : **FIGÉ** le 16 déc. 2026 (séance Opus, accord de Nicolas du 16 déc., 23 h 53 Tokyo). Versions épinglées ; empreintes dans `bundles/EQUIPPED.SHA256SUMS`, contrôlées par le workflow `benchmark` avant tout passage équipé. Toute modification exige un fait nouveau consigné au journal du dépôt Nexus et un nouveau gel.
Référence : grille de comparaison des piles du dépôt Nexus, §8 (13 nov. 2026) ; recette de la sonde « Clojure tout équipé » d'Antigravity (PR n° 112 du dépôt Nexus).

| Composante | Outil | Version | Source |
|---|---|---|---|
| Chaîne locale | Clojure CLI (installeur officiel), Java 21 du coureur | 1.12.8.1686 | https://github.com/clojure/brew-install |
| Boucle vive | nREPL 1.7 + cider-nrepl (déjà dans `deps.edn`), appli de dev lancée par `dev-start.sh` | starter | |
| MCP | clojure-mcp (bhauman), profil `:repl` recommandé pour les agents en ligne de commande, branché sur le nREPL :7888 | v0.7.0 | https://github.com/bhauman/clojure-mcp |
| Statique | clj-kondo (binaire), identique à `verify.sh` | 2026.12.07 | https://github.com/clj-kondo/clj-kondo |
| Tests natifs | `clojure.test` depuis le REPL | | |
| Base | SQLite de dev via le REPL (`execute`) | | |
| Consignes | `AGENTS.md` du banc + ajout `equipped/AGENTS.md` (sans indice métier) | | |
| Documentation hors web | `clojure.repl/doc` et `source` dans le REPL | | |

Le critère de réussite (`verify.sh`, suite boîte noire sur l'appli de production :3000) est **identique** au mode nu.
