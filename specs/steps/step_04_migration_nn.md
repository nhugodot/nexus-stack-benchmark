# Step 4 — Painful migration: one invoice can group several quotes

Until now one invoice came from exactly one quote. A real customer now wants to **bill several accepted
quotes of the same client on one invoice**, so the relation between invoices and quotes becomes many-to-many.

## New behaviour

- `POST /api/invoices` accepts **either** `{"quote_id": "..."}` (as before) **or** `{"quote_ids": ["...", "..."]}`.
  Rules for `quote_ids`: non-empty, every quote accepted and not yet invoiced (same errors as step 3),
  all belonging to the **same client** (otherwise `422` `mixed_clients`).
  The invoice `lines` are the concatenation of the quotes' lines in the order given; totals are the sums
  of the quotes' totals. A single numbered invoice is created.
- Invoice responses now contain `quote_ids` (array of ids, in order). For backward compatibility `quote_id`
  remains present and equals the first element of `quote_ids`.
- Quote responses now contain `invoice_id` (`null` until invoiced).

## Migration requirement (most important)

Invoices created **before** this step existed (with the old one-to-one link) are real customer data.
After your change and a restart of the app they must be intact: same `id`, `number`, totals, payments,
and a `quote_ids` equal to `[<their original quote_id>]`; their quotes must report the right `invoice_id`.
The numbering sequence must continue without a gap. The migration runs automatically at startup and must
not lose or rewrite any existing data.
