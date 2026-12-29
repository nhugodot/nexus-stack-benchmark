#!/usr/bin/env bash
# equipped mode, run once on the runner as root before step 1: local Erlang/Elixir toolchain for the agent.
# Elixir (pure BEAM files, same bytes as the build image) is copied from the official image elixir:1.18.6; Erlang is the
# builds.hex.pm build of the SAME release as the build image (OTP 28.5.0.11) for ubuntu-24.04: the Debian 13 image's own
# Erlang is linked against OpenSSL 3.4+ and its crypto module does not load on an Ubuntu 24.04 host (OpenSSL 3.0).
set -euo pipefail
IMAGE=elixir:1.18.6
OTP=OTP-28.5.0.11
OTP_SHA256=711a63b88b2d8732613e3cba3a679de798eec8c77f3fee09258bb5a7119f9d37
if ! command -v mix >/dev/null || ! erl -noshell -eval 'halt(case catch crypto:supports(ciphers) of L when is_list(L) -> 0; _ -> 1 end).' >/dev/null 2>&1; then
  tmp=$(mktemp -d)
  curl -fsSL --retry 4 "https://builds.hex.pm/builds/otp/amd64/ubuntu-24.04/$OTP.tar.gz" -o "$tmp/otp.tar.gz"
  echo "$OTP_SHA256  $tmp/otp.tar.gz" | sha256sum -c - >/dev/null
  mkdir -p "$tmp/otp" && tar -xzf "$tmp/otp.tar.gz" -C "$tmp/otp"
  d=$(find "$tmp/otp" -maxdepth 2 -name Install -printf '%h\n' | head -1)
  rm -rf /usr/local/lib/erlang /usr/local/lib/elixir; mkdir -p /usr/local/lib/erlang
  cp -a "$d"/. /usr/local/lib/erlang/
  (cd /usr/local/lib/erlang && ./Install -minimal /usr/local/lib/erlang >/dev/null)
  docker run --rm -v "$tmp:/out" "$IMAGE" sh -c 'cp -a /usr/local/lib/elixir /out/'
  mv "$tmp/elixir" /usr/local/lib/
  for b in erl erlc escript epmd; do ln -sf "/usr/local/lib/erlang/bin/$b" "/usr/local/bin/$b"; done
  for b in elixir elixirc iex mix; do ln -sf "/usr/local/lib/elixir/bin/$b" "/usr/local/bin/$b"; done
fi
# Hex and Rebar for the agent user (MIX_HOME is per user) and for root
for u in root ${AGENT_USER:-}; do
  sudo -n -u "$u" -H bash -c 'cd && mix local.hex --force --if-missing >/dev/null && mix local.rebar --force --if-missing >/dev/null'
done
apt-get install -y -qq inotify-tools >/dev/null 2>&1 || true   # file watcher for the dev server's code reloader (optional)
elixir --version
