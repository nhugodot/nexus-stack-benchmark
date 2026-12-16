#!/usr/bin/env bash
# equipped mode, run once on the runner as root before step 1: uv, which provides Python 3.13 (same minor as the
# build image python:3.13-slim) and the agent's virtualenv.
set -euo pipefail
if ! command -v uv >/dev/null; then
  curl -LsSf https://astral.sh/uv/0.13.16/install.sh | env UV_INSTALL_DIR=/usr/local/bin sh >/dev/null
fi
export UV_PYTHON_INSTALL_DIR=/opt/uv-python
uv python install 3.13.18 >/dev/null
chmod -R a+rX /opt/uv-python
uv --version
