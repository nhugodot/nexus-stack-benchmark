# Outillage déclaré : python-django-postgres, mode équipé (témoin classique)

État : **PROPOSÉ, non figé** (16 déc. 2026, Claude). Se fige en séance Opus avec Nicolas, avant tout passage (règle du 3 déc.).

| Composante | Outil | Version | Source |
|---|---|---|---|
| Chaîne locale | uv + Python 3.13, environnement virtuel `~/.venv-nexus` | dernière d'uv | https://docs.astral.sh/uv/ |
| Boucle vive | Tidewave Python (`project_eval`, `get_logs`), `manage.py shell` | `tidewave[django]` dernière | https://pypi.org/project/tidewave/ |
| Documentation hors web | Tidewave `get_docs` | | |
| Générateurs | `manage.py makemigrations`, `startapp` | | |
| Statique | Ruff + `manage.py check` (inchangé dans `verify.sh`) | starter | |
| Tests natifs | `manage.py test` | | |
| Base | Tidewave `execute_sql_query`, `get_models` | | |
| Consignes | `AGENTS.md` du banc + ajout `equipped/AGENTS.md` (sans indice métier) | | |

Le critère de réussite (`verify.sh`, suite boîte noire sur l'appli de production :3000) est **identique** au mode nu. Seul changement de code du starter : `DEBUG` lu dans `DJANGO_DEBUG` (faux par défaut, donc production inchangée).
