#!/bin/sh
# verify: concatenate src/*.u, load, add and compile `serveMain`; fail (printing the UCM output) if app.uc is not produced.
set -eu
cd /app
cat src/*.u > all.u
printf '```ucm\nscratch/main> load all.u\nscratch/main> add\nscratch/main> compile serveMain /app/app\n```\n' > build.md
rm -f app.uc build.output.md
ucm -c /opt/cb transcript.fork build.md > build.log 2>&1 || true
cat build.output.md 2>/dev/null || cat build.log
if [ ! -f /app/app.uc ] || grep -q "transcript failed" build.output.md; then
  echo "BUILD FAILED: the Unison code does not typecheck (see the UCM output above)"; exit 1
fi
echo "BUILD OK"
