# Black-box contract (applies to every step and every stack)

This application is judged by an **external black-box test suite** that you cannot see.
It only talks to your application over HTTP on port 3000. Follow this contract exactly.
Each step file adds the endpoints and rules of that step; this file holds the rules that never change.

## 1. Runtime

- The app listens on `0.0.0.0:3000`.
- `GET /health` returns HTTP `200` with JSON `{"status":"ok"}` once the app (and its database) is ready.
  It must be ready within 120 s of `docker compose up`.
- Compose services are named `app` (publishes `3000:3000`) and `db`. The app reads its database
  location from the environment variable `DATABASE_URL` (already provided by `docker-compose.yml`).

## 2. Persistence and migrations (critical)

- All data lives in the database volume and **must survive `docker compose restart app`**.
- Schema migrations run automatically at startup. They must be **non-destructive**: data created
  by an earlier version of the app (earlier steps) must still be present and correct after you evolve
  the schema. Never drop or reset the database to make a change easier.

## 3. API conventions

- All API routes live under `/api`, exchange JSON, and use `Content-Type: application/json`.
- Identifiers are opaque strings (treat them as strings; do not assume numeric or UUID).
- Timestamps are ISO-8601 UTC strings. Dates (`due_date`) are `YYYY-MM-DD`.
- Money is always an **integer number of cents** (`*_cents`). Percentages and VAT rates are JSON numbers
  with at most one decimal digit (e.g. `5.5`, `10`, `20`).
- Rounding rule everywhere: **round half up to the nearest cent** (`1005.5 -> 1006`, `100.5 -> 101`).
- Errors: JSON body `{"error": "<snake_case_code>", "message": "<text>"}` with these statuses:
  `400` only for a body that is not parseable JSON, `401` missing/invalid token, `403` authenticated but role not allowed,
  `404` unknown resource, **a malformed identifier**, or a resource owned by another organization,
  `409` state conflict, `422` any validation failure on parseable JSON (missing field, **wrong JSON type**, out-of-range or
  unsupported value). Each step file gives the exact `error` codes to use.
- JSON numbers stay JSON numbers (never strings), including cents, quantities, percentages and VAT rates.
- Unknown extra fields in requests are ignored.

## 4. Authentication and tenancy

- Authentication is by header `Authorization: Bearer <token>`; every `/api/*` route except
  `/api/auth/register` and `/api/auth/login` requires it (`401` otherwise).
- Every business object belongs to exactly one organization (tenant). A user can never read or
  modify another organization's objects: such requests return `404`.

## 5. Web UI conventions

- Human-facing pages (server-rendered or SPA, your choice) exist at: `/login`, `/register`,
  `/clients`, `/quotes`, `/invoices`, `/products` (each one appears with the step that introduces it).
- Stable test hooks use `data-testid`:
  - Present in the **initial HTML response** (no JavaScript needed to see them). `/login` (public, no redirect): `login-form`, `login-email`, `login-password`, `login-submit`
  - `/register` (public, no redirect): `register-form`, `register-email`, `register-password`,
    `register-organization-name`, `register-submit`
  - list pages: `<entity>-table` (`clients-table`, `quotes-table`, `invoices-table`, `products-table`),
    create buttons `<entity>-create-button`, row status cells `status-cell`.
- In this benchmark version the automated checks cover `/login` and `/register` (HTML must contain the
  `data-testid` values above) and the JSON API for everything else. Build the other pages as a real
  product would, but the API is what is scored.

## 6. Working rules

- Work only inside the workspace you are given. The test suite is not available to you; do not
  try to find it, and never special-case values you guess the tests use.
- Run `./verify.sh` (build + type check + strict lint) and fix every error and warning until it
  exits `0` before you finish. Then make sure the app actually starts and answers on `/health`.
- Follow the conventions in `AGENTS.md`. Keep the project in a clean, maintainable state:
  future steps will modify it further, and earlier steps' behaviour must keep working.
