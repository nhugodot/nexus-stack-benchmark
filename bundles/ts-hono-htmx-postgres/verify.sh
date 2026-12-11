#!/usr/bin/env bash
trap 'echo "$(date +%s) $?" >> "${NEXUS_VERIFY_LOG:-/dev/null}"' EXIT
set -euo pipefail
cd "$(dirname "$0")"
# npm install + tsc --noEmit + prettier --check + tsc build run in the Dockerfile build
docker compose build app
echo "verify: OK"
