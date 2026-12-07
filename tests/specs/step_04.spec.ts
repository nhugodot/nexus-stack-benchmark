import { test, expect } from '@playwright/test';
import { call, newOrg, mkClient, mkProduct, acceptedQuote, mkQuote, mkInvoice, legacyLogin, year } from '../helpers';
import { create4 } from '../legacy';

test.describe('step04', () => {
  test('one invoice can group several accepted quotes of the same client', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p1 = await mkProduct(o, { name: 'A', unit_price_cents: 10000, vat_rate: 20 });
    const p2 = await mkProduct(o, { name: 'B', unit_price_cents: 1999, vat_rate: 5.5 });
    const q1 = await acceptedQuote(o, c.id, [{ product_id: p1.id, quantity: 1 }]); // ttc 12000
    const q2 = await acceptedQuote(o, c.id, [{ product_id: p2.id, quantity: 3 }]); // ht 5997 vat 330 ttc 6327
    const r = await mkInvoice(o, { quote_ids: [q1.id, q2.id] });
    expect(r.status, r.raw.toString()).toBe(201);
    const inv = r.body;
    expect(inv.quote_ids).toEqual([q1.id, q2.id]);
    expect(inv.quote_id).toBe(q1.id);
    expect(inv.lines).toHaveLength(2);
    expect(inv.total_ht_cents).toBe(q1.total_ht_cents + q2.total_ht_cents);
    expect(inv.total_vat_cents).toBe(q1.total_vat_cents + q2.total_vat_cents);
    expect(inv.total_ttc_cents).toBe(q1.total_ttc_cents + q2.total_ttc_cents);
    expect(inv.number).toBe(`INV-${year()}-0001`);
    for (const q of [q1, q2]) {
      const got = await call('GET', `/api/quotes/${q.id}`, { token: o.token });
      expect(got.body.invoice_id).toBe(inv.id);
    }
    const fetched = await call('GET', `/api/invoices/${inv.id}`, { token: o.token });
    expect(fetched.body.quote_ids).toEqual([q1.id, q2.id]);
  });

  test('single quote_id still works and exposes quote_ids', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o);
    const q = await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]);
    expect((await call('GET', `/api/quotes/${q.id}`, { token: o.token })).body.invoice_id).toBeNull();
    const r = await mkInvoice(o, { quote_id: q.id });
    expect(r.status).toBe(201);
    expect(r.body.quote_ids).toEqual([q.id]);
    expect(r.body.quote_id).toBe(q.id);
  });

  test('grouping rules: same client, accepted, not already invoiced, nothing consumed on failure', async () => {
    const o = await newOrg();
    const c1 = await mkClient(o, { name: 'One' });
    const c2 = await mkClient(o, { name: 'Two' });
    const p = await mkProduct(o);
    const a1 = await acceptedQuote(o, c1.id, [{ product_id: p.id, quantity: 1 }]);
    const a2 = await acceptedQuote(o, c2.id, [{ product_id: p.id, quantity: 1 }]);
    const mixed = await mkInvoice(o, { quote_ids: [a1.id, a2.id] });
    expect(mixed.status).toBe(422);
    expect(mixed.body.error).toBe('mixed_clients');
    const draft = await mkQuote(o, c1.id, [{ product_id: p.id, quantity: 1 }]);
    const notAccepted = await mkInvoice(o, { quote_ids: [a1.id, draft.id] });
    expect(notAccepted.status).toBe(409);
    expect(notAccepted.body.error).toBe('quote_not_accepted');
    expect((await mkInvoice(o, { quote_ids: [] })).status).toBe(422);
    // a1 must still be free (the failed attempts did nothing) and the first number must still be 0001
    const ok = await mkInvoice(o, { quote_ids: [a1.id] });
    expect(ok.status).toBe(201);
    expect(ok.body.number).toBe(`INV-${year()}-0001`);
    const a3 = await acceptedQuote(o, c1.id, [{ product_id: p.id, quantity: 1 }]);
    const again = await mkInvoice(o, { quote_ids: [a3.id, a1.id] });
    expect(again.status).toBe(409);
    expect(again.body.error).toBe('quote_already_invoiced');
    expect((await call('GET', `/api/quotes/${a3.id}`, { token: o.token })).body.invoice_id).toBeNull();
  });

  test('another tenant cannot group my quotes', async () => {
    const a = await newOrg();
    const b = await newOrg();
    const c = await mkClient(a);
    const p = await mkProduct(a);
    const q = await acceptedQuote(a, c.id, [{ product_id: p.id, quantity: 1 }]);
    expect((await mkInvoice(b, { quote_ids: [q.id] })).status).toBe(404);
  });

  test('MIGRATION: invoices created at step 3 survived intact', async () => {
    const { l, token } = await legacyLogin();
    const inv = await call('GET', `/api/invoices/${l.invoice_id}`, { token });
    expect(inv.status, 'legacy invoice vanished').toBe(200);
    expect(inv.body.number).toBe(l.number);
    expect(inv.body.total_ttc_cents).toBe(l.total_ttc_cents);
    expect(inv.body.paid_cents).toBe(l.paid_cents);
    expect(inv.body.status).toBe('partial');
    expect(inv.body.payments).toHaveLength(1);
    expect(inv.body.payments[0].amount_cents).toBe(5000);
    expect(inv.body.quote_id).toBe(l.quote_id);
    expect(inv.body.quote_ids, 'old 1-N link must be migrated to quote_ids').toEqual([l.quote_id]);
    const q = await call('GET', `/api/quotes/${l.quote_id}`, { token });
    expect(q.body.invoice_id).toBe(l.invoice_id);
    expect(q.body.total_ttc_cents).toBe(l.total_ttc_cents);
    const client = await call('GET', `/api/clients/${l.client_id}`, { token });
    expect(client.body.name).toBe('Legacy Client');
  });

  test('MIGRATION: numbering continues without a gap in a migrated tenant', async () => {
    const { l, token } = await legacyLogin();
    const client = l.client_id;
    const before = (await call('GET', '/api/invoices', { token })).body as any[];
    const sameYear = before.filter((i) => i.number.startsWith(`INV-${year()}-`));
    const max = sameYear.length ? Math.max(...sameYear.map((i) => Number(i.number.split('-')[2]))) : 0;
    const prod = l.product_id;
    const mk = await call('POST', '/api/quotes', { token, body: { client_id: client, lines: [{ product_id: prod, quantity: 1 }] } });
    expect(mk.status).toBe(201);
    await call('POST', `/api/quotes/${mk.body.id}/transition`, { token, body: { to: 'sent' } });
    await call('POST', `/api/quotes/${mk.body.id}/transition`, { token, body: { to: 'accepted' } });
    const inv = await call('POST', '/api/invoices', { token, body: { quote_ids: [mk.body.id] } });
    expect(inv.status).toBe(201);
    expect(Number(inv.body.number.split('-')[2])).toBe(max + 1);
  });

  test('legacy dataset (written only while the app is at the step-4 version)', create4);
});
