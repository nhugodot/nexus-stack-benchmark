import { test, expect } from '@playwright/test';
import { call, newOrg, mkClient, mkProduct, acceptedQuote, mkInvoice, legacyLogin, year } from '../helpers';
import { create5, migrationTests } from '../legacy';

const mv = (o: any, body: any) => call('POST', '/api/stock-movements', { token: o.token, body });
const stock = async (o: any, pid: string) => (await call('GET', `/api/products/${pid}`, { token: o.token })).body.stock_qty;

test.describe('step05', () => {
  test('MIGRATION: products created before stock existed get safe defaults', async () => {
    const { l, token } = await legacyLogin();
    const p = await call('GET', `/api/products/${l.product_id}`, { token });
    expect(p.status).toBe(200);
    expect(p.body.track_stock).toBe(false);
    expect(p.body.allow_backorder).toBe(false);
    expect(p.body.stock_qty).toBe(0);
    expect(p.body.name).toBe('Legacy Product');
    const inv = await call('GET', `/api/invoices/${l.invoice_id}`, { token });
    expect(inv.body.paid_cents).toBe(l.paid_cents);
  });

  test('new products default to untracked stock', async () => {
    const o = await newOrg();
    const p = await mkProduct(o);
    expect(p.track_stock).toBe(false);
    expect(p.allow_backorder).toBe(false);
    expect(p.stock_qty).toBe(0);
    const t = await mkProduct(o, { track_stock: true, allow_backorder: true });
    expect(t.track_stock).toBe(true);
    expect(t.allow_backorder).toBe(true);
  });

  test('stock movements: in, adjustment, validation, history', async () => {
    const o = await newOrg();
    const p = await mkProduct(o, { track_stock: true });
    const u = await mkProduct(o, { name: 'untracked' });
    const in1 = await mv(o, { product_id: p.id, type: 'in', quantity: 10, note: 'first delivery' });
    expect(in1.status).toBe(201);
    expect(in1.body.type).toBe('in');
    expect(in1.body.quantity).toBe(10);
    expect(in1.body.stock_after).toBe(10);
    const adj = await mv(o, { product_id: p.id, type: 'adjustment', quantity: -3 });
    expect(adj.status).toBe(201);
    expect(adj.body.stock_after).toBe(7);
    expect(await stock(o, p.id)).toBe(7);
    const neg = await mv(o, { product_id: p.id, type: 'adjustment', quantity: -8 });
    expect(neg.status).toBe(422);
    expect(neg.body.error).toBe('negative_stock');
    expect(await stock(o, p.id)).toBe(7);
    for (const body of [{ type: 'in', quantity: 0 }, { type: 'in', quantity: -2 }, { type: 'adjustment', quantity: 0 }, { type: 'out', quantity: 1 }, { type: 'in', quantity: 1.5 }]) {
      expect((await mv(o, { product_id: p.id, ...body })).status, JSON.stringify(body)).toBe(422);
    }
    const nt = await mv(o, { product_id: u.id, type: 'in', quantity: 5 });
    expect(nt.status).toBe(422);
    expect(nt.body.error).toBe('stock_not_tracked');
    const hist = await call('GET', `/api/stock-movements?product_id=${p.id}`, { token: o.token });
    expect(hist.body.map((m: any) => [m.type, m.quantity])).toEqual([['in', 10], ['adjustment', -3]]);
  });

  test('invoicing removes stock with one out movement per product', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o, { track_stock: true });
    await mv(o, { product_id: p.id, type: 'in', quantity: 10 });
    const q = await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 3 }, { product_id: p.id, quantity: 1 }]);
    const inv = await mkInvoice(o, { quote_id: q.id });
    expect(inv.status, inv.raw.toString()).toBe(201);
    expect(await stock(o, p.id)).toBe(6);
    const hist = (await call('GET', `/api/stock-movements?product_id=${p.id}`, { token: o.token })).body;
    expect(hist).toHaveLength(2);
    expect(hist[1].type).toBe('out');
    expect(hist[1].quantity).toBe(-4);
    expect(hist[1].stock_after).toBe(6);
    expect(hist[1].reference_type).toBe('invoice');
    expect(hist[1].reference_id).toBe(inv.body.id);
  });

  test('insufficient stock blocks the invoice and changes nothing', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o, { track_stock: true });
    await mv(o, { product_id: p.id, type: 'in', quantity: 6 });
    const ok = await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 1 }]);
    expect((await mkInvoice(o, { quote_id: ok.id })).body.number).toBe(`INV-${year()}-0001`);
    const big = await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 3 }, { product_id: p.id, quantity: 3 }]); // needs 6, only 5 left
    const r = await mkInvoice(o, { quote_id: big.id });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('insufficient_stock');
    expect(await stock(o, p.id)).toBe(5);
    expect((await call('GET', `/api/stock-movements?product_id=${p.id}`, { token: o.token })).body).toHaveLength(2);
    expect((await call('GET', `/api/quotes/${big.id}`, { token: o.token })).body.invoice_id ?? null).toBeNull();
    // the failed attempt consumed no invoice number
    const small = await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 5 }]);
    const r2 = await mkInvoice(o, { quote_id: small.id });
    expect(r2.status).toBe(201);
    expect(r2.body.number).toBe(`INV-${year()}-0002`);
    expect(await stock(o, p.id)).toBe(0);
  });

  test('backorder products can go negative', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o, { track_stock: true, allow_backorder: true });
    await mv(o, { product_id: p.id, type: 'in', quantity: 2 });
    const q = await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 5 }]);
    expect((await mkInvoice(o, { quote_id: q.id })).status).toBe(201);
    expect(await stock(o, p.id)).toBe(-3);
  });

  test('untracked products ignore stock, and tracking can be toggled', async () => {
    const o = await newOrg();
    const c = await mkClient(o);
    const p = await mkProduct(o);
    const q = await acceptedQuote(o, c.id, [{ product_id: p.id, quantity: 50 }]);
    expect((await mkInvoice(o, { quote_id: q.id })).status).toBe(201);
    expect(await stock(o, p.id)).toBe(0);
    const upd = await call('PUT', `/api/products/${p.id}`, { token: o.token, body: { name: 'Widget', unit_price_cents: 10000, vat_rate: 20, track_stock: true } });
    expect(upd.status).toBe(200);
    expect(upd.body.track_stock).toBe(true);
    expect((await mv(o, { product_id: p.id, type: 'in', quantity: 4 })).status).toBe(201);
  });

  test('stock is tenant-isolated', async () => {
    const a = await newOrg();
    const b = await newOrg();
    const p = await mkProduct(a, { track_stock: true });
    await mv(a, { product_id: p.id, type: 'in', quantity: 1 });
    expect((await mv(b, { product_id: p.id, type: 'in', quantity: 1 })).status).toBeGreaterThanOrEqual(400);
    const peek = await call('GET', `/api/stock-movements?product_id=${p.id}`, { token: b.token });
    expect([200, 404]).toContain(peek.status);
    if (peek.status === 200) expect(peek.body).toEqual([]);
  });

  test('legacy dataset (written only while the app is at the step-5 version)', create5);
  migrationTests(test, 4, 4);
});
