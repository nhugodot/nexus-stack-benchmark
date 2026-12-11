#!/usr/bin/env bash
# Spike: can a local Unison HTTP service run in a plain container? Logs only.
mkdir -p /tmp/u && cd /tmp/u
cp "$GITHUB_WORKSPACE"/spike/unison/*.u "$GITHUB_WORKSPACE"/spike/unison/*.md .
echo "== release assets"
gh release view -R unisonweb/unison --json tagName,assets --jq '.tagName, (.assets[]|.name)' 2>&1 | head -30
echo "== download"
gh release download -R unisonweb/unison -p 'ucm-linux-x64.tar.gz' -D . 2>&1 || curl -fsSL -o ucm-linux-x64.tar.gz https://github.com/unisonweb/unison/releases/latest/download/ucm-linux-x64.tar.gz
mkdir -p ucm && tar xzf ucm-linux-x64.tar.gz -C ucm && ls -la ucm | head
export PATH="$PWD/ucm:$PATH"
ucm --version 2>&1 | head -3
echo "== help"; ucm help 2>&1 | head -50
echo "== transcript explore (API listing)"
timeout 600 ucm transcript explore.md 2>&1 | tail -3
echo "== explore.output.md"; cat explore.output.md 2>/dev/null | head -700
echo "== transcript --help"; ucm transcript --help 2>&1 | head -30; ucm transcript.fork --help 2>&1 | head -15
echo "== transcript build"
timeout 600 ucm transcript build.md 2>&1 | tail -40; echo "exit=$?"
echo "== build.output.md"; cat build.output.md 2>/dev/null | head -150
ls -la /tmp/u
if [ -f /tmp/u/app.uc ]; then
  echo "== run compiled (stdin kept open for 70 s)"
  (sleep 70) | timeout 80 ucm run.compiled /tmp/u/app.uc > run.log 2>&1 &
  sleep 20
  echo "-- run.log"; cat run.log
  URL=$(grep -o 'http://[^ ]*' run.log | head -1)
  echo "url=$URL"
  curl -sS -m 5 -i "http://localhost:8080/" 2>&1 | head -10
  [ -n "$URL" ] && curl -sS -m 5 -i "$URL" 2>&1 | head -10 && curl -sS -m 5 -i "${URL%/}/health" 2>&1 | head -10
  ss -ltnp 2>/dev/null | head
  wait
fi
