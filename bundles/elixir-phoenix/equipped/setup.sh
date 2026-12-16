#!/usr/bin/env bash
# equipped mode, run once on the runner as root before step 1: local Erlang/Elixir toolchain for the agent,
# copied from the official Debian image of the same family as the build image (elixir:1.18), so that the agent's
# mix, iex and dev server match what the Docker build compiles.
set -euo pipefail
IMAGE=elixir:1.18.6
if ! command -v mix >/dev/null; then
  tmp=$(mktemp -d)
  docker run --rm -v "$tmp:/out" "$IMAGE" sh -c 'cp -a /usr/local/lib/erlang /usr/local/lib/elixir /out/'
  rm -rf /usr/local/lib/erlang /usr/local/lib/elixir
  mv "$tmp/erlang" "$tmp/elixir" /usr/local/lib/
  for b in erl erlc escript epmd; do ln -sf "/usr/local/lib/erlang/bin/$b" "/usr/local/bin/$b"; done
  for b in elixir elixirc iex mix; do ln -sf "/usr/local/lib/elixir/bin/$b" "/usr/local/bin/$b"; done
fi
# Hex and Rebar for the agent user (MIX_HOME is per user) and for root
for u in root ${AGENT_USER:-}; do
  sudo -n -u "$u" -H bash -c 'cd && mix local.hex --force --if-missing >/dev/null && mix local.rebar --force --if-missing >/dev/null'
done
apt-get install -y -qq inotify-tools >/dev/null 2>&1 || true   # file watcher for the dev server's code reloader (optional)
elixir --version
