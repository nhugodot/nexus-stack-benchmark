# Step 2 — Catalogue and quotes (pure business logic)

Extend the application from step 1. Everything from step 1 must keep working.

## Products and services

Each organization manages a catalogue: `POST/GET/PUT/DELETE /api/products` (`201` on create, `204` on delete, list is a JSON array).
Fields: `id, name` (required), `unit_price_cents` (integer >= 0), `vat_rate` (only `20`, `10` or `5.5`), `sku` (optional string).
Invalid values -> `422` `validation_error`.

## Quotes

`POST /api/quotes` body:

```json
{ "client_id": "...", "global_discount_pct": 5,
  "lines": [ { "product_id": "...", "quantity": 2, "discount_pct": 10 } ] }
```

- `client_id` must be a client of the same organization, each `product_id` a product of the same organization,
  otherwise `422` `unknown_client` / `unknown_product`. `lines` must be non-empty, `quantity` an integer >= 1,
  `discount_pct` and `global_discount_pct` numbers from 0 to 100 (default 0) with at most one decimal.
  Otherwise `422` `validation_error`.
- A quote line **snapshots** the product's `name`, `unit_price_cents` and `vat_rate` at creation time
  (later product edits do not change existing quotes).
- Computation, per line, in this exact order, rounding half up to the cent after each numbered step:
  1. `gross = quantity * unit_price_cents`
  2. `after_line_discount = gross * (1 - discount_pct/100)`
  3. `total_ht_cents = after_line_discount * (1 - global_discount_pct/100)`
  4. `vat_cents = total_ht_cents * vat_rate/100`
  Quote totals: `total_ht_cents` = sum of line `total_ht_cents`; `total_vat_cents` = sum of line `vat_cents`;
  `total_ttc_cents = total_ht_cents + total_vat_cents`.
- Response `201`: `{id, client_id, status:"draft", global_discount_pct, lines:[{product_id, name, quantity,
  unit_price_cents, vat_rate, discount_pct, total_ht_cents, vat_cents}], total_ht_cents, total_vat_cents,
  total_ttc_cents, created_at}`.
- `GET /api/quotes` (array, optional `?status=`), `GET /api/quotes/:id`.
- `PUT /api/quotes/:id` replaces `global_discount_pct` and `lines` (same validation and computation),
  only while status is `draft`; otherwise `409` `not_editable`.

## State machine

`POST /api/quotes/:id/transition` body `{"to": "sent"|"accepted"|"rejected"}` -> `200` with the updated quote.
Allowed: `draft -> sent`, `sent -> accepted`, `sent -> rejected`. Anything else -> `409` `invalid_transition`.
An unknown `to` value -> `422` `validation_error`. `accepted` and `rejected` are final.

Page `/products` and `/quotes` list their objects (see `CONTRACT.md`).
