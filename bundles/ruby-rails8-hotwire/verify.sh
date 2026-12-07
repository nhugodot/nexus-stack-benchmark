#!/usr/bin/env bash
trap 'echo "$(date +%s) $?" >> "${NEXUS_VERIFY_LOG:-/dev/null}"' EXIT
set -euo pipefail
cd "$(dirname "$0")"
# bundle install + RuboCop (omakase style, strict) + route syntax run in the Dockerfile build
docker compose build app
echo "verify: OK"
