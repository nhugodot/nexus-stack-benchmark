#!/usr/bin/env bash
# equipped mode, run once on the runner as root before step 1: UCM 2.0.2 (same as the build image) on the agent's
# PATH, and two codebases with the libraries of starter/libs.md installed: /opt/unison-cb for the MCP server
# (`ucm mcp`), /opt/unison-cb-check for ./check.sh (UCM locks a codebase while the MCP server holds it).
set -euo pipefail
if ! command -v ucm >/dev/null; then
  mkdir -p /opt/ucm
  curl -fsSL "https://github.com/unisonweb/unison/releases/download/release%2F2.0.2/ucm-linux-x64.tar.gz" | tar xz -C /opt/ucm
  ln -sf /opt/ucm/ucm /usr/local/bin/ucm
fi
apt-get install -y -qq libgmp10 libtinfo6 >/dev/null 2>&1 || true
tmp=$(mktemp -d); cp starter/libs.md "$tmp/"
for cb in /opt/unison-cb /opt/unison-cb-check; do
  [ -d "$cb" ] || (cd "$tmp" && ucm transcript -S "$cb" libs.md >/dev/null)
done
chmod -R a+rwX /opt/unison-cb /opt/unison-cb-check
ucm --version
