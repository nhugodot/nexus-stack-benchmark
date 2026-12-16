#!/usr/bin/env bash
# equipped mode, run once on the runner as root before step 1: Clojure CLI, clj-kondo and clojure-mcp for the agent.
set -euo pipefail
if ! command -v clojure >/dev/null; then
  curl -fsSL https://github.com/clojure/brew-install/releases/latest/download/linux-install.sh -o /tmp/clj-install.sh
  bash /tmp/clj-install.sh >/dev/null
fi
if ! command -v clj-kondo >/dev/null; then
  curl -fsSL https://raw.githubusercontent.com/clj-kondo/clj-kondo/master/script/install-clj-kondo -o /tmp/install-clj-kondo
  bash /tmp/install-clj-kondo --version 2026.12.07 >/dev/null
fi
# Java 21 like the build image (clojure:temurin-21), if the runner has it
if [ -n "${JAVA_HOME_21_X64:-}" ]; then ln -sf "$JAVA_HOME_21_X64/bin/java" /usr/local/bin/java; fi
# clojure-mcp (bhauman) as a Clojure CLI tool, for root and the agent user (tools live in ~/.clojure)
for u in root ${AGENT_USER:-}; do
  sudo -n -u "$u" -H bash -c 'cd && clojure -Ttools install-latest :lib io.github.bhauman/clojure-mcp :as mcp >/dev/null'
done
java -version 2>&1 | head -1; clojure --version; clj-kondo --version
