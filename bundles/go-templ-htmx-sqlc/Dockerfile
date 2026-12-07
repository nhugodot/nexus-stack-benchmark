FROM golang:1.25-alpine AS build
RUN apk add --no-cache git
ENV GOFLAGS=-mod=mod CGO_ENABLED=0
RUN go install github.com/a-h/templ/cmd/templ@v0.3.943 && go install github.com/sqlc-dev/sqlc/cmd/sqlc@v1.30.0
WORKDIR /src
COPY go.mod go.sum* ./
RUN go mod download || true
COPY . .
# generation + static checks: a failure here fails `docker compose build`, which is what verify.sh relies on
RUN templ generate && sqlc generate && go mod tidy && test -z "$(gofmt -l . | grep -v _templ.go || true)" || (gofmt -l . ; false)
RUN go vet ./... && go build -o /out/app ./cmd/app

FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata
COPY --from=build /out/app /app
EXPOSE 3000
CMD ["/app"]
