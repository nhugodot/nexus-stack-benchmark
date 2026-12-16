#!/usr/bin/env bash
# equipped mode, before each agent session (as the agent user, in the workspace): the app in dev on :4000 with its
# nREPL on :7888 (com.example/-main starts both), SQLite in .dev/ (the black-box tests use the prod app on :3000).
set -uo pipefail
mkdir -p .dev
export HOST=127.0.0.1 PORT=4000 NREPL_PORT=7888 SECURE=false SKIP_CAPTCHA=true COOKIE_SECRET=MDEyMzQ1Njc4OWFiY2RlZg== SQLITE_DB_PATH="$PWD/.dev/main.db"
nohup clojure -M -m com.example >/tmp/nexus-dev-server.log 2>&1 &
for _ in $(seq 150); do
  (exec 3<>/dev/tcp/127.0.0.1/7888) 2>/dev/null && { echo "dev-start: nREPL up on 7888"; exit 0; }
  sleep 2
done
echo "dev-start: nREPL not up after 300 s"; tail -40 /tmp/nexus-dev-server.log
exit 0
