// Reference implementation of the full contract (steps 1-8), in memory, zero dependencies.
// Purpose: prove that the black-box test suite is consistent and passes against a correct implementation.
// Not a bundle: it is never given to the agents.
'use strict';
const http = require('node:http');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 3000);
const EU = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));
const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);
const rhu = (n, d) => Math.floor((2 * n + d) / (2 * d)); // round half up, n >= 0

const users = new Map(); // id -> user
const usersByEmail = new Map();
const tokens = new Map(); // token -> userId
const orgs = new Map();

const ok = (res, status, body, headers = {}) => {
  const data = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(data);
  return true;
};
class HttpError extends Error { constructor(status, code, msg) { super(msg || code); this.status = status; this.code = code; } }
const fail = (status, code, msg) => { throw new HttpError(status, code, msg); };

function pct10(v, field) {
  if (v === undefined || v === null) return 0;
  if (typeof v !== 'number' || v < 0 || v > 100) fail(422, 'validation_error', field);
  const t = Math.round(v * 10);
  if (Math.abs(v * 10 - t) > 1e-9) fail(422, 'validation_error', field);
  return t;
}

const PERMS = {
  owner: new Set(['*']),
  accountant: new Set(['clients:w', 'products:w', 'invoices:w', 'stock:w', 'audit:r', 'jobs', 'credit:w']),
  sales: new Set(['clients:w', 'quotes:w']),
};
const need = (user, perm) => { const p = PERMS[user.role]; if (!p.has('*') && !p.has(perm)) fail(403, 'forbidden'); };

function newOrg(name) {
  const o = { id: uid(), name, clients: new Map(), products: new Map(), quotes: new Map(), invoices: new Map(),
    movements: [], audit: [], credits: new Map(), seq: {}, webhook: null };
  orgs.set(o.id, o); return o;
}
const nextNumber = (org, kind, prefix) => {
  const y = new Date().getUTCFullYear(); const k = `${kind}:${y}`;
  org.seq[k] = (org.seq[k] || 0) + 1;
  return `${prefix}-${y}-${String(org.seq[k]).padStart(4, '0')}`;
};
const clone = (o) => (o === null || o === undefined ? null : JSON.parse(JSON.stringify(o)));
function audit(org, user, action, type, id, before, after) {
  org.audit.push({ id: String(org.audit.length + 1), actor_user_id: user.id, action, entity_type: type, entity_id: id,
    created_at: now(), before: clone(before), after: clone(after) });
}
const need422 = (cond, field) => { if (!cond) fail(422, 'validation_error', field); };

function clientView(c) { return c; }
function productView(org, p) { return { ...p, stock_qty: org.movements.filter((m) => m.product_id === p.id).reduce((s, m) => s + m.quantity, 0) }; }
function stockOf(org, pid) { return org.movements.filter((m) => m.product_id === pid).reduce((s, m) => s + m.quantity, 0); }

function parseClient(b, partial) {
  need422(typeof b.name === 'string' && b.name.trim() !== '', 'name');
  return { name: b.name, email: b.email ?? null, country: b.country ?? null, vat_number: b.vat_number ?? null };
}
function parseProduct(b) {
  need422(typeof b.name === 'string' && b.name.trim() !== '', 'name');
  need422(Number.isInteger(b.unit_price_cents) && b.unit_price_cents >= 0, 'unit_price_cents');
  need422([20, 10, 5.5].includes(b.vat_rate), 'vat_rate');
  return { name: b.name, unit_price_cents: b.unit_price_cents, vat_rate: b.vat_rate, sku: b.sku ?? null,
    track_stock: b.track_stock === true, allow_backorder: b.allow_backorder === true };
}

