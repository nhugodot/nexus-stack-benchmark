# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: step_01.spec.ts >> step01 >> API requires a bearer token
- Location: specs/step_01.spec.ts:57:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 401
Received: 404
```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | import { call, newOrg, mkClient, BASE } from '../helpers';
  3   | 
  4   | test.describe('step01', () => {
  5   |   test('health endpoint answers 200', async () => {
  6   |     const r = await call('GET', '/health');
  7   |     expect(r.status).toBe(200);
  8   |   });
  9   | 
  10  |   test('login and register pages expose the contract test ids', async () => {
  11  |     for (const [path, ids] of [
  12  |       ['/login', ['login-form', 'login-email', 'login-password', 'login-submit']],
  13  |       ['/register', ['register-form', 'register-email', 'register-password', 'register-organization-name', 'register-submit']],
  14  |     ] as const) {
  15  |       const r = await fetch(BASE + path);
  16  |       expect(r.status, path).toBe(200);
  17  |       const html = await r.text();
  18  |       for (const id of ids) expect(html, `${path} must contain data-testid="${id}"`).toMatch(new RegExp(`data-testid=["']${id}["']`));
  19  |     }
  20  |   });
  21  | 
  22  |   test('register creates an owner and an organization', async () => {
  23  |     const email = `reg-${Date.now()}-${Math.random()}@example.test`;
  24  |     const r = await call('POST', '/api/auth/register', { body: { email, password: 'longenough1', organization_name: 'Reg Org' } });
  25  |     expect(r.status).toBe(201);
  26  |     expect(typeof r.body.token).toBe('string');
  27  |     expect(r.body.user.email).toBe(email);
  28  |     expect(r.body.user.role).toBe('owner');
  29  |     expect(r.body.organization.name).toBe('Reg Org');
  30  |     const me = await call('GET', '/api/auth/me', { token: r.body.token });
  31  |     expect(me.status).toBe(200);
  32  |     expect(me.body.user.email).toBe(email);
  33  |     expect(me.body.organization.id).toBe(r.body.organization.id);
  34  |   });
  35  | 
  36  |   test('register rejects duplicate email, short password, missing organization name', async () => {
  37  |     const o = await newOrg();
  38  |     const dup = await call('POST', '/api/auth/register', { body: { email: o.email, password: 'longenough1', organization_name: 'X' } });
  39  |     expect(dup.status).toBe(409);
  40  |     expect(dup.body.error).toBe('email_taken');
  41  |     const short = await call('POST', '/api/auth/register', { body: { email: `s-${Date.now()}@example.test`, password: 'short', organization_name: 'X' } });
  42  |     expect(short.status).toBe(422);
  43  |     const noName = await call('POST', '/api/auth/register', { body: { email: `n-${Date.now()}@example.test`, password: 'longenough1' } });
  44  |     expect(noName.status).toBe(422);
  45  |   });
  46  | 
  47  |   test('login works and rejects bad credentials', async () => {
  48  |     const o = await newOrg();
  49  |     const ok = await call('POST', '/api/auth/login', { body: { email: o.email, password: o.password } });
  50  |     expect(ok.status).toBe(200);
  51  |     expect(typeof ok.body.token).toBe('string');
  52  |     const bad = await call('POST', '/api/auth/login', { body: { email: o.email, password: 'wrong-password' } });
  53  |     expect(bad.status).toBe(401);
  54  |     expect(bad.body.error).toBe('invalid_credentials');
  55  |   });
  56  | 
  57  |   test('API requires a bearer token', async () => {
> 58  |     expect((await call('GET', '/api/clients')).status).toBe(401);
      |                                                        ^ Error: expect(received).toBe(expected) // Object.is equality
  59  |     expect((await call('GET', '/api/clients', { token: 'not-a-real-token' })).status).toBe(401);
  60  |   });
  61  | 
  62  |   test('clients CRUD', async () => {
  63  |     const o = await newOrg();
  64  |     const c = await mkClient(o, { name: 'Dupont SARL', email: 'd@example.test', country: 'FR', vat_number: 'FR999' });
  65  |     expect(c.name).toBe('Dupont SARL');
  66  |     expect(c.country).toBe('FR');
  67  |     expect(c.vat_number).toBe('FR999');
  68  |     const got = await call('GET', `/api/clients/${c.id}`, { token: o.token });
  69  |     expect(got.status).toBe(200);
  70  |     expect(got.body.name).toBe('Dupont SARL');
  71  |     const upd = await call('PUT', `/api/clients/${c.id}`, { token: o.token, body: { name: 'Dupont SA', email: 'x@example.test', country: 'BE', vat_number: null } });
  72  |     expect(upd.status).toBe(200);
  73  |     expect(upd.body.name).toBe('Dupont SA');
  74  |     expect(upd.body.country).toBe('BE');
  75  |     const list = await call('GET', '/api/clients', { token: o.token });
  76  |     expect(list.status).toBe(200);
  77  |     expect(list.body.map((x: any) => x.id)).toEqual([c.id]);
  78  |     expect((await call('DELETE', `/api/clients/${c.id}`, { token: o.token })).status).toBe(204);
  79  |     expect((await call('GET', `/api/clients/${c.id}`, { token: o.token })).status).toBe(404);
  80  |   });
  81  | 
  82  |   test('client requires a non-empty name', async () => {
  83  |     const o = await newOrg();
  84  |     for (const body of [{ email: 'a@b.test' }, { name: '' }, { name: '   ' }]) {
  85  |       const r = await call('POST', '/api/clients', { token: o.token, body });
  86  |       expect(r.status).toBe(422);
  87  |     }
  88  |   });
  89  | 
  90  |   test('two organizations are strictly isolated', async () => {
  91  |     const a = await newOrg('A');
  92  |     const b = await newOrg('B');
  93  |     const ca = await mkClient(a, { name: 'Only A' });
  94  |     expect((await call('GET', `/api/clients/${ca.id}`, { token: b.token })).status).toBe(404);
  95  |     expect((await call('PUT', `/api/clients/${ca.id}`, { token: b.token, body: { name: 'hijack', email: 'h@example.test', country: 'FR', vat_number: null } })).status).toBe(404);
  96  |     expect((await call('DELETE', `/api/clients/${ca.id}`, { token: b.token })).status).toBe(404);
  97  |     const listB = await call('GET', '/api/clients', { token: b.token });
  98  |     expect(listB.body).toEqual([]);
  99  |     const still = await call('GET', `/api/clients/${ca.id}`, { token: a.token });
  100 |     expect(still.body.name).toBe('Only A');
  101 |   });
  102 | });
  103 | 
```