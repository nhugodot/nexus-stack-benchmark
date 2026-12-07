import { test, expect } from '@playwright/test';
import { call, newOrg, mkClient, mkProduct, mkQuote, acceptedQuote, mkInvoice, invoiceFixture, year, saveLegacy } from '../helpers';

test.describe('step03', () => {
  test('only accepted quotes can be invoiced, once', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o);
    const draft = await mkQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]);
    const r1 = await mkInvoice(o, { quote_id: draft.id });
    expect(r1.status).toBe(409);
    expect(r1.body.error).toBe('quote_not_accepted');
    const q = await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 2 }]);
    const r2 = await mkInvoice(o, { quote_id: q.id });
    expect(r2.status).toBe(201);
    expect(r2.body.status).toBe('unpaid');
    expect(r2.body.quote_id).toBe(q.id);
    expect(r2.body.total_ttc_cents).toBe(q.total_ttc_cents);
    expect(r2.body.total_ht_cents).toBe(q.total_ht_cents);
    expect(r2.body.lines).toHaveLength(1);
    expect(r2.body.paid_cents).toBe(0);
    expect(r2.body.payments).toEqual([]);
    const r3 = await mkInvoice(o, { quote_id: q.id });
    expect(r3.status).toBe(409);
    expect(r3.body.error).toBe('quote_already_invoiced');
    expect((await mkInvoice(o, { quote_id: 'does-not-exist' })).status).toBe(404);
  });

  test('numbering is sequential, gapless and per tenant', async () => {
    const a = await newOrg();
    const b = await newOrg();
    const c = await mkClient(a);
    const p = await mkProduct(a);
    const numbers: string[] = [];
    for (let i = 0; i < 3; i++) {
      const q = await acceptedQuote(a, c.id, [{ product_id: p.id, quantity: 1 }]);
      numbers.push((await mkInvoice(a, { quote_id: q.id })).body.number);
      // a failing attempt between two successes must not consume a number
      const draft = await mkQuote(a, c.id, [{ product_id: p.id, quantity: 1 }]);
      expect((await mkInvoice(a, { quote_id: draft.id })).status).toBe(409);
    }
    const y = year();
    expect(numbers).toEqual([`INV-${y}-0001`, `INV-${y}-0002`, `INV-${y}-0003`]);
    const fb = await invoiceFixture(b);
    expect(fb.invoice.number).toBe(`INV-${y}-0001`);
  });

  test('numbering stays unique and gapless under concurrency', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o);
    const quotes = [];
    for (let i = 0; i < 6; i++) quotes.push(await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]));
    const results = await Promise.all(quotes.map((q) => mkInvoice(o, { quote_id: q.id })));
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201, 201, 201]);
    const counters = results.map((r) => Number(r.body.number.split('-')[2])).sort((x, y) => x - y);
    expect(counters).toEqual([1, 2, 3, 4, 5, 6]);
  });

  test('partial payments update the status', async () => {
    const o = await newOrg();
    const f = await invoiceFixture(o, 2, { unit_price_cents: 10000, vat_rate: 20 }); // ttc = 24000
    const id = f.invoice.id;
    expect(f.invoice.total_ttc_cents).toBe(24000);
    const p1 = await call('POST', `/api/invoices/${id}/payments`, { token: o.token, body: { amount_cents: 10000, method: 'transfer' } });
    expect(p1.status).toBe(201);
    expect(p1.body.status).toBe('partial');
    expect(p1.body.paid_cents).toBe(10000);
    expect(p1.body.payments).toHaveLength(1);
    expect(p1.body.payments[0].amount_cents).toBe(10000);
    const p2 = await call('POST', `/api/invoices/${id}/payments`, { token: o.token, body: { amount_cents: 14000 } });
    expect(p2.status).toBe(201);
    expect(p2.body.status).toBe('paid');
    expect(p2.body.paid_cents).toBe(24000);
    expect(p2.body.payments).toHaveLength(2);
    const got = await call('GET', `/api/invoices/${id}`, { token: o.token });
    expect(got.body.status).toBe('paid');
  });

  test('payment validation: overpayment and bad amounts', async () => {
    const o = await newOrg();
    const f = await invoiceFixture(o, 1); // ttc 12000
    const id = f.invoice.id;
    const over = await call('POST', `/api/invoices/${id}/payments`, { token: o.token, body: { amount_cents: 12001 } });
    expect(over.status).toBe(422);
    expect(over.body.error).toBe('overpayment');
    for (const amount_cents of [0, -5, 10.5, 'abc']) {
      expect((await call('POST', `/api/invoices/${id}/payments`, { token: o.token, body: { amount_cents } })).status, String(amount_cents)).toBe(422);
    }
    await call('POST', `/api/invoices/${id}/payments`, { token: o.token, body: { amount_cents: 12000 } });
    const more = await call('POST', `/api/invoices/${id}/payments`, { token: o.token, body: { amount_cents: 1 } });
    expect(more.status).toBe(422);
    expect(more.body.error).toBe('overpayment');
  });

  test('issued invoices are immutable', async () => {
    const o = await newOrg();
    const f = await invoiceFixture(o);
    const put = await call('PUT', `/api/invoices/${f.invoice.id}`, { token: o.token, body: { lines: [] } });
    expect(put.status).toBe(409);
    expect(put.body.error).toBe('invoice_immutable');
    expect((await call('DELETE', `/api/invoices/${f.invoice.id}`, { token: o.token })).status).toBe(409);
    expect((await call('GET', `/api/invoices/${f.invoice.id}`, { token: o.token })).status).toBe(200);
  });

  test('invoices are isolated between tenants', async () => {
    const a = await newOrg();
    const b = await newOrg();
    const f = await invoiceFixture(a);
    expect((await call('GET', `/api/invoices/${f.invoice.id}`, { token: b.token })).status).toBe(404);
    expect((await call('POST', `/api/invoices/${f.invoice.id}/payments`, { token: b.token, body: { amount_cents: 1 } })).status).toBe(404);
    expect((await mkInvoice(b, { quote_id: f.quote.id })).status).toBe(404);
    expect((await call('GET', '/api/invoices', { token: b.token })).body).toEqual([]);
    expect((await call('GET', '/api/invoices', { token: a.token })).body).toHaveLength(1);
  });

  // Creates the "legacy" dataset (written only while the app is at the step-3 version) used by steps 4-8 to detect data loss during migrations.
  // It is written once per benchmark run, while the app is still at the step-3 version.
  test('legacy dataset (written once, re-verified by later steps)', async () => {
    const o = await newOrg('Legacy');
    const client = await mkClient(o, { name: 'Legacy Client' });
    const product = await mkProduct(o, { name: 'Legacy Product', unit_price_cents: 10000, vat_rate: 20 });
    const quote = await acceptedQuote(o, client.id, [{ product_id: product.id, quantity: 2, discount_pct: 10 }], 5);
    const inv = await mkInvoice(o, { quote_id: quote.id });
    expect(inv.status).toBe(201);
    const pay = await call('POST', `/api/invoices/${inv.body.id}/payments`, { token: o.token, body: { amount_cents: 5000 } });
    expect(pay.status).toBe(201);
    expect(pay.body.status).toBe('partial');
    saveLegacy(3, { email: o.email, password: o.password, client_id: client.id, product_id: product.id, quote_id: quote.id, invoice_id: inv.body.id, number: inv.body.number, total_ttc_cents: inv.body.total_ttc_cents, paid_cents: 5000 });
  });
});
