#!/usr/bin/env bash
# equipped mode, before each agent session (as the agent user, in the workspace): Postgres from compose,
# then the app in dev mode on :4000 with Tidewave and the Ash AI dev MCP. Returns once the MCP answers.
set -uo pipefail
export LANG=C.UTF-8 LC_ALL=C.UTF-8
docker compose up -d db >/dev/null 2>&1
for _ in $(seq 60); do docker compose exec -T db pg_isready -U app -q && break; sleep 2; done
export MIX_ENV=dev PORT=4000
mix deps.get >/tmp/nexus-dev-deps.log 2>&1 || { tail -40 /tmp/nexus-dev-deps.log; echo "dev-start: deps.get failed"; exit 0; }
mix ecto.create --quiet >/dev/null 2>&1 || true
mix ecto.migrate --quiet >/dev/null 2>&1 || true
nohup mix phx.server >/tmp/nexus-dev-server.log 2>&1 &
for _ in $(seq 150); do
  code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
    --data '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"bench","version":"1"}}}' http://localhost:4000/tidewave/mcp)
  [ "$code" = "200" ] && { echo "dev-start: Tidewave MCP up"; exit 0; }
  sleep 2
done
echo "dev-start: dev server not up after 300 s (the agent still has the bare toolchain)"; tail -40 /tmp/nexus-dev-server.log
exit 0
