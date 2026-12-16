#!/usr/bin/env bash
# equipped mode, after each agent session: the orchestrator also kills every process of the agent user.
pkill -f 'mix phx.server' 2>/dev/null || true
exit 0
