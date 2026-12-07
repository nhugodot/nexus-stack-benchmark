FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY . .
# static checks in the build (verify): TypeScript strict + ESLint (next/core-web-vitals) + production build
RUN npm run typecheck && npm run lint && npm run build
EXPOSE 3000
ENV NODE_ENV=production PORT=3000 NEXT_TELEMETRY_DISABLED=1
CMD ["sh","-c","node scripts/migrate.mjs && exec npm run start"]
