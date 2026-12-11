FROM node:22-slim
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends postgresql-client curl \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY . .
# verify: type check (strict) + prettier check + compile, all run in the build
RUN npm run check && npm run build
EXPOSE 3000
CMD ["sh","-c","until pg_isready -d \"$DATABASE_URL\" -q; do sleep 1; done; exec node dist/index.js"]
