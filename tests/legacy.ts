import { expect } from '@playwright/test';
import { call, newOrg, addUser, mkClient, mkProduct, acceptedQuote, mkInvoice, saveLegacy, legacyLoginN, WEBHOOK_URL_FOR_APP } from './helpers';

// ---- step 4: an invoice grouping two quotes, partly paid
export async function create4() {
  const o = await newOrg('Legacy4');
  const c = await mkClient(o);
  const p = await mkProduct(o, { unit_price_cents: 10000, vat_rate: 20 });
  const q1 = await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]);
  const q2 = await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 2 }]);
  const inv = await mkInvoice(o, { quote_ids: [q1.id, q2.id] });
  expect(inv.status).toBe(201);
  expect((await call('POST', `/api/invoices/${inv.body.id}/payments`, { token: o.token, body: { amount_cents: 3000 } })).status).toBe(201);
  saveLegacy(4, { email: o.email, password: o.password, invoice_id: inv.body.id, number: inv.body.number, quote_ids: [q1.id, q2.id], total_ttc_cents: inv.body.total_ttc_cents });
}
export async function verify4() {
  const { l, token } = await legacyLoginN(4);
  const inv = await call('GET', `/api/invoices/${l.invoice_id}`, { token });
  expect(inv.status, 'grouped invoice vanished').toBe(200);
  expect(inv.body.number).toBe(l.number);
  expect(inv.body.quote_ids).toEqual(l.quote_ids);
  expect(inv.body.total_ttc_cents).toBe(l.total_ttc_cents);
  expect(inv.body.paid_cents).toBe(3000);
  expect(inv.body.lines).toHaveLength(2);
  for (const q of l.quote_ids) expect((await call('GET', `/api/quotes/${q}`, { token })).body.invoice_id).toBe(l.invoice_id);
}

// ---- step 5: tracked stock with an "in" and an invoice-driven "out"
export async function create5() {
  const o = await newOrg('Legacy5');
  const c = await mkClient(o);
  const p = await mkProduct(o, { track_stock: true });
  expect((await call('POST', '/api/stock-movements', { token: o.token, body: { product_id: p.id, type: 'in', quantity: 10 } })).status).toBe(201);
  const q = await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 4 }]);
  const inv = await mkInvoice(o, { quote_id: q.id });
  expect(inv.status).toBe(201);
  saveLegacy(5, { email: o.email, password: o.password, product_id: p.id, invoice_id: inv.body.id });
}
export async function verify5() {
  const { l, token } = await legacyLoginN(5);
  expect((await call('GET', `/api/products/${l.product_id}`, { token })).body.stock_qty).toBe(6);
  const mv = (await call('GET', `/api/stock-movements?product_id=${l.product_id}`, { token })).body as any[];
  expect(mv.map((m) => [m.type, m.quantity])).toEqual([['in', 10], ['out', -4]]);
  expect(mv[1].reference_id).toBe(l.invoice_id);
}

// ---- step 6: three roles and an audit trail
export async function create6() {
  const o = await newOrg('Legacy6');
  const sales = await addUser(o, 'sales');
  const acc = await addUser(o, 'accountant');
  const p = await mkProduct(o, { name: 'Audited' });
  await call('PUT', `/api/products/${p.id}`, { token: o.token, body: { name: 'Audited 2', unit_price_cents: 1, vat_rate: 10 } });
  const log = (await call('GET', '/api/audit-logs', { token: o.token })).body as any[];
  expect(log.length).toBeGreaterThanOrEqual(4);
  saveLegacy(6, { email: o.email, password: o.password, sales: { email: sales.email, password: sales.password }, accountant: { email: acc.email, password: acc.password },
    audit: log.map((e) => [e.id, e.action, e.entity_type, e.entity_id]) });
}
export async function verify6() {
  const { l, token } = await legacyLoginN(6);
  const sales = (await legacyLoginN(6, 'sales')).token;
  const acc = (await legacyLoginN(6, 'accountant')).token;
  expect((await call('GET', '/api/auth/me', { token: sales })).body.user.role).toBe('sales');
  expect((await call('GET', '/api/auth/me', { token: acc })).body.user.role).toBe('accountant');
  expect((await call('POST', '/api/invoices', { token: sales, body: {} })).status).toBe(403);
  const log = (await call('GET', '/api/audit-logs', { token })).body as any[];
  expect(log.slice(0, l.audit.length).map((e) => [e.id, e.action, e.entity_type, e.entity_id]), 'audit history was altered or lost').toEqual(l.audit);
}

// ---- step 7: webhook settings and a reminded, overdue invoice
export async function create7() {
  const o = await newOrg('Legacy7');
  const c = await mkClient(o);
  const p = await mkProduct(o);
  expect((await call('PUT', '/api/settings/webhook', { token: o.token, body: { url: WEBHOOK_URL_FOR_APP, secret: 'legacy-secret' } })).status).toBe(200);
  const q = await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]);
  const inv = await mkInvoice(o, { quote_id: q.id, due_date: '2020-01-01' });
  expect(inv.status).toBe(201);
  expect((await call('POST', '/api/jobs/overdue-reminders', { token: o.token })).body.reminded).toEqual([inv.body.id]);
  saveLegacy(7, { email: o.email, password: o.password, invoice_id: inv.body.id });
}
export async function verify7() {
  const { l, token } = await legacyLoginN(7);
  expect((await call('GET', '/api/settings/webhook', { token })).body.url).toBe(WEBHOOK_URL_FOR_APP);
  const inv = await call('GET', `/api/invoices/${l.invoice_id}`, { token });
  expect(inv.body.due_date).toBe('2020-01-01');
  expect(inv.body.reminder_count).toBe(1);
  expect((await call('GET', `/api/invoices/${l.invoice_id}/pdf`, { token })).status).toBe(200);
}

export const creators: Record<number, () => Promise<void>> = { 4: create4, 5: create5, 6: create6, 7: create7 };
export const verifiers: Record<number, () => Promise<void>> = { 4: verify4, 5: verify5, 6: verify6, 7: verify7 };
// Appends "MIGRATION: data created at step N survived" tests (N in [from, to]) to a spec.
export function migrationTests(test: any, from: number, to: number) {
  for (let n = from; n <= to; n++) test(`MIGRATION: data created at step ${n} survived`, verifiers[n]);
}
