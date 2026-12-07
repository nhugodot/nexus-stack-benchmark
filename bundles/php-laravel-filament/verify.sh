#!/usr/bin/env bash
trap 'echo "$(date +%s) $?" >> "${NEXUS_VERIFY_LOG:-/dev/null}"' EXIT
set -euo pipefail
cd "$(dirname "$0")"
# composer install, autoload, package discovery, Pint (code style, strict) and php -l run in the Dockerfile build
docker compose build app
echo "verify: OK"
