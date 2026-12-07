import { createHmac } from 'node:crypto';
import type { Server } from 'node:http';
import { test, expect } from '@playwright/test';
import { call, newOrg, addUser, invoiceFixture, mkInvoice, mkClient, mkProduct, acceptedQuote, legacyLogin, startReceiver, closeReceiver, waitFor, sleep, WEBHOOK_URL_FOR_APP, type Hook } from '../helpers';
import { create7, migrationTests } from '../legacy';

const pay = (o: any, id: string, amount_cents: number) => call('POST', `/api/invoices/${id}/payments`, { token: o.token, body: { amount_cents } });
const dateOf = (iso: string, plusDays = 0) => new Date(Date.parse(iso) + plusDays * 86400000).toISOString().slice(0, 10);

test.describe('step07', () => {
  let server: Server;
  let hooks: Hook[];
  // the receiver replies after 4 s: a synchronous webhook would make the payment request slow
  test.beforeAll(async () => { ({ server, hooks } = await startReceiver(4000)); });
  test.afterAll(async () => { await closeReceiver(server); });

  test('MIGRATION: old invoices got a due date and still work', async () => {
    const { l, token } = await legacyLogin();
    const inv = await call('GET', `/api/invoices/${l.invoice_id}`, { token });
    expect(inv.body.due_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect([dateOf(inv.body.issued_at, 30), dateOf(inv.body.issued_at, 29), dateOf(inv.body.issued_at, 31)]).toContain(inv.body.due_date);
    expect(inv.body.paid_cents).toBe(l.paid_cents);
    expect(inv.body.number).toBe(l.number);
    expect(inv.body.reminder_count).toBe(0);
  });

  test('due date: default, explicit and invalid', async () => {
    const o = await newOrg();
    const f = await invoiceFixture(o);
    expect([dateOf(f.invoice.issued_at, 30), dateOf(f.invoice.issued_at, 29), dateOf(f.invoice.issued_at, 31)]).toContain(f.invoice.due_date);
    const q = await acceptedQuote(o, f.client.id, [{ product_id: f.product.id, quantity: 1 }]);
    const r = await mkInvoice(o, { quote_id: q.id, due_date: '2031-05-17' });
    expect(r.status).toBe(201);
    expect(r.body.due_date).toBe('2031-05-17');
    const q2 = await acceptedQuote(o, f.client.id, [{ product_id: f.product.id, quantity: 1 }]);
    for (const due_date of ['17/05/2031', 'soon', 20310517]) {
      expect((await mkInvoice(o, { quote_id: q2.id, due_date })).status, String(due_date)).toBe(422);
    }
    expect((await mkInvoice(o, { quote_id: q2.id })).status).toBe(201); // q2 was not consumed by the failures
  });

  test('invoice PDF download', async () => {
    const o = await newOrg();
    const other = await newOrg();
    const f = await invoiceFixture(o);
    const r = await call('GET', `/api/invoices/${f.invoice.id}/pdf`, { token: o.token });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type') ?? '').toMatch(/^application\/pdf/);
    expect(r.raw.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(r.raw.length).toBeGreaterThan(200);
    const sales = await addUser(o, 'sales');
    expect((await call('GET', `/api/invoices/${f.invoice.id}/pdf`, { token: sales.token })).status).toBe(200);
    expect((await call('GET', `/api/invoices/${f.invoice.id}/pdf`, { token: other.token })).status).toBe(404);
    expect((await call('GET', `/api/invoices/${f.invoice.id}/pdf`)).status).toBe(401);
  });

  test('overdue reminders select only unpaid/partial invoices past their due date', async () => {
    const o = await newOrg();
    const other = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o, { unit_price_cents: 10000, vat_rate: 20 });
    const make = async (due_date: string) => {
      const r = await mkInvoice(o, { quote_id: (await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 1 }])).id, due_date });
      expect(r.status, `any valid due date (even in the past) must be accepted: ${r.raw.toString()}`).toBe(201);
      return r.body;
    };
    const overdue = await make('2020-01-01');
    const partial = await make('2020-02-01');
    const paid = await make('2020-03-01');
    const future = await make('2999-01-01');
    await pay(o, partial.id, 100);
    await pay(o, paid.id, 12000);
    const foreign = await invoiceFixture(other);
    await call('POST', '/api/jobs/overdue-reminders', { token: other.token }); // other tenant's run must not touch o
    const r = await call('POST', '/api/jobs/overdue-reminders', { token: o.token });
    expect(r.status).toBe(200);
    expect([...r.body.reminded].sort()).toEqual([overdue.id, partial.id].sort());
    const got = await call('GET', `/api/invoices/${overdue.id}`, { token: o.token });
    expect(got.body.reminder_count).toBe(1);
    expect(got.body.last_reminded_at).toBeTruthy();
    expect((await call('GET', `/api/invoices/${paid.id}`, { token: o.token })).body.reminder_count).toBe(0);
    expect((await call('GET', `/api/invoices/${future.id}`, { token: o.token })).body.reminder_count).toBe(0);
    expect((await call('GET', `/api/invoices/${foreign.invoice.id}`, { token: other.token })).body.reminder_count).toBe(0);
    const sales = await addUser(o, 'sales');
    expect((await call('POST', '/api/jobs/overdue-reminders', { token: sales.token })).status).toBe(403);
    const acc = await addUser(o, 'accountant');
    expect((await call('POST', '/api/jobs/overdue-reminders', { token: acc.token })).status).toBe(200);
  });

  test('webhook settings: validation and permissions', async () => {
    const o = await newOrg();
    const acc = await addUser(o, 'accountant');
    expect((await call('PUT', '/api/settings/webhook', { token: acc.token, body: { url: WEBHOOK_URL_FOR_APP, secret: 's' } })).status).toBe(403);
    expect((await call('PUT', '/api/settings/webhook', { token: o.token, body: { url: 'ftp://nope', secret: 's' } })).status).toBe(422);
    const ok = await call('PUT', '/api/settings/webhook', { token: o.token, body: { url: WEBHOOK_URL_FOR_APP, secret: 'topsecret' } });
    expect(ok.status).toBe(200);
    const got = await call('GET', '/api/settings/webhook', { token: o.token });
    expect(got.status).toBe(200);
    expect(got.body.url).toBe(WEBHOOK_URL_FOR_APP);
    expect(JSON.stringify(got.body)).not.toContain('topsecret');
  });

  test('signed webhook fires once, only when the invoice becomes paid', async () => {
    const o = await newOrg();
    const secret = `secret-${Math.random()}`;
    await call('PUT', '/api/settings/webhook', { token: o.token, body: { url: WEBHOOK_URL_FOR_APP, secret } });
    const f = await invoiceFixture(o, 1); // ttc 12000
    const id = f.invoice.id;
    const mine = () => hooks.filter((h) => { try { return JSON.parse(h.raw).invoice?.id === id; } catch { return false; } });
    const p1 = await pay(o, id, 5000);
    expect(p1.status).toBe(201);
    await sleep(1500);
    expect(mine(), 'partial payment must not fire the webhook').toHaveLength(0);
    const t1 = Date.now();
    const p2 = await pay(o, id, 7000);
    expect(p2.status).toBe(201);
    expect(Date.now() - t1, 'the payment request must not wait for the (slow) webhook receiver').toBeLessThan(3000);
    const hook = await waitFor(() => mine()[0], 10_000);
    expect(hook, 'webhook not received within 10 s').toBeTruthy();
    await sleep(1500);
    expect(mine(), 'exactly one webhook per invoice').toHaveLength(1);
    const body = JSON.parse(hook!.raw);
    expect(body.event).toBe('invoice.paid');
    expect(body.invoice.number).toBe(f.invoice.number);
    expect(body.invoice.status).toBe('paid');
    expect(String(hook!.headers['content-type'])).toContain('application/json');
    const expected = createHmac('sha256', secret).update(hook!.raw).digest('hex');
    expect(String(hook!.headers['x-webhook-signature']).toLowerCase()).toBe(expected);
  });

  test('organizations without a webhook send nothing', async () => {
    const o = await newOrg();
    const f = await invoiceFixture(o, 1);
    await pay(o, f.invoice.id, 12000);
    await sleep(2000);
    expect(hooks.filter((h) => h.raw.includes(f.invoice.id))).toHaveLength(0);
  });

  test('legacy dataset (written only while the app is at the step-7 version)', create7);
  migrationTests(test, 4, 6);
});
