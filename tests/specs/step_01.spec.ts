import { test, expect } from '@playwright/test';
import { call, newOrg, mkClient, BASE } from '../helpers';

test.describe('step01', () => {
  test('health endpoint answers 200', async () => {
    const r = await call('GET', '/health');
    expect(r.status).toBe(200);
  });

  test('login and register pages expose the contract test ids', async () => {
    for (const [path, ids] of [
      ['/login', ['login-form', 'login-email', 'login-password', 'login-submit']],
      ['/register', ['register-form', 'register-email', 'register-password', 'register-organization-name', 'register-submit']],
    ] as const) {
      const r = await fetch(BASE + path);
      expect(r.status, path).toBe(200);
      const html = await r.text();
      for (const id of ids) expect(html, `${path} must contain data-testid="${id}"`).toMatch(new RegExp(`data-testid=["']${id}["']`));
    }
  });

  test('register creates an owner and an organization', async () => {
    const email = `reg-${Date.now()}-${Math.random()}@example.test`;
    const r = await call('POST', '/api/auth/register', { body: { email, password: 'longenough1', organization_name: 'Reg Org' } });
    expect(r.status).toBe(201);
    expect(typeof r.body.token).toBe('string');
    expect(r.body.user.email).toBe(email);
    expect(r.body.user.role).toBe('owner');
    expect(r.body.organization.name).toBe('Reg Org');
    const me = await call('GET', '/api/auth/me', { token: r.body.token });
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);
    expect(me.body.organization.id).toBe(r.body.organization.id);
  });

  test('register rejects duplicate email, short password, missing organization name', async () => {
    const o = await newOrg();
    const dup = await call('POST', '/api/auth/register', { body: { email: o.email, password: 'longenough1', organization_name: 'X' } });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toBe('email_taken');
    const short = await call('POST', '/api/auth/register', { body: { email: `s-${Date.now()}@example.test`, password: 'short', organization_name: 'X' } });
    expect(short.status).toBe(422);
    const noName = await call('POST', '/api/auth/register', { body: { email: `n-${Date.now()}@example.test`, password: 'longenough1' } });
    expect(noName.status).toBe(422);
  });

  test('login works and rejects bad credentials', async () => {
    const o = await newOrg();
    const ok = await call('POST', '/api/auth/login', { body: { email: o.email, password: o.password } });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.token).toBe('string');
    const bad = await call('POST', '/api/auth/login', { body: { email: o.email, password: 'wrong-password' } });
    expect(bad.status).toBe(401);
    expect(bad.body.error).toBe('invalid_credentials');
  });

  test('API requires a bearer token', async () => {
    expect((await call('GET', '/api/clients')).status).toBe(401);
    expect((await call('GET', '/api/clients', { token: 'not-a-real-token' })).status).toBe(401);
  });

  test('clients CRUD', async () => {
    const o = await newOrg();
    const c = await mkClient(o, { name: 'Dupont SARL', email: 'd@example.test', country: 'FR', vat_number: 'FR999' });
    expect(c.name).toBe('Dupont SARL');
    expect(c.country).toBe('FR');
    expect(c.vat_number).toBe('FR999');
    const got = await call('GET', `/api/clients/${c.id}`, { token: o.token });
    expect(got.status).toBe(200);
    expect(got.body.name).toBe('Dupont SARL');
    const upd = await call('PUT', `/api/clients/${c.id}`, { token: o.token, body: { name: 'Dupont SA', email: 'x@example.test', country: 'BE', vat_number: null } });
    expect(upd.status).toBe(200);
    expect(upd.body.name).toBe('Dupont SA');
    expect(upd.body.country).toBe('BE');
    const list = await call('GET', '/api/clients', { token: o.token });
    expect(list.status).toBe(200);
    expect(list.body.map((x: any) => x.id)).toEqual([c.id]);
    expect((await call('DELETE', `/api/clients/${c.id}`, { token: o.token })).status).toBe(204);
    expect((await call('GET', `/api/clients/${c.id}`, { token: o.token })).status).toBe(404);
  });

  test('client requires a non-empty name', async () => {
    const o = await newOrg();
    for (const body of [{ email: 'a@b.test' }, { name: '' }, { name: '   ' }]) {
      const r = await call('POST', '/api/clients', { token: o.token, body });
      expect(r.status).toBe(422);
    }
  });

  test('two organizations are strictly isolated', async () => {
    const a = await newOrg('A');
    const b = await newOrg('B');
    const ca = await mkClient(a, { name: 'Only A' });
    expect((await call('GET', `/api/clients/${ca.id}`, { token: b.token })).status).toBe(404);
    expect((await call('PUT', `/api/clients/${ca.id}`, { token: b.token, body: { name: 'hijack', email: 'h@example.test', country: 'FR', vat_number: null } })).status).toBe(404);
    expect((await call('DELETE', `/api/clients/${ca.id}`, { token: b.token })).status).toBe(404);
    const listB = await call('GET', '/api/clients', { token: b.token });
    expect(listB.body).toEqual([]);
    const still = await call('GET', `/api/clients/${ca.id}`, { token: a.token });
    expect(still.body.name).toBe('Only A');
  });
});
