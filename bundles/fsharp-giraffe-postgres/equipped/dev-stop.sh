#!/usr/bin/env bash
pkill -f 'dotnet watch' 2>/dev/null || true
pkill -f 'App.fsproj' 2>/dev/null || true
exit 0
