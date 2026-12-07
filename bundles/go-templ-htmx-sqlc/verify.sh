#!/usr/bin/env bash
trap 'echo "$(date +%s) $?" >> "${NEXUS_VERIFY_LOG:-/dev/null}"' EXIT
set -euo pipefail
cd "$(dirname "$0")"
# templ generate + sqlc generate + gofmt + go vet + go build all run inside the Dockerfile build stage
docker compose build app
echo "verify: OK"
