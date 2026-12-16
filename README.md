# Nexus — Survie d'un SaaS / ERP après 8 évolutions

Benchmark empirique : quel couple **Bundle = langage + framework + boilerplate + outillage IA** reste le mieux maîtrisé
par un agent de code après **8 évolutions successives** d'un mini-ERP B2B (devis, factures, stock, RBAC, audit, webhooks, avoirs) ?
Thèse testée : les stacks concises, déclaratives ou strictement typées, avec une boucle de feedback rapide (compilateur, linter, REPL),
résistent mieux à l'entropie que les stacks verbeuses.

Ce dépôt est **indépendant** des prototypes Nexus-0 / Nexus (il ne contient aucun code ni aucune spec propriétaire).

## Comment ça marche

Pour chaque bundle, l'orchestrateur (`orchestrator/run_benchmark.py`) rejoue 8 étapes identiques pour toutes les stacks :

1. il copie `specs/CONTRACT.md` et le prompt de l'étape `i` dans le workspace (un dépôt git par bundle) ;
2. l'agent (un seul harnais, un seul modèle figé) implémente l'étape, avec 15 min maximum, en bouclant sur `./verify.sh`
   (build + vérifications statiques de la pile, voir son `Dockerfile`) ;
3. l'orchestrateur relance `./verify.sh`, reconstruit l'appli (`docker compose up -d --build`, la base persiste d'une étape à l'autre)
   et attend `GET /health` ;
4. il exécute **toute la suite boîte noire des étapes 1 à i** (`tests/`, Playwright runner, assertions HTTP) ;
5. il écrit `results/<bundle>/metrics.json` et commite le workspace (`step-0i`) pour garder l'historique inspectable.

