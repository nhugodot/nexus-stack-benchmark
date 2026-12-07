FROM clojure:temurin-21-tools-deps-alpine
RUN apk add --no-cache curl
WORKDIR /app
COPY deps.edn ./
RUN clojure -P && clojure -P -M:prod
COPY . .
# static check in the build (verify): every namespace must load (syntax errors, missing requires, unresolved symbols fail here)
RUN clojure -M -e "(require 'com.example.modules) (println :namespaces-ok)"
EXPOSE 3000
ENV HOST=0.0.0.0 PORT=3000 SECURE=false SKIP_CAPTCHA=true COOKIE_SECRET=MDEyMzQ1Njc4OWFiY2RlZg== SQLITE_DB_PATH=/data/main.db
CMD ["clojure","-M:prod"]
