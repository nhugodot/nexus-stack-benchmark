#!/usr/bin/env bash
pkill -f 'manage.py runserver' 2>/dev/null || true
exit 0
