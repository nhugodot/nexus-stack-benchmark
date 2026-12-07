# Step 1 — Foundation: multi-tenant auth and clients

Build the foundation of a B2B invoicing SaaS. Read `CONTRACT.md` first.

## Business rules

- A visitor registers with an email, a password (minimum 8 characters) and an organization name.
  Registration creates the organization (tenant) and its first user, who is its `owner`.
  Emails are unique across the whole system.
- A user logs in with email and password and receives a bearer token.
- Each organization manages its **clients** (companies): `name` (required, non-blank after trimming spaces), `email`,
  `country` (ISO 3166-1 alpha-2, upper case, e.g. `FR`), `vat_number` (free text, may be empty or null).
- Two organizations are strictly isolated: one can never see, update or delete the other's clients.

## API

- `POST /api/auth/register` body `{email, password, organization_name}` -> `201`
  `{token, user:{id,email,role:"owner"}, organization:{id,name}}`.
  Duplicate email -> `409` `email_taken`. Invalid email, short password or missing name -> `422` `validation_error`.
- `POST /api/auth/login` body `{email, password}` -> `200` same shape as register. Wrong credentials -> `401` `invalid_credentials`.
- `GET /api/auth/me` -> `200` `{user:{id,email,role}, organization:{id,name}}`.
- Clients: `POST /api/clients` (`201`, returns the client with `id`), `GET /api/clients` (`200`, JSON array),
  `GET /api/clients/:id`, `PUT /api/clients/:id` (full update of the fields above, `200`), `DELETE /api/clients/:id` (`204`).
  A client has fields `id, name, email, country, vat_number`. `name` missing/empty -> `422` `validation_error`.
- Pages `/login` and `/register` exist (see `CONTRACT.md` section 5 for `data-testid` values).
