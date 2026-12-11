FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml ./
RUN mvn -B -q dependency:go-offline
COPY src ./src
# verify: compile with warnings shown + unit tests, all run in the build
RUN mvn -B -q verify
FROM eclipse-temurin:21-jre
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends postgresql-client curl \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /build/target/app.jar app.jar
EXPOSE 3000
CMD ["sh","-c","until pg_isready -h db -U app -d app -q; do sleep 1; done; exec java -XX:MaxRAMPercentage=70 -jar app.jar"]
