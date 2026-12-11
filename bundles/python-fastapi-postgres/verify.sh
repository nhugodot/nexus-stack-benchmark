#!/usr/bin/env bash
trap 'echo "$(date +%s) $?" >> "${NEXUS_VERIFY_LOG:-/dev/null}"' EXIT
set -euo pipefail
cd "$(dirname "$0")"
# pip install + ruff (lint and format check) + import of app.main run in the Dockerfile build
docker compose build app
echo "verify: OK"
