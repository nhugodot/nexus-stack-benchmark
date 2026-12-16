# Outillage déclaré : elixir-phoenix-ash, mode équipé

État : **PROPOSÉ, non figé** (16 déc. 2026, Claude). Se fige en séance Opus avec Nicolas, avant tout passage (règle du 3 déc.).
Référence : grille de comparaison des piles du dépôt Nexus, §8 (13 nov. 2026) ; audit `reports/2026-12-16-audit-banc-piles-ia-outillage.md`.

| Composante | Outil | Version | Source |
|---|---|---|---|
| Chaîne locale | Erlang/OTP + Elixir copiés de l'image `elixir:1.18` (Debian) | celle de l'image | `setup.sh` |
| Boucle vive | Tidewave (Phoenix), `project_eval`, `get_logs` | `~> 0.9` (0.9.2 au 16 déc.) | https://tidewave.ai |
| Documentation hors web | Tidewave `get_docs`, `usage_rules` (`usage-rules.md` des paquets, `mix usage_rules.docs`) | `~> 1.3` | https://ash.hexdocs.pm/working-with-llms.html |
| Générateurs | `mix ash.codegen`, `ash.gen.*`, Igniter ; MCP de dev d'Ash AI (`list_generators`) | `ash_ai ~> 1.5`, `igniter ~> 0.6` | https://ash-ai.hexdocs.pm/readme.html |
| Statique | inchangé dans `verify.sh` (format, avertissements en erreur) ; Credo disponible (`mix credo --strict`), non bloquant | `~> 1.7` | |
| Tests natifs | `mix test` (ExUnit) | | |
| Base | Tidewave `execute_sql_query`, `psql` via `docker compose exec db` | | |
| Consignes | `AGENTS.md` du banc + ajout `equipped/AGENTS.md` (sans indice métier) | | |

Le critère de réussite (`verify.sh`, suite boîte noire sur l'appli de production :3000) est **identique** au mode nu : l'outillage ajoute des moyens, pas d'exigence.
