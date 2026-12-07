import { test, expect } from '@playwright/test';
import { call, newOrg, mkClient, mkProduct, mkQuote, transition } from '../helpers';

// All clients here are French: step 8 changes VAT for EU clients, never for FR.
test.describe('step02', () => {
  test('products CRUD and validation', async () => {
    const o = await newOrg();
    const p = await mkProduct(o, { name: 'Tile', unit_price_cents: 7000, vat_rate: 5.5, sku: 'T-1' });
    expect(p.unit_price_cents).toBe(7000);
    expect(p.vat_rate).toBe(5.5);
    const upd = await call('PUT', `/api/products/${p.id}`, { token: o.token, body: { name: 'Tile XL', unit_price_cents: 7500, vat_rate: 10 } });
    expect(upd.status).toBe(200);
    expect(upd.body.name).toBe('Tile XL');
    expect(upd.body.vat_rate).toBe(10);
    expect((await call('GET', '/api/products', { token: o.token })).body.length).toBe(1);
    for (const body of [{ name: 'x', unit_price_cents: 100, vat_rate: 7 }, { name: 'x', unit_price_cents: -1, vat_rate: 20 }, { name: 'x', unit_price_cents: 10.5, vat_rate: 20 }, { unit_price_cents: 1, vat_rate: 20 }]) {
      expect((await call('POST', '/api/products', { token: o.token, body })).status, JSON.stringify(body)).toBe(422);
    }
    expect((await call('DELETE', `/api/products/${p.id}`, { token: o.token })).status).toBe(204);
    expect((await call('GET', `/api/products/${p.id}`, { token: o.token })).status).toBe(404);
  });

  test('quote computation: line discount then global discount then VAT', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o, { unit_price_cents: 10000, vat_rate: 20 });
    const q = await mkQuote(o, c.id, [{ product_id: p.id, quantity: 2, discount_pct: 10 }], 5);
    expect(q.status).toBe('draft');
    expect(q.lines).toHaveLength(1);
    expect(q.lines[0].total_ht_cents).toBe(17100);
    expect(q.lines[0].vat_cents).toBe(3420);
    expect(q.total_ht_cents).toBe(17100);
    expect(q.total_vat_cents).toBe(3420);
    expect(q.total_ttc_cents).toBe(20520);
  });

  test('quote with several lines and mixed VAT rates', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p1 = await mkProduct(o, { name: 'A', unit_price_cents: 10000, vat_rate: 20 });
    const p2 = await mkProduct(o, { name: 'B', unit_price_cents: 1999, vat_rate: 5.5 });
    const q = await mkQuote(o, c.id, [{ product_id: p1.id, quantity: 2, discount_pct: 10 }, { product_id: p2.id, quantity: 3 }], 5);
    expect(q.lines.map((l: any) => l.total_ht_cents)).toEqual([17100, 5697]);
    expect(q.lines.map((l: any) => l.vat_cents)).toEqual([3420, 313]);
    expect(q.total_ht_cents).toBe(22797);
    expect(q.total_vat_cents).toBe(3733);
    expect(q.total_ttc_cents).toBe(26530);
  });

  test('rounding is half up to the cent', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const tie = await mkProduct(o, { unit_price_cents: 1005, vat_rate: 10 }); // vat = 100.5 -> 101
    const q1 = await mkQuote(o, c.id, [{ product_id: tie.id, quantity: 1 }]);
    expect([q1.total_ht_cents, q1.total_vat_cents, q1.total_ttc_cents]).toEqual([1005, 101, 1106]);
    const half = await mkProduct(o, { unit_price_cents: 1001, vat_rate: 20 }); // 50% -> 500.5 -> 501 ; vat 100.2 -> 100
    const q2 = await mkQuote(o, c.id, [{ product_id: half.id, quantity: 1, discount_pct: 50 }]);
    expect([q2.total_ht_cents, q2.total_vat_cents, q2.total_ttc_cents]).toEqual([501, 100, 601]);
  });

  test('quote lines snapshot product price and VAT', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o, { name: 'Before', unit_price_cents: 1000, vat_rate: 20 });
    const q = await mkQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]);
    await call('PUT', `/api/products/${p.id}`, { token: o.token, body: { name: 'After', unit_price_cents: 9999, vat_rate: 10 } });
    const got = await call('GET', `/api/quotes/${q.id}`, { token: o.token });
    expect(got.body.lines[0].unit_price_cents).toBe(1000);
    expect(got.body.lines[0].vat_rate).toBe(20);
    expect(got.body.lines[0].name).toBe('Before');
    expect(got.body.total_ttc_cents).toBe(1200);
  });

  test('quote validation', async () => {
    const o = await newOrg();
    const other = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o);
    const foreignProduct = await mkProduct(other);
    const foreignClient = await mkClient(other);
    const post = (body: any) => call('POST', '/api/quotes', { token: o.token, body });
    expect((await post({ client_id: c.id, lines: [] })).status).toBe(422);
    expect((await post({ client_id: c.id, lines: [{ product_id: p.id, quantity: 0 }] })).status).toBe(422);
    expect((await post({ client_id: c.id, lines: [{ product_id: p.id, quantity: 1, discount_pct: 101 }] })).status).toBe(422);
    expect((await post({ client_id: c.id, global_discount_pct: -1, lines: [{ product_id: p.id, quantity: 1 }] })).status).toBe(422);
    const fp = await post({ client_id: c.id, lines: [{ product_id: foreignProduct.id, quantity: 1 }] });
    expect(fp.status).toBe(422);
    expect(fp.body.error).toBe('unknown_product');
    const fc = await post({ client_id: foreignClient.id, lines: [{ product_id: p.id, quantity: 1 }] });
    expect(fc.status).toBe(422);
    expect(fc.body.error).toBe('unknown_client');
  });

  test('quote state machine', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o);
    const q = await mkQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]);
    const bad1 = await transition(o, q.id, 'accepted');
    expect(bad1.status).toBe(409);
    expect(bad1.body.error).toBe('invalid_transition');
    expect((await transition(o, q.id, 'bogus')).status).toBe(422);
    const sent = await transition(o, q.id, 'sent');
    expect(sent.status).toBe(200);
    expect(sent.body.status).toBe('sent');
    expect((await transition(o, q.id, 'sent')).status).toBe(409);
    expect((await transition(o, q.id, 'accepted')).body.status).toBe('accepted');
    expect((await transition(o, q.id, 'rejected')).status).toBe(409);
    const q2 = await mkQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]);
    await transition(o, q2.id, 'sent');
    expect((await transition(o, q2.id, 'rejected')).body.status).toBe('rejected');
    expect((await transition(o, q2.id, 'accepted')).status).toBe(409);
  });

  test('quotes are editable only while draft', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o, { unit_price_cents: 1000, vat_rate: 20 });
    const q = await mkQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]);
    const upd = await call('PUT', `/api/quotes/${q.id}`, { token: o.token, body: { global_discount_pct: 10, lines: [{ product_id: p.id, quantity: 3 }] } });
    expect(upd.status).toBe(200);
    expect(upd.body.total_ht_cents).toBe(2700);
    expect(upd.body.total_ttc_cents).toBe(3240);
    await transition(o, q.id, 'sent');
    const locked = await call('PUT', `/api/quotes/${q.id}`, { token: o.token, body: { lines: [{ product_id: p.id, quantity: 1 }] } });
    expect(locked.status).toBe(409);
    expect(locked.body.error).toBe('not_editable');
  });

  test('list filter and tenant isolation on quotes', async () => {
    const a = await newOrg();
    const b = await newOrg();
    const c = await mkClient(a);
    const p = await mkProduct(a);
    const q1 = await mkQuote(a, c.id, [{ product_id: p.id, quantity: 1 }]);
    const q2 = await mkQuote(a, c.id, [{ product_id: p.id, quantity: 2 }]);
    await transition(a, q2.id, 'sent');
    const sent = await call('GET', '/api/quotes?status=sent', { token: a.token });
    expect(sent.body.map((x: any) => x.id)).toEqual([q2.id]);
    expect((await call('GET', '/api/quotes', { token: a.token })).body).toHaveLength(2);
    expect((await call('GET', `/api/quotes/${q1.id}`, { token: b.token })).status).toBe(404);
    expect((await transition(b, q1.id, 'sent')).status).toBe(404);
    expect((await call('GET', '/api/quotes', { token: b.token })).body).toEqual([]);
  });
});
