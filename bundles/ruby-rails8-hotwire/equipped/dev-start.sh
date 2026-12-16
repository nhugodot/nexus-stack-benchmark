#!/usr/bin/env bash
# equipped mode, before each agent session (as the agent user, in the workspace): Postgres from compose, then the
# app in development on :4000 with Tidewave. Database app_dev (the black-box tests use the prod app on :3000).
set -uo pipefail
export RAILS_ENV=development PORT=4000
docker compose up -d db >/dev/null 2>&1
for _ in $(seq 60); do docker compose exec -T db pg_isready -U app -q && break; sleep 2; done
bundle install --quiet >/tmp/nexus-dev-deps.log 2>&1 || { tail -40 /tmp/nexus-dev-deps.log; echo "dev-start: bundle install failed"; exit 0; }
bin/rails db:prepare >/dev/null 2>&1 || true
rm -f tmp/pids/server.pid
nohup bin/rails server -b 127.0.0.1 -p 4000 >/tmp/nexus-dev-server.log 2>&1 &
for _ in $(seq 120); do
  code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
    --data '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"bench","version":"1"}}}' http://localhost:4000/tidewave/mcp)
  [ "$code" = "200" ] && { echo "dev-start: Tidewave MCP up"; exit 0; }
  sleep 2
done
echo "dev-start: dev server not up after 240 s"; tail -40 /tmp/nexus-dev-server.log
exit 0
