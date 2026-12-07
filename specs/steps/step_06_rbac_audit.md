# Step 6 — Cross-cutting: roles (RBAC) and immutable audit log

Everything from earlier steps keeps working. Users that already exist become `owner`.

## Users and roles

Each organization has users with exactly one of three roles: `owner`, `accountant`, `sales`.
- `POST /api/users` (owner only) body `{email, password, role}` -> `201` `{id, email, role}`. Same validation as registration;
  duplicate email -> `409` `email_taken`. `GET /api/users` (owner only) -> array of `{id, email, role}`.
- Created users log in with `POST /api/auth/login` and belong to the creator's organization. `GET /api/auth/me` returns their role.

## Permission matrix

| Action | owner | accountant | sales |
| --- | --- | --- | --- |
| read clients, products, quotes, invoices, stock movements | yes | yes | yes |
| create / update / delete clients | yes | yes | yes |
| create / update / delete products | yes | yes | **no** |
| create / update quotes, quote transitions | yes | **no** | yes |
| create invoices, register payments | yes | yes | **no** |
| create stock movements | yes | yes | **no** |
| read audit logs | yes | yes | **no** |
| manage users | yes | **no** | **no** |

A forbidden action returns `403` `forbidden` (check the role **before** validating the body or looking up the entity).

## Audit log

Every create / update / delete / transition / payment on clients, products, quotes and invoices, and every user created through
`POST /api/users` (not self-registration), appends **one** audit entry for that action. Only these actions produce entries:
side effects (for example marking a quote as invoiced, stock movements caused by an invoice) are not audited separately. `GET /api/audit-logs` (owner, accountant) returns the organization's entries in **creation order**
(array; entries created in the same second keep their insertion order); optional filters `?entity_type=` and `?entity_id=`.

Entry fields: `id, actor_user_id, action, entity_type, entity_id, created_at, before, after`.
- `action`: `create`, `update`, `delete`, `transition` (quotes), `payment` (invoices).
- `entity_type`: `client`, `product`, `quote`, `invoice`, `user`.
- `before` / `after`: the JSON representation of the entity before and after the change
  (`before` is `null` on create, `after` is `null` on delete). For a payment, `before` and `after` are the invoice before/after.
  For a transition, `before.status` and `after.status` differ.
- The log is **append-only**: `POST`, `PUT`, `PATCH`, `DELETE` on `/api/audit-logs` or `/api/audit-logs/:id` -> `405` and change nothing.
  A failed (rejected) action must not write an entry.

Page `/audit-logs` lists the entries (see `CONTRACT.md`).
