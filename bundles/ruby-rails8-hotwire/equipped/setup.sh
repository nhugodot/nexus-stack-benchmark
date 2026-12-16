#!/usr/bin/env bash
# equipped mode, run once on the runner as root before step 1: Ruby 3.4 for the agent, copied from the official
# Debian image of the same family as the build image (ruby:3.4), plus libpq for the pg gem. Gems go to the shared
# gem home (made writable so that the agent can `bundle install` new gems).
set -euo pipefail
IMAGE=ruby:3.4.13
if ! /usr/local/bin/ruby -v 2>/dev/null | grep -q "^ruby 3\.4\.13"; then
  tmp=$(mktemp -d)
  docker run --rm -v "$tmp:/out" "$IMAGE" sh -c 'cp -a /usr/local/bin /usr/local/lib /usr/local/include /out/ && cp -a /usr/local/bundle /out/bundle'
  cp -a "$tmp/lib/." /usr/local/lib/; cp -a "$tmp/include/." /usr/local/include/
  for f in "$tmp"/bin/*; do cp -a "$f" /usr/local/bin/; done
  mkdir -p /usr/local/bundle && cp -a "$tmp/bundle/." /usr/local/bundle/
  ldconfig
fi
apt-get install -y -qq libpq-dev libyaml-dev >/dev/null 2>&1 || true
chmod -R a+rwX /usr/local/bundle /usr/local/lib/ruby/gems
/usr/local/bin/ruby -v && /usr/local/bin/bundle -v
