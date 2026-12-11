FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src
COPY App.fsproj ./
RUN dotnet restore
COPY . .
# verify: restore + compile with warnings treated as errors (see App.fsproj), all run in the build
RUN dotnet publish -c Release -o /out --no-restore
FROM mcr.microsoft.com/dotnet/aspnet:9.0
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends postgresql-client curl \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /out ./
ENV ASPNETCORE_URLS=http://0.0.0.0:3000 DOTNET_gcServer=0
EXPOSE 3000
CMD ["sh","-c","until pg_isready -h db -U app -d app -q; do sleep 1; done; exec dotnet App.dll"]
