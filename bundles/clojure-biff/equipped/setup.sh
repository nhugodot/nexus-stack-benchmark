#!/usr/bin/env bash
# equipped mode, run once on the runner as root before step 1: Clojure CLI, clj-kondo and clojure-mcp for the agent.
set -euo pipefail
if ! command -v clojure >/dev/null; then
  curl -fsSL https://github.com/clojure/brew-install/releases/download/1.12.8.1686/linux-install.sh -o /tmp/clj-install.sh
  bash /tmp/clj-install.sh >/dev/null
fi
if ! command -v clj-kondo >/dev/null; then
  curl -fsSL https://raw.githubusercontent.com/clj-kondo/clj-kondo/master/script/install-clj-kondo -o /tmp/install-clj-kondo
  bash /tmp/install-clj-kondo --version 2026.12.07 >/dev/null
fi
# Java 21 like the build image (clojure:temurin-21), if the runner has it
if [ -n "${JAVA_HOME_21_X64:-}" ]; then ln -sf "$JAVA_HOME_21_X64/bin/java" /usr/local/bin/java; fi
# clojure-mcp (bhauman), pinned tag, as a Clojure CLI tool for root and the agent user (tools live in ~/.clojure)
for u in root ${AGENT_USER:-}; do
  h=$(getent passwd "$u" | cut -d: -f6)
  sudo -n -u "$u" env -i HOME="$h" PATH="/usr/local/bin:/usr/bin:/bin" LANG=C.UTF-8 \
    bash -c 'cd "$HOME" && for i in 1 2 3 4; do clojure -Ttools install io.github.bhauman/clojure-mcp "{:git/tag \"v0.7.0\"}" :as mcp && exit 0; sleep $((i*20)); done; exit 1' \
    || { echo "clojure-mcp install failed for $u (HOME=$h)"; ls -ld "$h" "$h/.clojure" 2>&1; exit 1; }
done
java -version 2>&1 | head -1; clojure --version; clj-kondo --version
