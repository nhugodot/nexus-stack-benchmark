FROM ubuntu:24.04
RUN apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends ca-certificates curl nginx libgmp10 libtinfo6 zlib1g \
 && rm -rf /var/lib/apt/lists/*
# UCM 2.0.2 (pinned). Layer 1: the codebase with the libraries installed (cached, rebuilt only if libs.md changes).
RUN mkdir -p /opt/ucm && curl -fsSL "https://github.com/unisonweb/unison/releases/download/release%2F2.0.2/ucm-linux-x64.tar.gz" | tar xz -C /opt/ucm
ENV PATH=/opt/ucm:$PATH
WORKDIR /app
COPY libs.md ./
RUN ucm transcript -S /opt/cb libs.md > /tmp/libs.log 2>&1 || (cat /tmp/libs.log; exit 1)
# Layer 2 (verify): typecheck the sources and compile the service to /app/app.uc
COPY src ./src
COPY build.sh entrypoint.sh nginx.conf.tmpl ./
RUN chmod +x build.sh entrypoint.sh && ./build.sh
EXPOSE 3000
CMD ["/app/entrypoint.sh"]
