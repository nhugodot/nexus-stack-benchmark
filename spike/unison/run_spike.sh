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
ask() { printf '```ucm\nscratch/main> %s\n```\n' "$1" > q.md; echo "### $1"; ucm -c /tmp/cb transcript.fork q.md >/dev/null 2>&1; sed -n "2,400p" q.output.md | cut -c1-170; }
J=$(ls /tmp/cb 2>/dev/null | head -1)
for q in "ls lib.unison_http_15_1_0" "ls lib.unison_http_15_1_0.HttpRequest" "ls lib.unison_http_15_1_0.HttpResponse" "ls lib.unison_http_15_1_0.URI" "ls lib.unison_http_15_1_0.Method" "ls lib.unison_http_15_1_0.Headers" "ls lib.unison_http_15_1_0.Body" "ls lib.unison_json_1_4_2" "ls lib.unison_json_1_4_2.core.Json" "ls lib.unison_routes_7_0_2" "find.all hmac" "find.all Random." "find.all Text.split" "find.all Text.toNat" "find.all Text.fromUtf8" "find.all Text.join" "ls lib.unison_cloud_27_3_1.Storage" "ls lib.unison_cloud_27_3_1.Storage.Table.Table" "find.all Environment.Config" "find.all Bytes.toBase16" "find.all uuid" "find.all Nat.toText" "find.all Text.toLowercase" "find.all unixSeconds" "find.all Instant.now"; do ask "$q"; done
