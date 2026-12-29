# Outillage déclaré : python-django-postgres, mode équipé (témoin classique)

État : **FIGÉ** le 16 déc. 2026 (séance Opus, accord de Nicolas du 16 déc., 23 h 53 Tokyo). **Modifié et regelé le 29 déc. 2026 (séance Opus, délégation de Nicolas du 29 déc.)** : uv épinglé pris sur GitHub, prioritaire dans le PATH ; versions inchangées. Versions épinglées ; empreintes dans `bundles/EQUIPPED.SHA256SUMS`, contrôlées par le workflow `benchmark` avant tout passage équipé. Toute modification exige un fait nouveau consigné au journal du dépôt Nexus et un nouveau gel.

| Composante | Outil | Version | Source |
|---|---|---|---|
| Chaîne locale | uv + Python 3.13, environnement virtuel `~/.venv-nexus` | uv 0.13.16, Python 3.13.18 | https://docs.astral.sh/uv/ |
| Boucle vive | Tidewave Python (`project_eval`, `get_logs`), `manage.py shell` | `tidewave[django]` 0.2.1 | https://pypi.org/project/tidewave/ |
| Documentation hors web | Tidewave `get_docs` | | |
| Générateurs | `manage.py makemigrations`, `startapp` | | |
| Statique | Ruff + `manage.py check` (inchangé dans `verify.sh`) | starter | |
| Tests natifs | `manage.py test` | | |
| Base | Tidewave `execute_sql_query`, `get_models` | | |
| Consignes | `AGENTS.md` du banc + ajout `equipped/AGENTS.md` (sans indice métier) | | |

Le critère de réussite (`verify.sh`, suite boîte noire sur l'appli de production :3000) est **identique** au mode nu. Seul changement de code du starter : `DEBUG` lu dans `DJANGO_DEBUG` (faux par défaut, donc production inchangée).
