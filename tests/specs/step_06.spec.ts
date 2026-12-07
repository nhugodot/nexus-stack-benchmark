import { test, expect } from '@playwright/test';
import { call, newOrg, addUser, mkClient, mkProduct, mkQuote, acceptedQuote, mkInvoice, invoiceFixture, transition, legacyLogin } from '../helpers';
import { create6, migrationTests } from '../legacy';

const audit = async (o: any, q = '') => call('GET', `/api/audit-logs${q}`, { token: o.token });

test.describe('step06', () => {
  test('MIGRATION: pre-existing users became owners', async () => {
    const { l, token } = await legacyLogin();
    const me = await call('GET', '/api/auth/me', { token });
    expect(me.status).toBe(200);
    expect(me.body.user.role).toBe('owner');
    expect((await call('GET', '/api/audit-logs', { token })).status).toBe(200);
    expect((await call('GET', `/api/invoices/${l.invoice_id}`, { token })).body.paid_cents).toBe(l.paid_cents);
  });

  test('owner manages users', async () => {
    const o = await newOrg();
    const acc = await addUser(o, 'accountant');
    const sales = await addUser(o, 'sales');
    const list = await call('GET', '/api/users', { token: o.token });
    expect(list.status).toBe(200);
    expect(list.body.map((u: any) => u.role).sort()).toEqual(['accountant', 'owner', 'sales']);
    const me = await call('GET', '/api/auth/me', { token: sales.token });
    expect(me.body.user.role).toBe('sales');
    expect(me.body.organization.id).toBe(o.orgId);
    const dup = await call('POST', '/api/users', { token: o.token, body: { email: acc.email, password: 'Passw0rd!xyz', role: 'sales' } });
    expect(dup.status).toBe(409);
    expect((await call('POST', '/api/users', { token: o.token, body: { email: `x-${Date.now()}@example.test`, password: 'Passw0rd!xyz', role: 'admin' } })).status).toBe(422);
    for (const who of [acc, sales]) {
      expect((await call('POST', '/api/users', { token: who.token, body: { email: `y-${Date.now()}@example.test`, password: 'Passw0rd!xyz', role: 'sales' } })).status).toBe(403);
      expect((await call('GET', '/api/users', { token: who.token })).status).toBe(403);
    }
  });

  test('sales: can sell, cannot invoice, manage products, or read audit', async () => {
    const o = await newOrg();
    const sales = await addUser(o, 'sales');
    const product = await mkProduct(o);
    const client = await mkClient(sales); // clients: allowed
    expect(client.id).toBeTruthy();
    const quote = await mkQuote(sales, client.id, [{ product_id: product.id, quantity: 1 }]); // quotes: allowed
    expect((await transition(sales, quote.id, 'sent')).status).toBe(200);
    expect((await transition(sales, quote.id, 'accepted')).status).toBe(200);
    expect((await call('GET', '/api/products', { token: sales.token })).status).toBe(200);
    const mk = await call('POST', '/api/products', { token: sales.token, body: { name: 'nope', unit_price_cents: 1, vat_rate: 20 } });
    expect(mk.status).toBe(403);
    expect(mk.body.error).toBe('forbidden');
    expect((await call('PUT', `/api/products/${product.id}`, { token: sales.token, body: { name: 'x', unit_price_cents: 1, vat_rate: 20 } })).status).toBe(403);
    expect((await call('DELETE', `/api/products/${product.id}`, { token: sales.token })).status).toBe(403);
    expect((await mkInvoice(sales, { quote_id: quote.id })).status).toBe(403);
    expect((await mkInvoice(sales, {})).status).toBe(403); // role is checked before validation
    expect((await call('POST', '/api/stock-movements', { token: sales.token, body: { product_id: product.id, type: 'in', quantity: 1 } })).status).toBe(403);
    expect((await call('GET', '/api/audit-logs', { token: sales.token })).status).toBe(403);
    const inv = await mkInvoice(o, { quote_id: quote.id });
    expect(inv.status).toBe(201);
    expect((await call('POST', `/api/invoices/${inv.body.id}/payments`, { token: sales.token, body: { amount_cents: 1 } })).status).toBe(403);
    expect((await call('GET', `/api/invoices/${inv.body.id}`, { token: sales.token })).status).toBe(200);
  });

  test('accountant: can invoice and manage products, cannot sell', async () => {
    const o = await newOrg();
    const acc = await addUser(o, 'accountant');
    const client = await mkClient(o);
    const product = await mkProduct(acc); // products: allowed
    const quote = await acceptedQuote(o, client.id, [{ product_id: product.id, quantity: 1 }]);
    const inv = await mkInvoice(acc, { quote_id: quote.id });
    expect(inv.status).toBe(201);
    expect((await call('POST', `/api/invoices/${inv.body.id}/payments`, { token: acc.token, body: { amount_cents: 100 } })).status).toBe(201);
    expect((await call('GET', '/api/audit-logs', { token: acc.token })).status).toBe(200);
    const q = await call('POST', '/api/quotes', { token: acc.token, body: { client_id: client.id, lines: [{ product_id: product.id, quantity: 1 }] } });
    expect(q.status).toBe(403);
    const draft = await mkQuote(o, client.id, [{ product_id: product.id, quantity: 1 }]);
    expect((await transition(acc, draft.id, 'sent')).status).toBe(403);
    expect((await call('PUT', `/api/quotes/${draft.id}`, { token: acc.token, body: { lines: [{ product_id: product.id, quantity: 2 }] } })).status).toBe(403);
  });

  test('users of another organization see nothing and are never confused', async () => {
    const a = await newOrg();
    const b = await newOrg();
    const salesA = await addUser(a, 'sales');
    const c = await mkClient(a);
    expect((await call('GET', `/api/clients/${c.id}`, { token: salesA.token })).status).toBe(200);
    expect((await call('GET', `/api/clients/${c.id}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', '/api/users', { token: b.token })).body).toHaveLength(1);
  });

  test('audit log records create / update / delete with before and after', async () => {
    const o = await newOrg();
    const p = await mkProduct(o, { name: 'First' });
    await call('PUT', `/api/products/${p.id}`, { token: o.token, body: { name: 'Second', unit_price_cents: 500, vat_rate: 10 } });
    await call('DELETE', `/api/products/${p.id}`, { token: o.token });
    const r = await audit(o, `?entity_type=product&entity_id=${p.id}`);
    expect(r.status).toBe(200);
    const e = r.body as any[];
    expect(e.map((x) => x.action)).toEqual(['create', 'update', 'delete']);
    expect(e.every((x) => x.entity_type === 'product' && x.entity_id === p.id && x.actor_user_id === o.userId)).toBe(true);
    expect(e[0].before).toBeNull();
    expect(e[0].after.name).toBe('First');
    expect(e[1].before.name).toBe('First');
    expect(e[1].after.name).toBe('Second');
    expect(e[1].after.vat_rate).toBe(10);
    expect(e[2].before.name).toBe('Second');
    expect(e[2].after).toBeNull();
    for (const x of e) expect(Number.isNaN(Date.parse(x.created_at))).toBe(false);
  });

  test('audit log covers quotes, invoices, payments and users', async () => {
    const o = await newOrg();
    const f = await invoiceFixture(o); // client, product, quote (draft->sent->accepted), invoice
    await call('POST', `/api/invoices/${f.invoice.id}/payments`, { token: o.token, body: { amount_cents: 1000 } });
    const acc = await addUser(o, 'accountant');
    const all = (await audit(o)).body as any[];
    const q = all.filter((x) => x.entity_type === 'quote' && x.entity_id === f.quote.id);
    expect(q.map((x) => x.action)).toEqual(['create', 'transition', 'transition']);
    expect(q[1].before.status).toBe('draft');
    expect(q[1].after.status).toBe('sent');
    expect(q[2].after.status).toBe('accepted');
    const inv = all.filter((x) => x.entity_type === 'invoice' && x.entity_id === f.invoice.id);
    expect(inv.map((x) => x.action)).toEqual(['create', 'payment']);
    expect(inv[1].before.paid_cents).toBe(0);
    expect(inv[1].after.paid_cents).toBe(1000);
    expect(all.some((x) => x.entity_type === 'user' && x.entity_id === acc.userId && x.action === 'create')).toBe(true);
    // chronological order
    const ts = all.map((x) => Date.parse(x.created_at));
    expect([...ts].sort((a, b) => a - b)).toEqual(ts);
  });

  test('rejected actions leave no audit trace', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o);
    const q = await mkQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]);
    const before = ((await audit(o)).body as any[]).length;
    expect((await transition(o, q.id, 'accepted')).status).toBe(409);
    expect((await mkInvoice(o, { quote_id: q.id })).status).toBe(409);
    expect((await call('POST', '/api/clients', { token: o.token, body: { name: '' } })).status).toBe(422);
    expect(((await audit(o)).body as any[]).length).toBe(before);
  });

  test('audit log is append-only and tenant-scoped', async () => {
    const a = await newOrg();
    const b = await newOrg();
    await mkClient(a);
    const entries = (await audit(a)).body as any[];
    expect(entries.length).toBeGreaterThan(0);
    const id = entries[0].id;
    for (const [m, path] of [['PUT', `/api/audit-logs/${id}`], ['PATCH', `/api/audit-logs/${id}`], ['DELETE', `/api/audit-logs/${id}`], ['DELETE', '/api/audit-logs'], ['PUT', '/api/audit-logs'], ['POST', '/api/audit-logs']] as const) {
      const r = await call(m, path, { token: a.token, body: { action: 'tampered' } });
      expect(r.status, `${m} ${path}`).toBe(405);
    }
    const after = (await audit(a)).body as any[];
    expect(after).toEqual(entries);
    const aIds = new Set(entries.map((e) => e.id + e.created_at + e.entity_id));
    const bSees = ((await audit(b)).body as any[]).filter((e) => entries.some((x) => x.entity_id === e.entity_id));
    expect(bSees, 'tenant B must not see tenant A entries').toEqual([]);
    expect(aIds.size).toBeGreaterThan(0);
  });

  test('legacy dataset (written only while the app is at the step-6 version)', create6);
  migrationTests(test, 4, 5);
});
