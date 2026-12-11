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
for q in "find.verbose URI.path" "find.verbose URI.toText" "find.verbose Path.segments" "find.verbose Method.GET" "find.verbose HttpRequest.method" "ls lib.unison_cloud_27_3_1.Storage.Table" "ls lib.unison_cloud_27_3_1.Storage.Transaction" "find.verbose Table.named" "find.verbose Transaction.write" "find.verbose Transaction.tryRead" "find.verbose Transaction.delete" "find.verbose Table.toList" "find.verbose Text.toUtf8" "find.verbose Text.fromUtf8" "find.verbose HttpResponse.Status.ok" "find.verbose Status.created" "find.verbose Json.parse" "ls lib.unison_json_1_4_2.core" "find.verbose crypto.hmac" "find.verbose Bytes.toBase16" "find.verbose Random.uuid" "find.verbose Text.split" "find.verbose Text.toNat" "find.verbose Environment.Config.get"; do ask "$q"; done
