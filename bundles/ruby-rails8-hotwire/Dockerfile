FROM ruby:3.4-slim
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends build-essential libpq-dev libyaml-dev git curl postgresql-client \
 && rm -rf /var/lib/apt/lists/*
ENV RAILS_ENV=production BUNDLE_WITHOUT="" BUNDLE_DEPLOYMENT=0
WORKDIR /app
COPY Gemfile Gemfile.lock* ./
# development/test groups stay installed so that RuboCop can run in the build (verify)
RUN bundle config set --local without "" && bundle install --jobs 4
COPY . .
RUN bundle exec rubocop -f quiet && ruby -c config/routes.rb >/dev/null
EXPOSE 3000
ENV SECRET_KEY_BASE=benchmark-only-secret-key-base-0123456789abcdef0123456789abcdef \
    RAILS_LOG_TO_STDOUT=1 RAILS_SERVE_STATIC_FILES=1
CMD ["sh","-c","until pg_isready -d \"$DATABASE_URL\" -q; do sleep 1; done; bundle exec rails db:prepare && rm -f tmp/pids/server.pid && exec bundle exec rails server -b 0.0.0.0 -p 3000"]
