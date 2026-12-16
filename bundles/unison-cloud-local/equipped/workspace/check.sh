#!/bin/sh
# equipped mode: the same typecheck and compile as ./verify.sh (build.sh in the Docker build), locally, in seconds.
set -eu
cd "$(dirname "$0")"
cat src/*.u > /tmp/nexus-check-all.u
printf '```ucm\nscratch/main> load /tmp/nexus-check-all.u\nscratch/main> add\nscratch/main> compile serveMain /tmp/nexus-check-app\n```\n' > /tmp/nexus-check.md
rm -f /tmp/nexus-check-app.uc /tmp/nexus-check.output.md
ucm -c /opt/unison-cb-check transcript.fork /tmp/nexus-check.md > /tmp/nexus-check.log 2>&1 || true
cat /tmp/nexus-check.output.md 2>/dev/null || cat /tmp/nexus-check.log
if [ ! -f /tmp/nexus-check-app.uc ] || grep -q "transcript failed" /tmp/nexus-check.output.md 2>/dev/null; then
  echo "CHECK FAILED"; exit 1
fi
echo "CHECK OK"
