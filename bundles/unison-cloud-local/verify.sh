#!/usr/bin/env bash
trap 'echo "$(date +%s) $?" >> "${NEXUS_VERIFY_LOG:-/dev/null}"' EXIT
set -euo pipefail
cd "$(dirname "$0")"
# ucm typecheck + compile of src/*.u run in the Dockerfile build (build.sh)
docker compose build app
echo "verify: OK"
