#!/bin/sh
# Start the compiled Unison service (local Cloud, :8080 under /h/<hash>/), then expose it on :3000 through nginx.
(tail -f /dev/null | ucm run.compiled /app/app.uc) > /tmp/ucm.log 2>&1 &
UCM_PID=$!
i=0
while ! grep -q "Service exposed successfully" /tmp/ucm.log 2>/dev/null; do
  i=$((i + 1)); [ $i -gt 180 ] && { echo "ucm did not expose the service"; cat /tmp/ucm.log; exit 1; }
  kill -0 $UCM_PID 2>/dev/null || { echo "ucm exited"; cat /tmp/ucm.log; exit 1; }
  sleep 1
done
URL=$(grep -o 'http://localhost:8080/h/[a-z0-9]*/' /tmp/ucm.log | head -1)
sed "s#__URL__#$URL#" /app/nginx.conf.tmpl > /etc/nginx/nginx.conf
nginx
cat /tmp/ucm.log
wait $UCM_PID
exit 1
