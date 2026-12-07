# Step 7 — Asynchronous work and integrations

Everything from earlier steps keeps working, including invoices created long before this step.

## Due date

Invoices get `due_date` (`YYYY-MM-DD`). `POST /api/invoices` accepts an optional `due_date`
(invalid format -> `422` `validation_error`); any valid date is accepted, **including dates in the past**; the default is the issue date + 30 days.
Existing invoices get `due_date` = their issue date + 30 days.

## PDF

`GET /api/invoices/:id/pdf` -> `200`, `Content-Type: application/pdf`, a real PDF document (the body starts with `%PDF-`)
showing at least the invoice number, client name, lines and totals. Another tenant's invoice -> `404`. Any role may download.

## Overdue reminders

`POST /api/jobs/overdue-reminders` (owner or accountant, otherwise `403`) -> `200` `{"reminded": ["<invoice id>", ...]}`.
It only considers invoices **of the caller's organization**, selecting those whose `due_date` is strictly before today (UTC) and whose status is `unpaid` or `partial`.
For each: `reminder_count` += 1 and `last_reminded_at` is set (both fields exposed on the invoice, `0` / `null` initially).
Paid invoices and invoices not yet due are never reminded. (No email is actually sent in this benchmark.)

## Signed webhook

`PUT /api/settings/webhook` (owner only) body `{"url": "http://...", "secret": "..."}` -> `200`; `GET /api/settings/webhook` -> `{url}`
(never return the secret). `url` must be http(s), otherwise `422` `validation_error`.

When an invoice of that organization becomes `paid`, the app sends exactly one HTTP `POST` to the url, **asynchronously**
(the payment request must not wait for it), within 10 seconds, with:
- header `Content-Type: application/json`
- header `X-Webhook-Signature: <lowercase hex HMAC-SHA256 of the raw request body, keyed with the secret>`
- JSON body `{"event": "invoice.paid", "invoice": { ...the invoice representation... }}`

Partial payments send nothing. Organizations without a configured webhook send nothing.
The target may be a host-side service reachable as `host.docker.internal`: keep `extra_hosts: ["host.docker.internal:host-gateway"]` on the `app` service of `docker-compose.yml`.
A slow or unreachable receiver must never block or fail the payment request.
