# Outillage déclaré : clojure-biff, mode équipé

État : **PROPOSÉ, non figé** (16 déc. 2026, Claude). Se fige en séance Opus avec Nicolas, avant tout passage (règle du 3 déc.).
Référence : grille de comparaison des piles du dépôt Nexus, §8 (13 nov. 2026) ; recette de la sonde « Clojure tout équipé » d'Antigravity (PR n° 112 du dépôt Nexus).

| Composante | Outil | Version | Source |
|---|---|---|---|
| Chaîne locale | Clojure CLI (installeur officiel), Java 21 du coureur | dernière CLI | https://github.com/clojure/brew-install |
| Boucle vive | nREPL 1.7 + cider-nrepl (déjà dans `deps.edn`), appli de dev lancée par `dev-start.sh` | starter | |
| MCP | clojure-mcp (bhauman), profil `:repl` recommandé pour les agents en ligne de commande, branché sur le nREPL :7888 | v0.7.0 | https://github.com/bhauman/clojure-mcp |
| Statique | clj-kondo (binaire), identique à `verify.sh` | 2026.12.07 | https://github.com/clj-kondo/clj-kondo |
| Tests natifs | `clojure.test` depuis le REPL | | |
| Base | SQLite de dev via le REPL (`execute`) | | |
| Consignes | `AGENTS.md` du banc + ajout `equipped/AGENTS.md` (sans indice métier) | | |
| Documentation hors web | `clojure.repl/doc` et `source` dans le REPL | | |

Le critère de réussite (`verify.sh`, suite boîte noire sur l'appli de production :3000) est **identique** au mode nu.
