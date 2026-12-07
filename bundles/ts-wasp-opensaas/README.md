# ts-wasp-opensaas (squelette, vague 2)

Pas encore exécutable. À faire : `starter/` = projet Wasp (>= 0.22, Node >= 22.22) généré avec `wasp new -t saas`, `Dockerfile` qui installe
`@wasp.sh/wasp-cli`, lance `wasp build` puis sert le serveur Node + le client statique sur :3000 (le client Wasp est une SPA : les pages
/login et /register du contrat exigent un HTML initial avec les `data-testid`, donc des routes serveur Express personnalisées),
`docker-compose.yml` (app + Postgres), `verify.sh`, `AGENTS.md`. Valider ensuite avec le workflow `smoke`.
