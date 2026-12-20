'use strict';
// Test helper: an app on a random port with an in-memory DB and logged-in clients.
const { createApp } = require('../src/app');
const { openDb } = require('../src/db');
const { seed } = require('../src/seed');

async function startApp(routes = []) {
  const db = openDb(':memory:'); seed(db);
  const codes = {};
  const server = createApp({ db, routes, adminPassword: 'admin-pass-123', sendCode: (p, c) => { codes[p] = c; } }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const client = (cookie) => async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
  };
  async function loginTrainee(phone) {
    const anon = client();
    await anon('POST', '/api/auth/request-code', { phone });
    const r = await anon('POST', '/api/auth/verify-code', { phone, code: codes[phone] });
    return client(r.headers.get('set-cookie').split(';')[0]);
  }
  async function loginAdmin() {
    const r = await client()('POST', '/api/auth/admin-login', { password: 'admin-pass-123' });
    return client(r.headers.get('set-cookie').split(';')[0]);
  }
  return { db, base, anon: client(), loginTrainee, loginAdmin, close: () => server.close() };
}

module.exports = { startApp };
