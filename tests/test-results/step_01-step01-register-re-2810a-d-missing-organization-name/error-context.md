# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: step_01.spec.ts >> step01 >> register rejects duplicate email, short password, missing organization name
- Location: specs/step_01.spec.ts:36:3

# Error details

```
Error: register: 404 page not found


expect(received).toBe(expected) // Object.is equality

Expected: 201
Received: 404
```

# Test source

```ts
  1   | import { createServer, Server } from 'node:http';
  2   | import { randomUUID } from 'node:crypto';
  3   | import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
  4   | import { join } from 'node:path';
  5   | import { expect } from '@playwright/test';
  6   | 
  7   | export const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  8   | export const STATE_DIR = process.env.STATE_DIR ?? join(__dirname, '.state');
  9   | export const WEBHOOK_PORT = Number(process.env.WEBHOOK_PORT ?? 4010);
  10  | // URL the *application* uses to reach the test-side webhook receiver.
  11  | export const WEBHOOK_URL_FOR_APP = process.env.WEBHOOK_URL_FOR_APP ?? `http://host.docker.internal:${WEBHOOK_PORT}/hook`;
  12  | 
  13  | export interface Res { status: number; body: any; headers: Headers; raw: Buffer }
  14  | 
  15  | export async function call(method: string, path: string, opts: { token?: string; body?: unknown } = {}): Promise<Res> {
  16  |   const headers: Record<string, string> = {};
  17  |   if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  18  |   let body: string | undefined;
  19  |   if (opts.body !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(opts.body); }
  20  |   const r = await fetch(BASE + path, { method, headers, body, redirect: 'manual' });
  21  |   const raw = Buffer.from(await r.arrayBuffer());
  22  |   let parsed: any = null;
  23  |   if ((r.headers.get('content-type') ?? '').includes('json') && raw.length) {
  24  |     try { parsed = JSON.parse(raw.toString('utf8')); } catch { /* leave null */ }
  25  |   }
  26  |   return { status: r.status, body: parsed, headers: r.headers, raw };
  27  | }
  28  | 
  29  | export interface Org { token: string; email: string; password: string; userId: string; orgId: string }
  30  | 
  31  | export async function newOrg(label = 'Org'): Promise<Org> {
  32  |   const email = `u-${randomUUID()}@example.test`;
  33  |   const password = 'Passw0rd!xyz';
  34  |   const r = await call('POST', '/api/auth/register', { body: { email, password, organization_name: `${label} ${randomUUID().slice(0, 6)}` } });
> 35  |   expect(r.status, `register: ${r.raw.toString()}`).toBe(201);
      |                                                     ^ Error: register: 404 page not found
  36  |   return { token: r.body.token, email, password, userId: r.body.user.id, orgId: r.body.organization.id };
  37  | }
  38  | 
  39  | export async function mkClient(o: Org, over: Record<string, unknown> = {}): Promise<any> {
  40  |   const r = await call('POST', '/api/clients', { token: o.token, body: { name: 'ACME', email: 'acme@example.test', country: 'FR', vat_number: 'FR12345678901', ...over } });
  41  |   expect(r.status, `client: ${r.raw.toString()}`).toBe(201);
  42  |   return r.body;
  43  | }
  44  | 
  45  | export async function mkProduct(o: Org, over: Record<string, unknown> = {}): Promise<any> {
  46  |   const r = await call('POST', '/api/products', { token: o.token, body: { name: 'Widget', unit_price_cents: 10000, vat_rate: 20, ...over } });
  47  |   expect(r.status, `product: ${r.raw.toString()}`).toBe(201);
  48  |   return r.body;
  49  | }
  50  | 
  51  | export async function mkQuote(o: Org, clientId: string, lines: Array<{ product_id: string; quantity: number; discount_pct?: number }>, global_discount_pct = 0): Promise<any> {
  52  |   const r = await call('POST', '/api/quotes', { token: o.token, body: { client_id: clientId, global_discount_pct, lines } });
  53  |   expect(r.status, `quote: ${r.raw.toString()}`).toBe(201);
  54  |   return r.body;
  55  | }
  56  | 
  57  | export async function transition(o: Org, quoteId: string, to: string): Promise<Res> {
  58  |   return call('POST', `/api/quotes/${quoteId}/transition`, { token: o.token, body: { to } });
  59  | }
  60  | 
  61  | export async function acceptedQuote(o: Org, clientId: string, lines: Array<{ product_id: string; quantity: number; discount_pct?: number }>, global_discount_pct = 0): Promise<any> {
  62  |   const q = await mkQuote(o, clientId, lines, global_discount_pct);
  63  |   expect((await transition(o, q.id, 'sent')).status).toBe(200);
  64  |   const r = await transition(o, q.id, 'accepted');
  65  |   expect(r.status).toBe(200);
  66  |   return r.body;
  67  | }
  68  | 
  69  | export async function mkInvoice(o: Org, body: Record<string, unknown>): Promise<Res> {
  70  |   return call('POST', '/api/invoices', { token: o.token, body });
  71  | }
  72  | 
  73  | /** Quick path: org + client + product + accepted quote + invoice. */
  74  | export async function invoiceFixture(o: Org, qty = 1, productOver: Record<string, unknown> = {}) {
  75  |   const client = await mkClient(o);
  76  |   const product = await mkProduct(o, productOver);
  77  |   const quote = await acceptedQuote(o, client.id, [{ product_id: product.id, quantity: qty }]);
  78  |   const r = await mkInvoice(o, { quote_id: quote.id });
  79  |   expect(r.status, `invoice: ${r.raw.toString()}`).toBe(201);
  80  |   return { client, product, quote, invoice: r.body };
  81  | }
  82  | 
  83  | export async function addUser(owner: Org, role: 'owner' | 'accountant' | 'sales'): Promise<Org> {
  84  |   const email = `${role}-${randomUUID()}@example.test`;
  85  |   const password = 'Passw0rd!xyz';
  86  |   const r = await call('POST', '/api/users', { token: owner.token, body: { email, password, role } });
  87  |   expect(r.status, `user: ${r.raw.toString()}`).toBe(201);
  88  |   const l = await call('POST', '/api/auth/login', { body: { email, password } });
  89  |   expect(l.status).toBe(200);
  90  |   return { token: l.body.token, email, password, userId: r.body.id, orgId: owner.orgId };
  91  | }
  92  | 
  93  | export const year = () => new Date().getUTCFullYear();
  94  | 
  95  | // ---- legacy datasets: dataset N is written while the app is at the step-N version (by the orchestrator, which sets
  96  | // LEGACY_WRITE_STEP=N), then re-verified at every later step to detect data loss during migrations.
  97  | // Without LEGACY_WRITE_STEP (standalone run of the whole suite) every dataset is written once, in order.
  98  | const writeAllowed = (n: number) => { const v = process.env.LEGACY_WRITE_STEP ?? 'all'; return v === 'all' || v === String(n); };
  99  | const legacyFile = (n: number) => join(STATE_DIR, `legacy_${n}.json`);
  100 | export function saveLegacy(n: number, data: Record<string, unknown>): void {
  101 |   if (!writeAllowed(n)) return;
  102 |   mkdirSync(STATE_DIR, { recursive: true });
  103 |   if (!existsSync(legacyFile(n))) writeFileSync(legacyFile(n), JSON.stringify(data));
  104 | }
  105 | export function loadLegacyN(n: number): any | null {
  106 |   return existsSync(legacyFile(n)) ? JSON.parse(readFileSync(legacyFile(n), 'utf8')) : null;
  107 | }
  108 | export async function legacyLoginN(n: number, who = ''): Promise<{ l: any; token: string }> {
  109 |   const l = loadLegacyN(n);
  110 |   expect(l, `dataset created at step ${n} is missing: it is written only while the app is at the step-${n} version, so step ${n}'s own legacy test must have passed`).not.toBeNull();
  111 |   const c = who ? l[who] : l;
  112 |   const r = await call('POST', '/api/auth/login', { body: { email: c.email, password: c.password } });
  113 |   expect(r.status, `user created at step ${n} can no longer log in (data lost?)`).toBe(200);
  114 |   return { l, token: r.body.token };
  115 | }
  116 | export const saveLegacyOnce = (l: Record<string, unknown>) => saveLegacy(3, l);
  117 | export const legacyLogin = () => legacyLoginN(3);
  118 | 
  119 | // ---- webhook receiver
  120 | export interface Hook { headers: Record<string, string | string[] | undefined>; raw: string }
  121 | // replyDelayMs: the receiver answers slowly on purpose, so a synchronous webhook would visibly block the payment request.
  122 | export function startReceiver(replyDelayMs = 0): Promise<{ server: Server; hooks: Hook[] }> {
  123 |   const hooks: Hook[] = [];
  124 |   const server = createServer((req, res) => {
  125 |     const chunks: Buffer[] = [];
  126 |     req.on('data', (c) => chunks.push(c));
  127 |     req.on('end', () => {
  128 |       hooks.push({ headers: req.headers, raw: Buffer.concat(chunks).toString('utf8') });
  129 |       setTimeout(() => { res.writeHead(200); res.end('ok'); }, replyDelayMs);
  130 |     });
  131 |   });
  132 |   return new Promise((resolve, reject) => {
  133 |     server.once('error', reject);
  134 |     server.listen(WEBHOOK_PORT, '0.0.0.0', () => resolve({ server, hooks }));
  135 |   });
```