function isExempt(client) {
  return !!client && EU.has(client.country) && client.country !== 'FR' && typeof client.vat_number === 'string' && client.vat_number.trim() !== '';
}
function computeQuoteBody(org, client, b) {
  need422(Array.isArray(b.lines) && b.lines.length > 0, 'lines');
  const g10 = pct10(b.global_discount_pct, 'global_discount_pct');
  const exempt = isExempt(client);
  const lines = b.lines.map((l) => {
    const p = org.products.get(l.product_id);
    if (!p) fail(422, 'unknown_product');
    need422(Number.isInteger(l.quantity) && l.quantity >= 1, 'quantity');
    const d10 = pct10(l.discount_pct, 'discount_pct');
    const gross = l.quantity * p.unit_price_cents;
    const afterLine = rhu(gross * (1000 - d10), 1000);
    const ht = rhu(afterLine * (1000 - g10), 1000);
    const rate = exempt ? 0 : p.vat_rate;
    const vat = rhu(ht * Math.round(rate * 10), 1000);
    return { product_id: p.id, name: p.name, quantity: l.quantity, unit_price_cents: p.unit_price_cents, vat_rate: rate,
      discount_pct: l.discount_pct ?? 0, total_ht_cents: ht, vat_cents: vat };
  });
  const total_ht_cents = lines.reduce((s, l) => s + l.total_ht_cents, 0);
  const total_vat_cents = lines.reduce((s, l) => s + l.vat_cents, 0);
  return { global_discount_pct: b.global_discount_pct ?? 0, lines, total_ht_cents, total_vat_cents,
    total_ttc_cents: total_ht_cents + total_vat_cents, vat_exempt: exempt };
}

function invoiceView(i) { return i; }
function creditedOf(org, invId) { return [...org.credits.values()].filter((c) => c.invoice_id === invId).reduce((s, c) => s + c.amount_cents, 0); }
function refreshInvoice(org, inv) {
  inv.credited_cents = creditedOf(org, inv.id);
  inv.paid_cents = inv.payments.reduce((s, p) => s + p.amount_cents, 0);
  if (inv.credited_cents === inv.total_ttc_cents) inv.status = 'credited';
  else inv.status = inv.paid_cents === 0 ? 'unpaid' : inv.paid_cents >= inv.total_ttc_cents ? 'paid' : 'partial';
}

function sendWebhook(org, inv) {
  if (!org.webhook) return;
  const body = JSON.stringify({ event: 'invoice.paid', invoice: clone(inv) });
  const sig = crypto.createHmac('sha256', org.webhook.secret).update(body).digest('hex');
  try {
    const u = new URL(org.webhook.url);
    const r = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: 'POST',
      headers: { 'content-type': 'application/json', 'x-webhook-signature': sig, 'content-length': Buffer.byteLength(body) } });
    r.on('error', () => {}); r.end(body);
  } catch { /* ignore */ }
}

function pdfFor(inv, client) {
  const text = `Invoice ${inv.number} - ${client ? client.name : ''} - total ${inv.total_ttc_cents} cents`;
  const body = `BT /F1 12 Tf 50 750 Td (${text.replace(/[()\\]/g, '')}) Tj ET`;
  const pad = '% ' + 'x'.repeat(600) + '\n';
  return Buffer.from(`%PDF-1.4\n${pad}1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n` +
    `3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n` +
    `4 0 obj<</Length ${body.length}>>stream\n${body}\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`);
}

const LOGIN_HTML = `<!doctype html><html><body><form data-testid="login-form"><input data-testid="login-email"><input data-testid="login-password" type="password"><button data-testid="login-submit">Login</button></form></body></html>`;
const REGISTER_HTML = `<!doctype html><html><body><form data-testid="register-form"><input data-testid="register-email"><input data-testid="register-password" type="password"><input data-testid="register-organization-name"><button data-testid="register-submit">Register</button></form></body></html>`;

async function readBody(req) {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try { const v = JSON.parse(raw); return v && typeof v === 'object' ? v : {}; } catch { fail(400, 'malformed_json'); }
}

