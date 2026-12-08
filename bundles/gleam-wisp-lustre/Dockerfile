FROM ghcr.io/gleam-lang/gleam:v1.14.0-erlang-alpine
RUN apk add --no-cache postgresql-client
WORKDIR /app
COPY gleam.toml manifest.toml* ./
RUN mkdir -p src && echo 'pub fn main() { Nil }' > src/app.gleam && gleam deps download
COPY . .
# static checks in the build (verify): formatting + compile without warnings in the project's own code
RUN gleam format --check src && (gleam build > /tmp/build.log 2>&1 || (cat /tmp/build.log; exit 1)) && cat /tmp/build.log \
 && ! (grep "┌─" /tmp/build.log | grep -v "build/packages" | grep -q "src/")
EXPOSE 3000
ENV PORT=3000 SECRET_KEY_BASE=benchmark-only-secret-key-base-0123456789abcdef
CMD ["sh","-c","until pg_isready -d \"$DATABASE_URL\" -q; do sleep 1; done; exec gleam run"]
