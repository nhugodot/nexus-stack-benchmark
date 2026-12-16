# Outillage déclaré : ruby-rails8-hotwire, mode équipé (témoin classique)

État : **FIGÉ** le 16 déc. 2026 (séance Opus, accord de Nicolas du 16 déc., 23 h 53 Tokyo). Versions épinglées ; empreintes dans `bundles/EQUIPPED.SHA256SUMS`, contrôlées par le workflow `benchmark` avant tout passage équipé. Toute modification exige un fait nouveau consigné au journal du dépôt Nexus et un nouveau gel.

| Composante | Outil | Version | Source |
|---|---|---|---|
| Chaîne locale | Ruby 3.4 copié de l'image `ruby:3.4` (Debian), Bundler, `bin/rails` | image `ruby:3.4.13` | `setup.sh` |
| Boucle vive | Tidewave Rails (`project_eval` ; 6 outils relevés le 16 déc., sans `get_logs`), `bin/rails console` | 0.9.1 | https://github.com/tidewave-ai/tidewave_rails |
| Documentation hors web | Tidewave `get_docs` | | |
| Générateurs | `bin/rails generate` | | |
| Statique | RuboCop omakase (inchangé dans `verify.sh`), Brakeman disponible | starter | |
| Tests natifs | `bin/rails test` | | |
| Base | Tidewave `execute_sql_query`, `bin/rails dbconsole` | | |
| Consignes | `AGENTS.md` du banc + ajout `equipped/AGENTS.md` (sans indice métier) | | |

Le critère de réussite (`verify.sh`, suite boîte noire sur l'appli de production :3000) est **identique** au mode nu.
