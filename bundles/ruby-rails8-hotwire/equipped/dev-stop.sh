#!/usr/bin/env bash
pkill -f 'rails server' 2>/dev/null || pkill -f puma 2>/dev/null || true
exit 0
