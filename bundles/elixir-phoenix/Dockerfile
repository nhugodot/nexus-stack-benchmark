FROM elixir:1.18-alpine
RUN apk add --no-cache git build-base curl postgresql-client
ENV MIX_ENV=prod LANG=C.UTF-8
RUN mix local.hex --force && mix local.rebar --force
WORKDIR /app
COPY mix.exs mix.lock* ./
COPY config config
RUN mix deps.get && mix deps.compile
COPY . .
# static checks in the build (verify): formatting + compile without warnings
RUN mix deps.get && mix format --check-formatted && mix compile --warnings-as-errors
EXPOSE 3000
ENV PHX_SERVER=true PORT=3000 PHX_HOST=localhost SECRET_KEY_BASE=benchmark-only-secret-key-base-0123456789abcdef0123456789abcdef0123456789abcdef
CMD ["sh","-c","until pg_isready -d \"$DATABASE_URL\" -q; do sleep 1; done; mix ecto.migrate && exec mix phx.server"]
