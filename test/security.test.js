'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startApp } = require('./helpers');
const A = require('../src/auth');
const { openDb } = require('../src/db');
const { seed } = require('../src/seed');
const schedule = require('../src/routes/schedule');
const B = require('../src/booking');
const { ensureClasses } = require('../src/schedule');

test('S-08: state changes must be JSON; unknown Host refused', async () => {
  const app = await startApp([]);
  try {
    const form = await fetch(app.base + '/api/auth/request-code', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'phone=0500000001' });
    assert.strictEqual(form.status, 415);
    const none = await fetch(app.base + '/api/auth/logout', { method: 'POST' });
    assert.strictEqual(none.status, 415);
    const http = require('node:http');
    const status = await new Promise((r) => http.get({ host: '127.0.0.1', port: new URL(app.base).port, path: '/health', headers: { Host: 'evil.example' } }, (res) => r(res.statusCode)));
    assert.strictEqual(status, 421);
    for (const h of ['localhost', '[::1]', '127.0.0.1']) {
      const s = await new Promise((r) => http.get({ host: '127.0.0.1', port: new URL(app.base).port, path: '/health', headers: { Host: `${h}:3000` } }, (res) => r(res.statusCode)));
      assert.strictEqual(s, 200, h);
    }
    const bodyless = await fetch(app.base + '/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
    assert.strictEqual(bodyless.status, 200, 'bodyless JSON POST works');
    const ok = await app.anon('GET', '/health');
    assert.strictEqual(ok.status, 200);
    assert.strictEqual(ok.headers.get('referrer-policy'), 'no-referrer');
    assert.match(ok.headers.get('content-security-policy'), /object-src 'none'/);
  } finally { app.close(); }
});

test('S-01: 30 wrong codes in 10 minutes across all phones -> verify refused for everyone', () => {
  const db = openDb(':memory:'); seed(db); A.resetAdminFails();
  const send = () => {};
  for (let i = 0; i < 29; i++) {
    const phone = '05000001' + String(i).padStart(2, '0');
    A.requestCode(db, phone, send, i);
    assert.throws(() => A.verifyCode(db, phone, '000000', i + 1), /הקוד פג/);
  }
  let c29; A.requestCode(db, '0500000002', (p, c) => { c29 = c; }, 50);
  assert.ok(A.verifyCode(db, '0500000002', c29, 51), 'after 29 failures login still works');
  A.requestCode(db, '0500000199', send, 52);
  assert.throws(() => A.verifyCode(db, '0500000199', '000000', 53), /הקוד פג/); // 30th failure
  let code; A.requestCode(db, '0500000001', (p, c) => { code = c; }, 100);
  assert.throws(() => A.verifyCode(db, '0500000001', code, 101), /יותר מדי/);
  assert.ok(A.verifyCode(db, '0500000001', code, 10 * 60000 + 30), 'OK again after the window');
  A.resetAdminFails();
});

test('S-04: 60 code requests a minute globally; S-03: expired codes and sessions are purged', () => {
  const db = openDb(':memory:'); seed(db); A.resetAdminFails();
  for (let i = 0; i < 60; i++) A.requestCode(db, '05000002' + String(i).padStart(2, '0'), () => {}, 1000 + i);
  assert.throws(() => A.requestCode(db, '0500000001', () => {}, 2000), /עמוסה/);
  A.resetAdminFails();
  A.requestCode(db, '0500000001', () => {}, 61000 + 11 * 60000); // purges everything older than 10 min
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM login_codes').get().n, 1);
  db.prepare("INSERT INTO sessions (token_hash, role, expires_at) VALUES ('x', 'admin', '2000-01-01T00:00:00.000Z')").run();
  A.purgeExpired(db);
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM sessions').get().n, 0);
  A.resetAdminFails();
});

test('R-17: after a studio cancel the trainee sees her class as refunded by the studio', async () => {
  const app = await startApp([schedule.mount]);
  try {
    ensureClasses(app.db);
    const cls = app.db.prepare('SELECT id FROM classes WHERE starts_at > ? ORDER BY starts_at LIMIT 1').get(new Date(Date.now() + 24 * 3600000).toISOString()).id;
    B.book(app.db, cls, 1);
    B.studioCancel(app.db, cls);
    const dana = await app.loginTrainee('0500000001');
    const c = (await dana('GET', '/api/classes')).body.classes.find((x) => x.id === cls);
    assert.deepStrictEqual([c.cancelled, c.myStatus], [true, 'refunded_studio']);
    const js = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'public', 'app.js'), 'utf8');
    assert.ok(js.includes('השיעור בוטל על ידי הסטודיו. הכניסה חזרה לכרטיסייה.'));
  } finally { app.close(); }
});
