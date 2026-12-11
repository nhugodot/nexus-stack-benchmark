#!/usr/bin/env bash
# Spike: can a local Unison HTTP service run in a plain container? Logs only.
mkdir -p /tmp/u && cd /tmp/u
cp "$GITHUB_WORKSPACE"/spike/unison/*.u "$GITHUB_WORKSPACE"/spike/unison/*.md .
gh release download -R unisonweb/unison -p 'ucm-linux-x64.tar.gz' -D . 2>&1 | tail -2
mkdir -p ucm && tar xzf ucm-linux-x64.tar.gz -C ucm
export PATH="$PWD/ucm:$PATH"
ucm --version 2>&1 | head -2
echo "== stage 1: install libs into a saved codebase"
( time timeout 600 ucm transcript -S /tmp/cb install.md ) 2>&1 | tail -6
cat install.output.md | cut -c1-200
ls /tmp/cb | head
echo "== stage 2: fork + load + compile (the per-verify step)"
( time ucm -c /tmp/cb transcript.fork build2.md ) 2>&1 | tail -6
cat build2.output.md | cut -c1-200; ls -la /tmp/u/app2.uc
ask() { printf '```ucm\nscratch/main> %s\n```\n' "$1" > q.md; echo "### $1"; ucm -c /tmp/cb transcript.fork q.md >/dev/null 2>&1; sed -n '2,200p' q.output.md | cut -c1-220; }
J=$(ls /tmp/cb 2>/dev/null | head -1)
for ns in lib.unison_http_15_1_0 lib.unison_http_15_1_0.HttpRequest lib.unison_http_15_1_0.HttpResponse lib.unison_http_15_1_0.Body lib.unison_http_15_1_0.URI lib.unison_http_15_1_0.Headers lib.unison_http_15_1_0.Method lib.unison_http_15_1_0.Status lib.unison_http_15_1_0.Routes lib.unison_cloud_27_3_1 lib.unison_cloud_27_3_1.Cloud lib.unison_cloud_27_3_1.Database lib.unison_cloud_27_3_1.OrderedTable lib.unison_cloud_27_3_1.Environment lib.unison_cloud_27_3_1.Storage lib.unison_cloud_27_3_1.Transaction; do ask "ls $ns"; done
for lib in $(grep -o 'lib\.unison_\(json\|routes\)[a-z0-9_]*' install.output.md | sort -u); do ask "ls $lib"; done
