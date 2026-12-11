#!/usr/bin/env bash
trap 'echo "$(date +%s) $?" >> "${NEXUS_VERIFY_LOG:-/dev/null}"' EXIT
set -euo pipefail
cd "$(dirname "$0")"
# mvn verify (compile + tests + package) runs in the Dockerfile build
docker compose build app
echo "verify: OK"
