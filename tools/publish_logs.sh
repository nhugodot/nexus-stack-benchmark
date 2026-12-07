#!/usr/bin/env bash
# CI helper: publish a results directory to the `results-log` branch so it can be read with plain git (no browser).
# usage: tools/publish_logs.sh <source-dir> <destination-name>
set -uo pipefail
SRC="$1"; NAME="$2"
find "$SRC" -name '*.png' -delete 2>/dev/null
cd "$GITHUB_WORKSPACE"
git config user.name "github-actions"; git config user.email "actions@github.com"
rm -rf /tmp/rl; git worktree prune
if git fetch origin results-log 2>/dev/null; then git worktree add -f -B results-log /tmp/rl FETCH_HEAD >/dev/null
else git worktree add --orphan -b results-log /tmp/rl >/dev/null; fi
for i in 1 2 3 4 5 6; do
  rm -rf "/tmp/rl/$NAME"; mkdir -p "/tmp/rl/$NAME"; cp -r "$SRC"/. "/tmp/rl/$NAME"/ 2>/dev/null
  git -C /tmp/rl add -A && git -C /tmp/rl commit -qm "logs: $NAME" || true
  git -C /tmp/rl push origin HEAD:results-log && exit 0
  sleep $((RANDOM % 8 + 2)); git -C /tmp/rl pull -q --rebase origin results-log || true
done
exit 1
