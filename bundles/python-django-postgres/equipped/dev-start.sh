#!/usr/bin/env bash
# equipped mode, before each agent session (as the agent user, in the workspace): Postgres from compose, a virtualenv
# in ~/.venv-nexus (outside the workspace and the image), then manage.py runserver on :4000 with DEBUG and Tidewave.
set -uo pipefail
export PATH=/usr/local/bin:$PATH
export UV_PYTHON_INSTALL_DIR=/opt/uv-python DJANGO_DEBUG=1
V="$HOME/.venv-nexus"
docker compose up -d db >/dev/null 2>&1
for _ in $(seq 60); do docker compose exec -T db pg_isready -U app -q && break; sleep 2; done
docker compose exec -T db psql -U app -d app -qc 'CREATE DATABASE app_dev' >/dev/null 2>&1 || true
[ -x "$V/bin/python" ] || uv venv -q --python 3.13.18 "$V"
uv pip install -q --python "$V/bin/python" -r requirements-dev.txt >/tmp/nexus-dev-deps.log 2>&1 || { tail -30 /tmp/nexus-dev-deps.log; echo "dev-start: pip install failed"; exit 0; }
"$V/bin/python" manage.py migrate --noinput >/dev/null 2>&1 || true
nohup "$V/bin/python" manage.py runserver 127.0.0.1:4000 >/tmp/nexus-dev-server.log 2>&1 &
for _ in $(seq 90); do
  code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
    --data '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"bench","version":"1"}}}' http://localhost:4000/tidewave/mcp)
  [ "$code" = "200" ] && { echo "dev-start: Tidewave MCP up"; exit 0; }
  sleep 2
done
echo "dev-start: dev server not up after 180 s"; tail -40 /tmp/nexus-dev-server.log
exit 0
