#!/usr/bin/env bash
# equipped mode, run once on the runner as root before step 1: uv, which provides Python 3.13 (same minor as the
# build image python:3.13-slim) and the agent's virtualenv.
set -euo pipefail
export PATH=/usr/local/bin:$PATH   # the pinned uv below must win over any other uv on the machine
if [ "$(uv --version 2>/dev/null | cut -d" " -f2)" != "0.13.16" ]; then
  # GitHub release of the pinned version (astral.sh's installer script is not needed)
  tmp=$(mktemp -d)
  curl -fsSL --retry 4 https://github.com/astral-sh/uv/releases/download/0.13.16/uv-x86_64-unknown-linux-gnu.tar.gz | tar -xz -C "$tmp"
  install -m 0755 "$tmp"/uv-x86_64-unknown-linux-gnu/uv "$tmp"/uv-x86_64-unknown-linux-gnu/uvx /usr/local/bin/
fi
export UV_PYTHON_INSTALL_DIR=/opt/uv-python
uv python install 3.13.18 >/dev/null
chmod -R a+rX /opt/uv-python
uv --version
