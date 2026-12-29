#!/usr/bin/env bash
# equipped mode, run once on the runner as root before step 1: a local .NET 9 SDK (the exact one of the build image, taken
# from that image so that no other download host is needed) and Fantomas (formatter), for the agent.
set -euo pipefail
SDK_IMAGE=mcr.microsoft.com/dotnet/sdk:9.0.321
if ! [ -x /opt/dotnet/dotnet ]; then
  id=$(docker create "$SDK_IMAGE")
  mkdir -p /opt/dotnet
  docker cp "$id":/usr/share/dotnet/. /opt/dotnet/
  docker rm "$id" >/dev/null
  chmod -R a+rX /opt/dotnet
fi
ln -sf /opt/dotnet/dotnet /usr/local/bin/dotnet
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1 DOTNET_CLI_HOME=/tmp/dotnet-setup
if ! [ -x /opt/dotnet-tools/fantomas ]; then
  for i in 1 2 3 4; do dotnet tool install fantomas --version 7.0.6 --tool-path /opt/dotnet-tools >/dev/null && break; sleep $((i*15)); done
fi
chmod -R a+rX /opt/dotnet-tools
rm -f /usr/local/bin/fantomas; printf '#!/bin/sh\nDOTNET_ROOT=/opt/dotnet exec /opt/dotnet-tools/fantomas "$@"\n' > /usr/local/bin/fantomas; chmod +x /usr/local/bin/fantomas
dotnet --version; fantomas --version
