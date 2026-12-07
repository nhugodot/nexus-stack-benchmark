import { test, expect } from '@playwright/test';
import { call, newOrg, addUser, mkClient, mkProduct, mkQuote, acceptedQuote, mkInvoice, invoiceFixture, legacyLogin, year } from '../helpers';
import { migrationTests } from '../legacy';

const credit = (o: any, invoice_id: string, amount_cents: number, reason = 'test') => call('POST', '/api/credit-notes', { token: o.token, body: { invoice_id, amount_cents, reason } });

test.describe('step08', () => {
  test('MIGRATION: legacy invoices are untouched by credit notes', async () => {
    const { l, token } = await legacyLogin();
    const inv = await call('GET', `/api/invoices/${l.invoice_id}`, { token });
    expect(inv.body.credited_cents).toBe(0);
    expect(inv.body.status).toBe('partial');
    expect(inv.body.total_ttc_cents).toBe(l.total_ttc_cents);
  });

  test('partial credit note: numbering, totals, status unchanged', async () => {
    const o = await newOrg();
    const f = await invoiceFixture(o, 1); // ttc 12000
    const c1 = await credit(o, f.invoice.id, 2000, 'damaged goods');
    expect(c1.status, c1.raw.toString()).toBe(201);
    expect(c1.body.number).toBe(`CN-${year()}-0001`);
    expect(c1.body.invoice_id).toBe(f.invoice.id);
    expect(c1.body.amount_cents).toBe(2000);
    expect(c1.body.reason).toBe('damaged goods');
    const c2 = await credit(o, f.invoice.id, 3000);
    expect(c2.body.number).toBe(`CN-${year()}-0002`);
    const inv = await call('GET', `/api/invoices/${f.invoice.id}`, { token: o.token });
    expect(inv.body.credited_cents).toBe(5000);
    expect(inv.body.status).toBe('unpaid');
    expect(inv.body.number).toBe(f.invoice.number); // invoice numbering is independent
    expect((await call('GET', `/api/credit-notes/${c1.body.id}`, { token: o.token })).body.number).toBe(`CN-${year()}-0001`);
    expect((await call('GET', '/api/credit-notes', { token: o.token })).body).toHaveLength(2);
  });

  test('credit note limits and validation', async () => {
    const o = await newOrg();
    const f = await invoiceFixture(o, 1); // 12000
    await credit(o, f.invoice.id, 7000);
    const over = await credit(o, f.invoice.id, 5001);
    expect(over.status).toBe(422);
    expect(over.body.error).toBe('exceeds_invoice_total');
    for (const amount of [0, -1, 1.5]) expect((await credit(o, f.invoice.id, amount)).status, String(amount)).toBe(422);
    expect((await credit(o, 'no-such-invoice', 100)).status).toBe(404);
    // the failed attempts consumed no number
    const ok = await credit(o, f.invoice.id, 5000);
    expect(ok.status).toBe(201);
    expect(ok.body.number).toBe(`CN-${year()}-0002`);
  });

  test('full credit marks the invoice credited; works on paid invoices too', async () => {
    const o = await newOrg();
    const f = await invoiceFixture(o, 1);
    await call('POST', `/api/invoices/${f.invoice.id}/payments`, { token: o.token, body: { amount_cents: 12000 } });
    expect((await credit(o, f.invoice.id, 12000)).status).toBe(201);
    const inv = await call('GET', `/api/invoices/${f.invoice.id}`, { token: o.token });
    expect(inv.body.credited_cents).toBe(12000);
    expect(inv.body.status).toBe('credited');
  });

  test('credit notes: roles, tenancy and audit', async () => {
    const o = await newOrg();
    const other = await newOrg();
    const sales = await addUser(o, 'sales');
    const acc = await addUser(o, 'accountant');
    const f = await invoiceFixture(o, 1);
    expect((await credit(sales, f.invoice.id, 100)).status).toBe(403);
    const byAcc = await credit(acc, f.invoice.id, 100);
    expect(byAcc.status).toBe(201);
    expect((await credit(other, f.invoice.id, 100)).status).toBe(404);
    expect((await call('GET', `/api/credit-notes/${byAcc.body.id}`, { token: other.token })).status).toBe(404);
    expect((await call('GET', '/api/credit-notes', { token: other.token })).body).toEqual([]);
    const log = (await call('GET', `/api/audit-logs?entity_type=credit_note&entity_id=${byAcc.body.id}`, { token: o.token })).body as any[];
    expect(log).toHaveLength(1);
    expect(log[0].action).toBe('create');
    expect(log[0].actor_user_id).toBe(acc.userId);
  });

  test('reverse charge: EU client (not FR) with a VAT number pays 0 % VAT', async () => {
    const o = await newOrg();
    const de = await mkClient(o, { name: 'Berlin GmbH', country: 'DE', vat_number: 'DE123456789' });
    const p1 = await mkProduct(o, { name: 'A', unit_price_cents: 10000, vat_rate: 20 });
    const p2 = await mkProduct(o, { name: 'B', unit_price_cents: 1999, vat_rate: 5.5 });
    const q = await mkQuote(o, de.id, [{ product_id: p1.id, quantity: 2, discount_pct: 10 }, { product_id: p2.id, quantity: 3 }], 5);
    expect(q.vat_exempt).toBe(true);
    expect(q.lines.map((l: any) => l.vat_rate)).toEqual([0, 0]);
    expect(q.lines.map((l: any) => l.vat_cents)).toEqual([0, 0]);
    expect(q.lines.map((l: any) => l.total_ht_cents)).toEqual([17100, 5697]); // discounts unchanged
    expect(q.total_vat_cents).toBe(0);
    expect(q.total_ttc_cents).toBe(22797);
    expect(q.total_ttc_cents).toBe(q.total_ht_cents);
    for (const country of ['IE', 'ES', 'SE']) {
      const c = await mkClient(o, { country, vat_number: `${country}999` });
      expect((await mkQuote(o, c.id, [{ product_id: p1.id, quantity: 1 }])).total_vat_cents, country).toBe(0);
    }
    const accepted = await acceptedQuote(o, de.id, [{ product_id: p1.id, quantity: 1 }]);
    const inv = await mkInvoice(o, { quote_id: accepted.id });
    expect(inv.status).toBe(201);
    expect(inv.body.vat_exempt).toBe(true);
    expect(inv.body.total_vat_cents).toBe(0);
    expect(inv.body.total_ttc_cents).toBe(10000);
  });

  test('reverse charge does not apply to FR, non-EU, or clients without a VAT number', async () => {
    const o = await newOrg();
    const p = await mkProduct(o, { unit_price_cents: 10000, vat_rate: 20 });
    const cases: Array<[string, Record<string, unknown>]> = [
      ['FR with VAT number', { country: 'FR', vat_number: 'FR123' }],
      ['DE without VAT number (null)', { country: 'DE', vat_number: null }],
      ['DE without VAT number (empty)', { country: 'DE', vat_number: '' }],
      ['DE with blank VAT number', { country: 'DE', vat_number: '   ' }],
      ['US with VAT-like number', { country: 'US', vat_number: 'US123' }],
      ['GB (not in the EU)', { country: 'GB', vat_number: 'GB123' }],
    ];
    for (const [label, over] of cases) {
      const c = await mkClient(o, over);
      const q = await mkQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]);
      expect(q.vat_exempt, label).toBe(false);
      expect(q.total_vat_cents, label).toBe(2000);
      expect(q.total_ttc_cents, label).toBe(12000);
    }
  });

  test('existing quotes are not recomputed; draft updates use the current client', async () => {
    const o = await newOrg();
    const p = await mkProduct(o, { unit_price_cents: 10000, vat_rate: 20 });
    const c = await mkClient(o, { country: 'FR', vat_number: 'FR1' });
    const normal = await mkQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]);
    expect(normal.total_ttc_cents).toBe(12000);
    await call('PUT', `/api/clients/${c.id}`, { token: o.token, body: { name: 'ACME', email: 'a@b.test', country: 'DE', vat_number: 'DE777' } });
    expect((await call('GET', `/api/quotes/${normal.id}`, { token: o.token })).body.total_ttc_cents).toBe(12000); // stored quote untouched
    const upd = await call('PUT', `/api/quotes/${normal.id}`, { token: o.token, body: { lines: [{ product_id: p.id, quantity: 1 }] } });
    expect(upd.status).toBe(200);
    expect(upd.body.total_ttc_cents).toBe(10000); // draft update applies the new rule
    expect(upd.body.vat_exempt).toBe(true);
  });

  migrationTests(test, 4, 7);
});
