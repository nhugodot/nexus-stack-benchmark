# Outillage déclaré : elixir-phoenix-ash, mode équipé

État : **FIGÉ** le 16 déc. 2026 (séance Opus, accord de Nicolas du 16 déc., 23 h 53 Tokyo). **Modifié et regelé le 29 déc. 2026 (séance Opus, délégation de Nicolas du 29 déc.)** : Erlang chargeable sur Ubuntu 24.04, `config/test.exs` pointant la base du compose, locale UTF-8 ; versions inchangées. Versions épinglées ; empreintes dans `bundles/EQUIPPED.SHA256SUMS`, contrôlées par le workflow `benchmark` avant tout passage équipé. Toute modification exige un fait nouveau consigné au journal du dépôt Nexus et un nouveau gel.
Référence : grille de comparaison des piles du dépôt Nexus, §8 (13 nov. 2026) ; audit `reports/2026-12-16-audit-banc-piles-ia-outillage.md`.

| Composante | Outil | Version | Source |
|---|---|---|---|
| Chaîne locale | Erlang/OTP 28.5.0.11 (build builds.hex.pm pour ubuntu-24.04, sha256 vérifié) + Elixir copié de l'image `elixir:1.18.6` | image `elixir:1.18.6` (OTP 28) | `setup.sh` |
| Boucle vive | Tidewave (Phoenix), `project_eval`, `get_logs` | 0.9.2 | https://tidewave.ai |
| Documentation hors web | Tidewave `get_docs`, `usage_rules` (`usage-rules.md` des paquets, `mix usage_rules.docs`) | 1.3.1 | https://ash.hexdocs.pm/working-with-llms.html |
| Générateurs | `mix ash.codegen`, `ash.gen.*`, Igniter ; MCP de dev d'Ash AI (`list_generators`) | `ash_ai` 1.5.6, `igniter` 0.9.0 | https://ash-ai.hexdocs.pm/readme.html |
| Statique | inchangé dans `verify.sh` (format, avertissements en erreur) ; Credo disponible (`mix credo --strict`), non bloquant | 1.7.19 | |
| Tests natifs | `mix test` (ExUnit) | | |
| Base | Tidewave `execute_sql_query`, `psql` via `docker compose exec db` | | |
| Consignes | `AGENTS.md` du banc + ajout `equipped/AGENTS.md` (sans indice métier) | | |

Le critère de réussite (`verify.sh`, suite boîte noire sur l'appli de production :3000) est **identique** au mode nu : l'outillage ajoute des moyens, pas d'exigence.
