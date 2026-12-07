# Step 3 — Invoicing and partial payments

Extend the application. Everything from steps 1–2 must keep working.

## Invoices

`POST /api/invoices` body `{"quote_id": "..."}` converts an **accepted** quote into an invoice -> `201`.

- After invoicing, the quote **stays `accepted`** (it is not given a new status); it just cannot be invoiced again.
- Quote not `accepted` -> `409` `quote_not_accepted`. Quote already invoiced -> `409` `quote_already_invoiced`.
  Unknown quote (or another tenant's) -> `404`.
- The invoice gets a **gapless sequential number per organization and per calendar year (UTC)**:
  `INV-<year>-<4-digit counter>`, starting at `INV-<year>-0001`. Failed attempts must never consume a number,
  and concurrent creations must still yield unique, consecutive numbers.
- Invoice fields: `id, number, client_id, quote_id, status, issued_at, lines` (copy of the quote lines),
  `total_ht_cents, total_vat_cents, total_ttc_cents, paid_cents, payments`.
- `status` is `unpaid` at creation, `partial` after a payment that does not complete it, `paid` when
  `paid_cents == total_ttc_cents`.
- `GET /api/invoices` (array), `GET /api/invoices/:id`.
- An issued invoice is **immutable**: `PUT /api/invoices/:id` and `DELETE /api/invoices/:id` -> `409` `invoice_immutable`.

## Payments

`POST /api/invoices/:id/payments` body `{"amount_cents": 1000, "method": "transfer"}` (`method` optional) -> `201`
returning the **updated invoice**, where `payments` is an array of `{id, amount_cents, method, paid_at}` and
`paid_cents` their sum.
`amount_cents` must be an integer > 0 (`422` `validation_error`); paying more than the remaining balance -> `422` `overpayment`.

Page `/invoices` lists invoices (see `CONTRACT.md`).
