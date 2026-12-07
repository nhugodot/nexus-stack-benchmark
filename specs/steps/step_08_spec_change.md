# Step 8 — Late specification change: credit notes and EU reverse charge

Everything from earlier steps keeps working, **except** where this step explicitly overrides a rule.

## Credit notes

`POST /api/credit-notes` (owner or accountant, otherwise `403`) body `{"invoice_id": "...", "amount_cents": 1000, "reason": "..."}` -> `201`
`{id, number, invoice_id, amount_cents, reason, created_at}`.

- A credit note cancels part or all of an issued invoice (any status). Unknown invoice -> `404`.
  `amount_cents` integer > 0 else `422` `validation_error`; the sum of all credit notes of an invoice may never exceed its
  `total_ttc_cents`, else `422` `exceeds_invoice_total`.
- Numbering: `CN-<year>-<4-digit counter>`, gapless per organization and year, independent from invoice numbers.
- Invoices expose `credited_cents` (sum of their credit notes, `0` for older invoices). When `credited_cents == total_ttc_cents`
  the invoice `status` becomes `credited`; otherwise the status rules of step 3 are unchanged.
- `GET /api/credit-notes` (array), `GET /api/credit-notes/:id`. Creation is audited
  (`action:"create"`, `entity_type:"credit_note"`). Other tenants' notes -> `404`.

## Intra-community VAT reverse charge (overrides the fixed VAT of step 2)

If the quote's client is in an EU member state **other than France** and has a **non-empty** `vat_number`
(after trimming spaces), VAT is `0 %` on every line of **new** quotes (and quote updates in `draft`):
- EU member states: AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE.
- Line `vat_rate` and `vat_cents` are `0`, so `total_ttc_cents == total_ht_cents`; the quote has `"vat_exempt": true`
  (otherwise `false`). Everything else in the step-2 computation is unchanged.
- Invoices created from such quotes keep the zero VAT and expose `"vat_exempt": true`.
- Clients without a VAT number, clients outside the EU, and French clients keep the normal rates.
- Quotes and invoices that already exist are **not** recomputed.
