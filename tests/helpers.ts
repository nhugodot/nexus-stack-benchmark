import { createServer, Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';

export const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
export const STATE_DIR = process.env.STATE_DIR ?? join(__dirname, '.state');
export const WEBHOOK_PORT = Number(process.env.WEBHOOK_PORT ?? 4010);
// URL the *application* uses to reach the test-side webhook receiver.
export const WEBHOOK_URL_FOR_APP = process.env.WEBHOOK_URL_FOR_APP ?? `http://host.docker.internal:${WEBHOOK_PORT}/hook`;

export interface Res { status: number; body: any; headers: Headers; raw: Buffer }

export async function call(method: string, path: string, opts: { token?: string; body?: unknown } = {}): Promise<Res> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  let body: string | undefined;
  if (opts.body !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(opts.body); }
  const r = await fetch(BASE + path, { method, headers, body, redirect: 'manual' });
  const raw = Buffer.from(await r.arrayBuffer());
  let parsed: any = null;
  if ((r.headers.get('content-type') ?? '').includes('json') && raw.length) {
    try { parsed = JSON.parse(raw.toString('utf8')); } catch { /* leave null */ }
  }
  return { status: r.status, body: parsed, headers: r.headers, raw };
}

export interface Org { token: string; email: string; password: string; userId: string; orgId: string }

export async function newOrg(label = 'Org'): Promise<Org> {
  const email = `u-${randomUUID()}@example.test`;
  const password = 'Passw0rd!xyz';
  const r = await call('POST', '/api/auth/register', { body: { email, password, organization_name: `${label} ${randomUUID().slice(0, 6)}` } });
  expect(r.status, `register: ${r.raw.toString()}`).toBe(201);
  return { token: r.body.token, email, password, userId: r.body.user.id, orgId: r.body.organization.id };
}

export async function mkClient(o: Org, over: Record<string, unknown> = {}): Promise<any> {
  const r = await call('POST', '/api/clients', { token: o.token, body: { name: 'ACME', email: 'acme@example.test', country: 'FR', vat_number: 'FR12345678901', ...over } });
  expect(r.status, `client: ${r.raw.toString()}`).toBe(201);
  return r.body;
}

export async function mkProduct(o: Org, over: Record<string, unknown> = {}): Promise<any> {
  const r = await call('POST', '/api/products', { token: o.token, body: { name: 'Widget', unit_price_cents: 10000, vat_rate: 20, ...over } });
  expect(r.status, `product: ${r.raw.toString()}`).toBe(201);
  return r.body;
}

export async function mkQuote(o: Org, clientId: string, lines: Array<{ product_id: string; quantity: number; discount_pct?: number }>, global_discount_pct = 0): Promise<any> {
  const r = await call('POST', '/api/quotes', { token: o.token, body: { client_id: clientId, global_discount_pct, lines } });
  expect(r.status, `quote: ${r.raw.toString()}`).toBe(201);
  return r.body;
}

export async function transition(o: Org, quoteId: string, to: string): Promise<Res> {
  return call('POST', `/api/quotes/${quoteId}/transition`, { token: o.token, body: { to } });
}

export async function acceptedQuote(o: Org, clientId: string, lines: Array<{ product_id: string; quantity: number; discount_pct?: number }>, global_discount_pct = 0): Promise<any> {
  const q = await mkQuote(o, clientId, lines, global_discount_pct);
  expect((await transition(o, q.id, 'sent')).status).toBe(200);
  const r = await transition(o, q.id, 'accepted');
  expect(r.status).toBe(200);
  return r.body;
}

export async function mkInvoice(o: Org, body: Record<string, unknown>): Promise<Res> {
  return call('POST', '/api/invoices', { token: o.token, body });
}

/** Quick path: org + client + product + accepted quote + invoice. */
export async function invoiceFixture(o: Org, qty = 1, productOver: Record<string, unknown> = {}) {
  const client = await mkClient(o);
  const product = await mkProduct(o, productOver);
  const quote = await acceptedQuote(o, client.id, [{ product_id: product.id, quantity: qty }]);
  const r = await mkInvoice(o, { quote_id: quote.id });
  expect(r.status, `invoice: ${r.raw.toString()}`).toBe(201);
  return { client, product, quote, invoice: r.body };
}

export async function addUser(owner: Org, role: 'owner' | 'accountant' | 'sales'): Promise<Org> {
  const email = `${role}-${randomUUID()}@example.test`;
  const password = 'Passw0rd!xyz';
  const r = await call('POST', '/api/users', { token: owner.token, body: { email, password, role } });
  expect(r.status, `user: ${r.raw.toString()}`).toBe(201);
  const l = await call('POST', '/api/auth/login', { body: { email, password } });
  expect(l.status).toBe(200);
  return { token: l.body.token, email, password, userId: r.body.id, orgId: owner.orgId };
}

export const year = () => new Date().getUTCFullYear();

// ---- legacy datasets: dataset N is written while the app is at the step-N version (by the orchestrator, which sets
// LEGACY_WRITE_STEP=N), then re-verified at every later step to detect data loss during migrations.
// Without LEGACY_WRITE_STEP (standalone run of the whole suite) every dataset is written once, in order.
const writeAllowed = (n: number) => { const v = process.env.LEGACY_WRITE_STEP ?? 'all'; return v === 'all' || v === String(n); };
const legacyFile = (n: number) => join(STATE_DIR, `legacy_${n}.json`);
export function saveLegacy(n: number, data: Record<string, unknown>): void {
  if (!writeAllowed(n)) return;
  mkdirSync(STATE_DIR, { recursive: true });
  if (!existsSync(legacyFile(n))) writeFileSync(legacyFile(n), JSON.stringify(data));
}
export function loadLegacyN(n: number): any | null {
  return existsSync(legacyFile(n)) ? JSON.parse(readFileSync(legacyFile(n), 'utf8')) : null;
}
export async function legacyLoginN(n: number, who = ''): Promise<{ l: any; token: string }> {
  const l = loadLegacyN(n);
  expect(l, `dataset created at step ${n} is missing: it is written only while the app is at the step-${n} version, so step ${n}'s own legacy test must have passed`).not.toBeNull();
  const c = who ? l[who] : l;
  const r = await call('POST', '/api/auth/login', { body: { email: c.email, password: c.password } });
  expect(r.status, `user created at step ${n} can no longer log in (data lost?)`).toBe(200);
  return { l, token: r.body.token };
}
export const saveLegacyOnce = (l: Record<string, unknown>) => saveLegacy(3, l);
export const legacyLogin = () => legacyLoginN(3);

// ---- webhook receiver
export interface Hook { headers: Record<string, string | string[] | undefined>; raw: string }
// replyDelayMs: the receiver answers slowly on purpose, so a synchronous webhook would visibly block the payment request.
export function startReceiver(replyDelayMs = 0): Promise<{ server: Server; hooks: Hook[] }> {
  const hooks: Hook[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      hooks.push({ headers: req.headers, raw: Buffer.concat(chunks).toString('utf8') });
      setTimeout(() => { res.writeHead(200); res.end('ok'); }, replyDelayMs);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(WEBHOOK_PORT, '0.0.0.0', () => resolve({ server, hooks }));
  });
}
export const closeReceiver = (server: Server) => new Promise<void>((r) => { (server as any).closeAllConnections?.(); server.close(() => r()); });
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function waitFor<T>(fn: () => T | undefined | false, ms = 10_000): Promise<T | undefined> {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = fn(); if (v) return v as T; await sleep(150); }
  return undefined;
}
