#!/usr/bin/env bash
trap 'echo "$(date +%s) $?" >> "${NEXUS_VERIFY_LOG:-/dev/null}"' EXIT
set -euo pipefail
cd "$(dirname "$0")"
# dune build (warnings are errors in the dev profile) runs in the Dockerfile build
docker compose build app
echo "verify: OK"
