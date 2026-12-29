#!/bin/sh
# SANDBOX-ONLY helper (not needed on GitHub Actions): the Claude sandbox re-signs outbound TLS with its own CA.
# This re-tags each given base image with that CA registered in the system trust store (survives ca-certificates upgrades),
# so `docker build` can download packages. usage: tools/sandbox-ca.sh golang:1.25-alpine php:8.4-cli-alpine ...
set -eu
CA=/root/.ccr/ca-bundle.crt
# Java ignores HTTPS_PROXY: pass the sandbox proxy port to it (build-time only: the port is that of this session)
proxy_port=$(echo "${HTTPS_PROXY:-}" | sed "s/.*://")
for img in "$@"; do
  d=$(mktemp -d); cp "$CA" "$d/sandbox-ca.crt"; cp /root/.ccr/agent-proxy-ca.crt "$d/proxy-ca.crt"
  cat > "$d/Dockerfile" <<DOCKER
FROM $img
USER root
ENV JAVA_TOOL_OPTIONS="-Dhttps.proxyHost=127.0.0.1 -Dhttps.proxyPort=$proxy_port"
ENV HEX_CACERTS_PATH=/etc/ssl/certs/ca-certificates.crt SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt REQUESTS_CA_BUNDLE=/etc/ssl/certs/ca-certificates.crt GLEAM_CACERTS_PATH=/etc/ssl/certs/ca-certificates.crt
COPY sandbox-ca.crt /usr/local/share/ca-certificates/sandbox-ca.crt
COPY proxy-ca.crt /tmp/proxy-ca.crt
RUN if [ -f /etc/apk/repositories ]; then sed -i 's#https://cdn.alpinelinux.org#https://dl-cdn.alpinelinux.org#' /etc/apk/repositories; fi
RUN mkdir -p /etc/ssl/certs; (update-ca-certificates >/dev/null 2>&1 || true); cat /usr/local/share/ca-certificates/sandbox-ca.crt >> /etc/ssl/certs/ca-certificates.crt
RUN mkdir -p /root/.m2 && printf '<settings><proxies><proxy><id>p</id><active>true</active><protocol>https</protocol><host>127.0.0.1</host><port>%s</port></proxy></proxies></settings>' "$proxy_port" > /root/.m2/settings.xml
RUN if command -v keytool >/dev/null 2>&1; then keytool -importcert -noprompt -trustcacerts -alias sandbox-proxy -file /tmp/proxy-ca.crt -cacerts -storepass changeit >/dev/null 2>&1 || true; fi
DOCKER
  docker build -q -t "$img" "$d" >/dev/null && echo "CA injected into $img"
  rm -rf "$d"
done
