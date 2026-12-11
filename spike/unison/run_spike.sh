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
ask() { printf '```ucm\n' > q.md; echo "$1" | sed 's/ ;; /\n/g; s/^/scratch\/main> /; s/\n/\nscratch\/main> /g' >> q.md; printf '```\n' >> q.md; echo "### $1"; ucm -c /tmp/cb transcript.fork q.md >/dev/null 2>&1; sed -n "2,400p" q.output.md | cut -c1-170; }
J=$(ls /tmp/cb 2>/dev/null | head -1)
for q in "ls lib.unison_http_15_1_0.HttpResponse.Status" "ls lib.unison_http_15_1_0.HttpResponse.status" "find.all HttpResponse.status.set" "ls lib.unison_json_1_4_2.Decoder" "ls lib.unison_json_1_4_2.core.Json.object" "find.all OrderedTable.write" "find.all OrderedTable.toStream" "find.all OrderedTable.tryRead" "find.all OrderedTable.delete" "find.all OrderedTable.Transaction" "ls lib.unison_cloud_27_3_1.durable.OrderedTable" "find.all HashAlgorithm.Sha2_256" "find.all Random.bytes" "find.all Random.natIn" "find.all Text.fromBytes" "find.all Instant.toText" "find.all toIso" "find.all Text.trim" "find.all Text.isEmpty" "find.all Text.length" "find.all Int.fromText" "find.all Float.fromText" "find.all Optional.getOrElse" "find.all List.map" "find.all Stream.toList" "find.all base16"; do ask "$q"; done