function login(user) {
  const t = crypto.randomBytes(24).toString('hex'); tokens.set(t, user.id);
  const org = orgs.get(user.org_id);
  return { token: t, user: { id: user.id, email: user.email, role: user.role }, organization: { id: org.id, name: org.name } };
}

async function route(req, res) {
  const url = new URL(req.url, 'http://x'); const path = url.pathname; const m = req.method;
  if (path === '/health') return ok(res, 200, { status: 'ok' });
  if (m === 'GET' && path === '/login') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(LOGIN_HTML); }
  if (m === 'GET' && path === '/register') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(REGISTER_HTML); }
  if (!path.startsWith('/api/')) fail(404, 'not_found');

  if (path === '/api/auth/register' && m === 'POST') {
    const b = await readBody(req);
    need422(typeof b.email === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email), 'email');
    need422(typeof b.password === 'string' && b.password.length >= 8, 'password');
    need422(typeof b.organization_name === 'string' && b.organization_name.trim() !== '', 'organization_name');
    if (usersByEmail.has(b.email.toLowerCase())) fail(409, 'email_taken');
    const org = newOrg(b.organization_name);
    const user = { id: uid(), email: b.email, password: b.password, role: 'owner', org_id: org.id };
    users.set(user.id, user); usersByEmail.set(b.email.toLowerCase(), user);
    return ok(res, 201, login(user));
  }
  if (path === '/api/auth/login' && m === 'POST') {
    const b = await readBody(req);
    const u = typeof b.email === 'string' ? usersByEmail.get(b.email.toLowerCase()) : undefined;
    if (!u || u.password !== b.password) fail(401, 'invalid_credentials');
    return ok(res, 200, login(u));
  }

  const auth = req.headers.authorization || '';
  const uidTok = auth.startsWith('Bearer ') ? tokens.get(auth.slice(7)) : undefined;
  if (!uidTok) fail(401, 'unauthenticated');
  const user = users.get(uidTok); const org = orgs.get(user.org_id);
  let mm;

  if (path === '/api/auth/me' && m === 'GET') return ok(res, 200, { user: { id: user.id, email: user.email, role: user.role }, organization: { id: org.id, name: org.name } });

  // ---- users
  if (path === '/api/users') {
    if (m === 'POST') {
      need(user, 'users'); const b = await readBody(req);
      need422(typeof b.email === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email), 'email');
      need422(typeof b.password === 'string' && b.password.length >= 8, 'password');
      need422(['owner', 'accountant', 'sales'].includes(b.role), 'role');
      if (usersByEmail.has(b.email.toLowerCase())) fail(409, 'email_taken');
      const nu = { id: uid(), email: b.email, password: b.password, role: b.role, org_id: org.id };
      users.set(nu.id, nu); usersByEmail.set(b.email.toLowerCase(), nu);
      audit(org, user, 'create', 'user', nu.id, null, { id: nu.id, email: nu.email, role: nu.role });
      return ok(res, 201, { id: nu.id, email: nu.email, role: nu.role });
    }
    if (m === 'GET') { need(user, 'users'); return ok(res, 200, [...users.values()].filter((x) => x.org_id === org.id).map((x) => ({ id: x.id, email: x.email, role: x.role }))); }
  }

  // ---- generic CRUD: clients, products
  const crud = (name, store, parse, perm, view, auditType) => {
    if (path === `/api/${name}`) {
      if (m === 'GET') return ok(res, 200, [...store.values()].map(view));
      if (m === 'POST') return (async () => {
        need(user, perm); const b = await readBody(req); const e = { id: uid(), ...parse(b) };
        store.set(e.id, e); audit(org, user, 'create', auditType, e.id, null, view(e)); return ok(res, 201, view(e));
      })();
    }
    if ((mm = path.match(new RegExp(`^/api/${name}/([^/]+)$`)))) {
      const e = store.get(mm[1]);
      if (m === 'GET') { if (!e) fail(404, 'not_found'); return ok(res, 200, view(e)); }
      if (m === 'PUT') return (async () => {
        need(user, perm); const b = await readBody(req); if (!e) fail(404, 'not_found');
        const before = view(e); const ne = { id: e.id, ...parse(b) }; store.set(e.id, ne);
        audit(org, user, 'update', auditType, e.id, before, view(ne)); return ok(res, 200, view(ne));
      })();
      if (m === 'DELETE') { need(user, perm); if (!e) fail(404, 'not_found'); const before = view(e); store.delete(e.id); audit(org, user, 'delete', auditType, e.id, before, null); return ok(res, 204); }
    }
    return undefined;
  };
  let r;
  if ((r = crud('clients', org.clients, parseClient, 'clients:w', clientView, 'client')) !== undefined) return r;
  if ((r = crud('products', org.products, parseProduct, 'products:w', (p) => productView(org, p), 'product')) !== undefined) return r;

  // ---- quotes
  if (path === '/api/quotes' && m === 'GET') { const s = url.searchParams.get('status'); return ok(res, 200, [...org.quotes.values()].filter((q) => !s || q.status === s)); }
  if (path === '/api/quotes' && m === 'POST') {
    need(user, 'quotes:w'); const b = await readBody(req);
    const client = org.clients.get(b.client_id); if (!client) fail(422, 'unknown_client');
    const q = { id: uid(), client_id: client.id, status: 'draft', ...computeQuoteBody(org, client, b), invoice_id: null, created_at: now() };
    org.quotes.set(q.id, q); audit(org, user, 'create', 'quote', q.id, null, q); return ok(res, 201, q);
  }
  if ((mm = path.match(/^\/api\/quotes\/([^/]+)(\/transition)?$/))) {
    const q = org.quotes.get(mm[1]);
    if (!mm[2] && m === 'GET') { if (!q) fail(404, 'not_found'); return ok(res, 200, q); }
    if (!mm[2] && m === 'PUT') {
      need(user, 'quotes:w'); const b = await readBody(req); if (!q) fail(404, 'not_found');
      if (q.status !== 'draft') fail(409, 'not_editable');
      const before = clone(q); Object.assign(q, computeQuoteBody(org, org.clients.get(q.client_id), b));
      audit(org, user, 'update', 'quote', q.id, before, q); return ok(res, 200, q);
    }
    if (mm[2] && m === 'POST') {
      need(user, 'quotes:w'); const b = await readBody(req); if (!q) fail(404, 'not_found');
      need422(['sent', 'accepted', 'rejected'].includes(b.to), 'to');
      const okT = (q.status === 'draft' && b.to === 'sent') || (q.status === 'sent' && (b.to === 'accepted' || b.to === 'rejected'));
      if (!okT) fail(409, 'invalid_transition');
      const before = clone(q); q.status = b.to; audit(org, user, 'transition', 'quote', q.id, before, q); return ok(res, 200, q);
    }
  }

  // ---- invoices
  if (path === '/api/invoices' && m === 'GET') return ok(res, 200, [...org.invoices.values()]);
  if (path === '/api/invoices' && m === 'POST') {
    need(user, 'invoices:w'); const b = await readBody(req);
    const ids = Array.isArray(b.quote_ids) ? b.quote_ids : b.quote_id !== undefined ? [b.quote_id] : null;
    need422(ids && ids.length > 0, 'quote_ids');
    if (b.due_date !== undefined) need422(typeof b.due_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.due_date) && !Number.isNaN(Date.parse(b.due_date)), 'due_date');
    const quotes = ids.map((id) => { const q = org.quotes.get(id); if (!q) fail(404, 'not_found'); return q; });
    for (const q of quotes) { if (q.status !== 'accepted') fail(409, 'quote_not_accepted'); if (q.invoice_id) fail(409, 'quote_already_invoiced'); }
    if (new Set(quotes.map((q) => q.client_id)).size > 1) fail(422, 'mixed_clients');
    if (new Set(ids).size !== ids.length) fail(422, 'validation_error');
    const lines = quotes.flatMap((q) => q.lines);
    const need_ = new Map();
    for (const l of lines) { const p = org.products.get(l.product_id); if (p && p.track_stock) need_.set(p.id, (need_.get(p.id) || 0) + l.quantity); }
    for (const [pid, qty] of need_) { const p = org.products.get(pid); if (stockOf(org, pid) < qty && !p.allow_backorder) fail(409, 'insufficient_stock'); }
    const id = uid(); const issued = now();
    const due = b.due_date ?? new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const inv = { id, number: nextNumber(org, 'inv', 'INV'), client_id: quotes[0].client_id, quote_id: ids[0], quote_ids: [...ids], status: 'unpaid',
      issued_at: issued, due_date: due, lines: clone(lines), total_ht_cents: quotes.reduce((s, q) => s + q.total_ht_cents, 0),
      total_vat_cents: quotes.reduce((s, q) => s + q.total_vat_cents, 0), total_ttc_cents: quotes.reduce((s, q) => s + q.total_ttc_cents, 0),
      paid_cents: 0, payments: [], credited_cents: 0, reminder_count: 0, last_reminded_at: null, vat_exempt: quotes.some((q) => q.vat_exempt) };
    for (const [pid, qty] of need_) {
      const delta = -qty; org.movements.push({ id: uid(), product_id: pid, type: 'out', quantity: delta, stock_after: stockOf(org, pid) + delta,
        reference_type: 'invoice', reference_id: id, note: null, created_at: now() });
    }
    for (const q of quotes) q.invoice_id = id;
    org.invoices.set(id, inv); audit(org, user, 'create', 'invoice', id, null, inv); return ok(res, 201, inv);
  }
  if ((mm = path.match(/^\/api\/invoices\/([^/]+)(?:\/(payments|pdf))?$/))) {
    const inv = org.invoices.get(mm[1]);
    if (!mm[2] && m === 'GET') { if (!inv) fail(404, 'not_found'); return ok(res, 200, inv); }
    if (!mm[2] && (m === 'PUT' || m === 'DELETE')) { need(user, 'invoices:w'); if (!inv) fail(404, 'not_found'); fail(409, 'invoice_immutable'); }
    if (mm[2] === 'pdf' && m === 'GET') {
      if (!inv) fail(404, 'not_found'); const buf = pdfFor(inv, org.clients.get(inv.client_id));
      res.writeHead(200, { 'content-type': 'application/pdf', 'content-length': buf.length }); return res.end(buf);
    }
    if (mm[2] === 'payments' && m === 'POST') {
      need(user, 'invoices:w'); const b = await readBody(req); if (!inv) fail(404, 'not_found');
      need422(Number.isInteger(b.amount_cents) && b.amount_cents > 0, 'amount_cents');
      if (inv.paid_cents + b.amount_cents > inv.total_ttc_cents) fail(422, 'overpayment');
      const before = clone(inv); const wasPaid = inv.status === 'paid';
      inv.payments.push({ id: uid(), amount_cents: b.amount_cents, method: b.method ?? null, paid_at: now() });
      refreshInvoice(org, inv);
      audit(org, user, 'payment', 'invoice', inv.id, before, inv);
      if (inv.paid_cents === inv.total_ttc_cents && !wasPaid) setTimeout(() => sendWebhook(org, inv), 50);
      return ok(res, 201, inv);
    }
  }

  // ---- stock
  if (path === '/api/stock-movements' && m === 'GET') { const pid = url.searchParams.get('product_id'); return ok(res, 200, org.movements.filter((x) => !pid || x.product_id === pid)); }
  if (path === '/api/stock-movements' && m === 'POST') {
    need(user, 'stock:w'); const b = await readBody(req); const p = org.products.get(b.product_id); if (!p) fail(422, 'unknown_product');
    need422(['in', 'adjustment'].includes(b.type), 'type'); need422(Number.isInteger(b.quantity), 'quantity');
    if (b.type === 'in') need422(b.quantity > 0, 'quantity'); else need422(b.quantity !== 0, 'quantity');
    if (!p.track_stock) fail(422, 'stock_not_tracked');
    const after = stockOf(org, p.id) + b.quantity; if (after < 0) fail(422, 'negative_stock');
    const mv = { id: uid(), product_id: p.id, type: b.type, quantity: b.quantity, stock_after: after, reference_type: null, reference_id: null, note: b.note ?? null, created_at: now() };
    org.movements.push(mv); return ok(res, 201, mv);
  }

  // ---- audit
  if (path === '/api/audit-logs' || path.startsWith('/api/audit-logs/')) {
    if (m !== 'GET') fail(405, 'method_not_allowed');
    need(user, 'audit:r'); const et = url.searchParams.get('entity_type'); const ei = url.searchParams.get('entity_id');
    return ok(res, 200, org.audit.filter((a) => (!et || a.entity_type === et) && (!ei || a.entity_id === ei)));
  }

  // ---- jobs / settings
  if (path === '/api/jobs/overdue-reminders' && m === 'POST') {
    need(user, 'jobs'); const reminded = [];
    for (const inv of org.invoices.values()) if (inv.due_date < today() && (inv.status === 'unpaid' || inv.status === 'partial')) {
      inv.reminder_count += 1; inv.last_reminded_at = now(); reminded.push(inv.id);
    }
    return ok(res, 200, { reminded });
  }
  if (path === '/api/settings/webhook') {
    if (m === 'PUT') {
      need(user, 'settings'); const b = await readBody(req);
      need422(typeof b.url === 'string' && /^https?:\/\//.test(b.url), 'url'); need422(typeof b.secret === 'string' && b.secret !== '', 'secret');
      org.webhook = { url: b.url, secret: b.secret }; return ok(res, 200, { url: b.url });
    }
    if (m === 'GET') { need(user, 'settings'); return ok(res, 200, { url: org.webhook ? org.webhook.url : null }); }
  }

  // ---- credit notes
  if (path === '/api/credit-notes' && m === 'GET') return ok(res, 200, [...org.credits.values()]);
  if (path === '/api/credit-notes' && m === 'POST') {
    need(user, 'credit:w'); const b = await readBody(req); const inv = org.invoices.get(b.invoice_id); if (!inv) fail(404, 'not_found');
    need422(Number.isInteger(b.amount_cents) && b.amount_cents > 0, 'amount_cents');
    if (creditedOf(org, inv.id) + b.amount_cents > inv.total_ttc_cents) fail(422, 'exceeds_invoice_total');
    const cn = { id: uid(), number: nextNumber(org, 'cn', 'CN'), invoice_id: inv.id, amount_cents: b.amount_cents, reason: b.reason ?? null, created_at: now() };
    org.credits.set(cn.id, cn); refreshInvoice(org, inv); audit(org, user, 'create', 'credit_note', cn.id, null, cn); return ok(res, 201, cn);
  }
  if ((mm = path.match(/^\/api\/credit-notes\/([^/]+)$/)) && m === 'GET') { const c = org.credits.get(mm[1]); if (!c) fail(404, 'not_found'); return ok(res, 200, c); }

  fail(404, 'not_found');
}

http.createServer((req, res) => {
  route(req, res).catch((e) => {
    if (e instanceof HttpError) return ok(res, e.status, { error: e.code, message: e.message });
    console.error(e); return ok(res, 500, { error: 'internal_error', message: String(e) });
  });
}).listen(PORT, '0.0.0.0', () => console.log(`reference server on :${PORT}`));