Mesures par étape : `step_passed`, `step_pass_ratio`, `regressions_count` (tests d'étapes précédentes qui passaient et cassent),
tests `MIGRATION` en échec, `verify_iterations`, `llm_requests`, `tokens_input / tokens_cache_hit / tokens_output`, `estimated_cost_usd`,
`duration_seconds`, `loc_total`, `files_changed`, `lines_added/deleted`.

### Garanties d'équité et d'étanchéité

- **Contrat boîte noire** : l'agent ne reçoit que `CONTRACT.md` et les étapes déjà atteintes (jamais les suivantes ni les tests).
  Les tests vivent hors du workspace.
- **Données « legacy »** : chaque étape 3 à 7 crée un jeu de données *uniquement quand l'appli est à la version de cette étape*
  (`LEGACY_WRITE_STEP`) ; toutes les étapes suivantes vérifient qu'il a survécu (tests `MIGRATION`) : factures regroupées, mouvements de stock,
  rôles et historique d'audit, webhook et relances. Si le jeu de données d'une étape n'a pas pu être créé, ses tests `MIGRATION` échouent.
- **Isolation de l'agent** : en CI, l'agent tourne sous un utilisateur Unix dédié (`nexusagent`, environnement vide : ni clé, ni jeton GitHub) et le
  dépôt (tests, référence, autres bundles) est en `chmod 700`, donc illisible pour lui ; il ne voit que son workspace. Hors CI, utilisez `--agent-user`.
- **Proxy de mesure** (`orchestrator/usage_proxy.py`) : l'agent n'a jamais la vraie clé API (il reçoit une clé factice, le proxy local
  ajoute la vraie) et les tokens sont comptés de la même façon quel que soit le harnais ou le modèle.
- **Validation des tests eux-mêmes** : `reference/server.js` est une implémentation de référence en mémoire des 8 étapes. La suite passe
  à 100 % dessus, et elle détecte les bugs injectés (arrondi, isolation, rôles, audit, webhook synchrone…). Une relecture indépendante
  (Opus) a corrigé des ambiguïtés de spec et des tests trop stricts avant toute exécution réelle.

## Lancer sur GitHub (3 gestes)

1. Poussez le dépôt sur GitHub (repo **public** : minutes Actions gratuites sur runners Linux).
2. *Settings → Secrets and variables → Actions → New repository secret* : `META_API_KEY` (clé Meta Model API, avec moyen de paiement
   enregistré, même en palier contributor). Optionnel : `OPENROUTER_API_KEY` pour la contre-vérification d'autres modèles.
   **Utilisez une clé dédiée avec plafond de dépense.**
3. *Actions → Benchmark Stacks & Agents IA → Run workflow* (ou, sans navigateur, commitez `triggers/benchmark.json`, voir `triggers/benchmark.json.example`) : `wave1`, harnais `opencode`, fournisseur `meta`, modèle
   `muse-spark-1.3-contributor`. Récupérez l'artefact `benchmark-results` (`summary.md`, `summary.csv`, logs) ; les projets générés sont
   dans les artefacts `workspace-<bundle>`.

Contre-vérification des finalistes : relancez avec `wave=custom`, `custom_bundles=...`, `provider=openrouter` et un autre `model`
(même harnais, même suite de tests, rien d'autre ne change).

> Palier contributor : Meta s'entraîne sur les entrées/sorties. Rien de sensible ne doit entrer dans ce dépôt.

## Bundles de la vague 1 (7, validés par le workflow `smoke`)

`go-templ-htmx-sqlc`, `php-laravel-filament` (Laravel 13 + Filament 5), `ruby-rails8-hotwire`, `elixir-phoenix-ash` (Phoenix 1.8 + Ash 3),
`gleam-wisp-lustre`, `clojure-biff` (starter officiel Biff 2, SQLite : pas de service Postgres), `ts-nextjs-makerkit-drizzle` (Next.js 15 +
Drizzle ; Makerkit est payant : même organisation SaaS, version libre). `ts-wasp-opensaas` est un squelette de vague 2 (voir son README).
Workflows : `smoke` (gratuit, sans clé : build + démarrage + `/health` de chaque bundle, à chaque push), `probe` (1 bundle, étape 1, agent réel),
`benchmark` (campagne). Les journaux des runs sont publiés sur la branche `results-log` (lisibles avec git, sans navigateur).

## Mode « équipé » et mesures de Claude Code (ajout du 16 déc. 2026)

- `--tooling bare` (défaut, toutes les mesures antérieures) : starter + `AGENTS.md` + `verify.sh`, sans chaîne d'outils locale, REPL ni MCP.
  Ces résultats sont un **plancher** : leurs écarts de temps entre piles ne mesurent pas la pile (voir l'audit du dépôt Nexus,
  `reports/2026-12-16-audit-banc-piles-ia-outillage.md`).
- `--tooling equipped` : applique `bundles/<id>/equipped/` (déclaration figée `TOOLING.md`, superposition `workspace/` copiée sur le starter,
  ajout à `AGENTS.md`, `setup.sh` qui installe la chaîne d'outils locale pour l'agent, `mcp.json` passé à Claude Code par `--mcp-config
  --strict-mcp-config`). Refusé pour un bundle sans `TOOLING.md`, ou si un fichier d'une superposition diffère de `bundles/EQUIPPED.SHA256SUMS` ou n'y figure pas (gel du 16 déc. 2026 des six bundles équipés, versions épinglées). Les journaux sont publiés sous `bench-<n>-<bundle>-equipped`.
- Harnais `claudecode` : sortie `stream-json` (chaque appel d'outil est gardé). Par étape, `cc_cost_equiv_usd` (valeur API équivalente
  rapportée par Claude Code ; un passage au forfait ne coûte rien en argent), `model_seconds` (temps passé dans les appels au modèle : le
  reste de `agent_seconds` est build, démarrage, attente), `num_turns`, `tool_calls` par nom et `mcp_tool_calls`.

## Harnais

- `opencode` (défaut) : harnais open source, branché sur l'API Meta compatible OpenAI via le proxy local. Même harnais pour tous les modèles,
  donc la contre-vérification Claude / DeepSeek ne change que le modèle. Outil `webfetch` désactivé.
- `muse` : CLI Meta (`muse exec --yolo`). Le CLI exige la vraie clé dans son environnement : pas de proxy, tokens non mesurés.
- `custom` : variable `AGENT_CMD` (reçoit `PROMPT`, `MODEL_NAME`, `OPENAI_BASE_URL`, `OPENAI_API_KEY`).

## Structure

```text
specs/CONTRACT.md            règles générales (port 3000, /health, erreurs, persistance, tenancy, data-testid)
specs/steps/step_0N_*.md     les 8 prompts d'évolution (API et règles métier de l'étape)
tests/                       suite boîte noire partagée (non visible par l'agent)
reference/server.js          implémentation de référence en mémoire (valide les tests, jamais donnée à l'agent)
orchestrator/                run_benchmark.py, aggregate_results.py, usage_proxy.py
bundles/<id>/                bundle.json, Dockerfile, docker-compose.yml, verify.sh, AGENTS.md, starter/
.github/workflows/           benchmark.yml (matrix, max-parallel 8)
```

### Contrat d'un bundle

- `bundle.json` : `{"id","name","family","wave"}` (`wave` 1 ou 2 ; `0` = auto-test), optionnel `step_timeout_min` (budget agent par étape, utile
  pour les compilateurs lents ; le build Docker de l'agent compte dans ce budget).
- `docker-compose.yml` : services `app` (publie `3000:3000`, `DATABASE_URL`, `extra_hosts: host.docker.internal:host-gateway`) et `db`
  (volume persistant).
- `verify.sh` : build + typecheck + lint strict, code retour `0` si tout est propre, et en première ligne
  `trap 'echo "$(date +%s) $?" >> "${NEXUS_VERIFY_LOG:-/dev/null}"' EXIT` (compte les itérations de l'agent).
- `AGENTS.md` : conventions idiomatiques de la stack, commandes, pièges connus. Il doit rappeler que les nombres JSON restent des nombres
  (les colonnes `DECIMAL`/`numeric` sortent en chaînes dans Rails, Elixir/Decimal, PHP PDO, node-pg : convertir). Le workspace de l'agent =
  `starter/` + ces 4 fichiers.
- Webhook (étape 7) : un worker en arrière-plan est nécessaire avec seulement `app` + `db` (thread, tâche asynchrone, file en base, etc.).
  Si `host.docker.internal` ne fonctionne pas (Docker rootless, podman), fixez `WEBHOOK_URL_FOR_APP`.

## Valider la suite et la plomberie (sans Docker ni agent)

```bash
cd tests && npm ci && cd ..
PORT=3000 node reference/server.js &                      # serveur de référence
(cd tests && WEBHOOK_URL_FOR_APP=http://127.0.0.1:4010/hook npx playwright test)   # 78 tests verts
WEBHOOK_URL_FOR_APP=http://127.0.0.1:4010/hook python3 orchestrator/run_benchmark.py _selftest --no-agent \
  --app-cmd "PORT=3000 node reference/server.js" && python3 orchestrator/aggregate_results.py
```

## Limites connues (à lire avant d'interpréter les résultats)

- **Un seul run par bundle** : la variance d'un agent est grande. Les écarts faibles sont du bruit ; répétez les finalistes 2 à 3 fois.
- **La qualité du starter est une variable parasite** : un bundle peut perdre à cause de son boilerplate plutôt que de sa stack.
- L'agent s'exécute sur le runner (jetable) avec Docker ; il ne voit pas `tests/` (hors de son workspace) mais ce n'est pas un bac à sable
  hermétique contre un agent qui chercherait à tricher.
- Les tests couvrent l'API JSON ; l'UI n'est vérifiée que sur `/login` et `/register` (présence des `data-testid`).
- Les tests de migration supposent un redémarrage de l'appli entre les étapes avec la même base (volume Docker conservé).
- Ne lancez pas un run qui chevauche le 31 décembre à minuit UTC (numérotation `INV-<année>-…`).
- Le serveur de référence est mono-thread et en mémoire : il ne prouve pas que la numérotation sans trou sous concurrence est réalisable
  avec une vraie base ; cela se vérifiera sur les starters réels (étape C).
- Le test PDF vérifie un vrai fichier `%PDF-` mais pas son contenu texte (les flux compressés l'empêchent de façon fiable).
