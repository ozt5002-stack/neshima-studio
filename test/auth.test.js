'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { openDb } = require('../src/db');
const { seed } = require('../src/seed');
const A = require('../src/auth');

const PHONE = '0500000001';
const MIN = 60000;
function setup() {
  const db = openDb(':memory:'); seed(db);
  const sent = [];
  return { db, sent, send: (p, c) => sent.push(c) };
}

test('R-20: code works at 9:59, expired at 10:00', () => {
  const { db, sent, send } = setup();
  A.requestCode(db, PHONE, send, 0);
  assert.ok(A.verifyCode(db, PHONE, sent[0], 10 * MIN - 1000));
  A.requestCode(db, PHONE, send, 20 * MIN);
  assert.throws(() => A.verifyCode(db, PHONE, sent[1], 30 * MIN), /הקוד פג/);
});

test('R-20: the 5th wrong try still counts, the 6th try is refused even with the right code', () => {
  const { db, sent, send } = setup();
  A.requestCode(db, PHONE, send, 0);
  const wrong = sent[0] === '000000' ? '111111' : '000000';
  for (let i = 0; i < 4; i++) assert.throws(() => A.verifyCode(db, PHONE, wrong, 1000));
  assert.ok(A.verifyCode(db, PHONE, sent[0], 1000), '5th try with the right code succeeds');
  A.requestCode(db, PHONE, send, 2000);
  for (let i = 0; i < 5; i++) assert.throws(() => A.verifyCode(db, PHONE, wrong, 3000));
  assert.throws(() => A.verifyCode(db, PHONE, sent[1], 3000), /הקוד פג/);
});

test('R-20: 3 codes in 10 minutes allowed, the 4th refused', () => {
  const { db, send } = setup();
  for (let i = 0; i < 3; i++) A.requestCode(db, PHONE, send, i * 1000);
  assert.throws(() => A.requestCode(db, PHONE, send, 5000), /יותר מדי/);
  assert.doesNotThrow(() => A.requestCode(db, PHONE, send, 10 * MIN + 1000));
});

test('codes are stored hashed, never in clear', () => {
  const { db, sent, send } = setup();
  A.requestCode(db, PHONE, send, 0);
  const row = db.prepare('SELECT code_hash FROM login_codes').get();
  assert.notStrictEqual(row.code_hash, sent[0]);
  assert.ok(!row.code_hash.includes(sent[0]));
});

test('unknown phone: same answer, no code sent, and the same 3-per-10-minutes limit as a known phone', () => {
  const { db, sent, send } = setup();
  for (let i = 0; i < 3; i++) assert.doesNotThrow(() => A.requestCode(db, '0509999999', send, i));
  assert.strictEqual(sent.length, 0);
  assert.throws(() => A.requestCode(db, '0509999999', send, 10), /יותר מדי/);
  assert.throws(() => A.verifyCode(db, '0509999999', '123456', 20), /הקוד פג/);
});

test('session gives the trainee id; logout ends it; token stored hashed', () => {
  const { db, sent, send } = setup();
  A.requestCode(db, PHONE, send, 0);
  const token = A.verifyCode(db, PHONE, sent[0], 1000);
  assert.deepStrictEqual(A.sessionFor(db, token, 2000), { role: 'trainee', traineeId: 1 });
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM sessions WHERE token_hash = ?').get(token).n, 0);
  A.logout(db, token);
  assert.strictEqual(A.sessionFor(db, token, 3000), null);
});

test('R-20 admin: 5 wrong passwords lock for 15 minutes', () => {
  const { db } = setup();
  A.resetAdminFails();
  const pw = 'correct-horse-1';
  for (let i = 0; i < 5; i++) assert.throws(() => A.adminLogin(db, 'nope', pw, 1000), /סיסמה שגויה/);
  assert.throws(() => A.adminLogin(db, pw, pw, 1000 + 15 * MIN - 1), /יותר מדי/, 'still locked just before 15 minutes');
  assert.ok(A.adminLogin(db, pw, pw, 1000 + 15 * MIN));
});

test('R-20 admin: lock counts from the 5th failure, not the first', () => {
  const { db } = setup();
  A.resetAdminFails();
  const pw = 'correct-horse-1';
  for (let i = 0; i < 4; i++) assert.throws(() => A.adminLogin(db, 'nope', pw, 0));
  assert.throws(() => A.adminLogin(db, 'nope', pw, 14 * MIN));
  assert.throws(() => A.adminLogin(db, pw, pw, 14 * MIN + 2 * MIN), /יותר מדי/, '2 min after the 5th: locked');
});

test('admin session lasts 8 hours', () => {
  const { db } = setup();
  A.resetAdminFails();
  const token = A.adminLogin(db, 'correct-horse-1', 'correct-horse-1', 0);
  assert.ok(A.sessionFor(db, token, 8 * 60 * MIN - 1));
  assert.strictEqual(A.sessionFor(db, token, 8 * 60 * MIN), null);
});

test('HTTP: verify-code sets an HttpOnly SameSite=Strict cookie; wrong code gives a Hebrew 401', async () => {
  const { createApp } = require('../src/app');
  const { db, sent, send } = setup();
  const server = createApp({ db, sendCode: send, adminPassword: 'x'.repeat(12) }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    await post('/api/auth/request-code', { phone: PHONE });
    const bad = await post('/api/auth/verify-code', { phone: PHONE, code: sent[0] === '000000' ? '111111' : '000000' });
    assert.strictEqual(bad.status, 401);
    assert.match((await bad.json()).error, /הקוד/);
    const ok = await post('/api/auth/verify-code', { phone: PHONE, code: sent[0] });
    const cookie = ok.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Strict/);
  } finally { server.close(); }
});
