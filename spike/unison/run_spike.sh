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
for q in "ls lib" "ls lib.unison_url_1_0_0" "find.all URI.path" "find.all Path.segments" "find.all Query" "builtins.merge lib.builtins ;; find.all hmac" "ls lib.unison_base_16_0_0.Text" "find.all Text.split" "find.all Nat.fromText" "find.all Text.toLowercase" "find.all Random.uuid" "find.all uuid" "find.all Instant.now" "find.all Nat.toText" "find.all Text.join" "find.all Text.fromUtf8" "find.all Text.contains" "find.all List.sortBy" "find.all Map.get"; do ask "$q"; done
