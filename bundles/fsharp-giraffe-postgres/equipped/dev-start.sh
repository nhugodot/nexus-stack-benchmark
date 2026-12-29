#!/usr/bin/env bash
# equipped mode, before each agent session (as the agent user, in the workspace): Postgres from compose (published on
# 55432), then the app in dev with `dotnet watch` on :4000 (base app_dev; the black-box tests use the prod app on :3000).
set -uo pipefail
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1 DOTNET_WATCH_SUPPRESS_EMOJIS=1
docker compose up -d db >/dev/null 2>&1
for _ in $(seq 60); do docker compose exec -T db pg_isready -U app -q && break; sleep 2; done
docker compose exec -T db psql -U app -d app -qc 'CREATE DATABASE app_dev' >/dev/null 2>&1 || true
export DATABASE_URL='Host=127.0.0.1;Port=55432;Username=app;Password=app;Database=app_dev' ASPNETCORE_URLS=http://127.0.0.1:4000
nohup dotnet watch run --project App.fsproj --no-hot-reload >/tmp/nexus-dev-server.log 2>&1 &
for _ in $(seq 120); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:4000/health)" = "200" ] && { echo "dev-start: dev server up on 4000"; exit 0; }
  sleep 2
done
echo "dev-start: dev server not up after 240 s"; tail -40 /tmp/nexus-dev-server.log
exit 0
