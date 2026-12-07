# Step 5 — Stock and inventory movements

Add stock management for physical products. Everything from earlier steps keeps working,
including products and invoices created before this step.

## Products

Products get three new fields: `track_stock` (boolean, default `false`), `allow_backorder` (boolean, default `false`)
and read-only `stock_qty` (integer, default `0`). Existing products get `track_stock=false`, `allow_backorder=false`, `stock_qty=0`.
`track_stock` and `allow_backorder` can be set on create and on `PUT`; `PUT` is a full update, so an omitted boolean means `false`.

## Movements

`POST /api/stock-movements` body `{"product_id": "...", "type": "in"|"adjustment", "quantity": 10, "note": "..."}` -> `201`
with `{id, product_id, type, quantity, stock_after, reference_type, reference_id, note, created_at}`.

- `quantity` is stored as a **signed delta**: `in` requires an integer > 0; `adjustment` an integer != 0 (may be negative).
  Otherwise `422` `validation_error`.
- The product must have `track_stock=true` (`422` `stock_not_tracked`). An adjustment that would make
  `stock_qty` negative -> `422` `negative_stock`.
- `GET /api/stock-movements?product_id=...` returns the movements of that product in **creation order** (array; rows created in the same second keep their insertion order).
- Each response includes `stock_after`; `stock_qty` on the product always equals the sum of its movements.

## Invoicing impact

When an invoice is created, for every **tracked** product the total ordered quantity (summed over all lines of that
product) is removed from stock by one `out` movement per product (`type:"out"`, negative `quantity`,
`reference_type:"invoice"`, `reference_id` = invoice id).

- If `stock_qty` is lower than the needed quantity and the product has `allow_backorder=false` -> `409` `insufficient_stock`
  and **nothing changes** (no invoice, no number consumed, no movement, no stock change).
- With `allow_backorder=true` the invoice is created and `stock_qty` may become negative.
- Untracked products are ignored by all of this.
