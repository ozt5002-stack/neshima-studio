'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startApp } = require('./helpers');
const admin = require('../src/routes/admin');
const bookings = require('../src/routes/bookings');
const { ensureClasses } = require('../src/schedule');
const { entriesLeft } = require('../src/cards');

const ROUTES = ['/api/admin/classes', '/api/admin/trainees'];

test('every admin route refuses trainee and anonymous', async () => {
  const app = await startApp([admin.mount]);
  try {
    const dana = await app.loginTrainee('0500000001');
    for (const r of ROUTES) {
      assert.strictEqual((await app.anon('GET', r)).status, 401, r);
      assert.strictEqual((await dana('GET', r)).status, 401, r);
    }
    for (const r of ['/api/admin/bookings/1/mark', '/api/admin/classes/1/cancel', '/api/admin/trainees', '/api/admin/trainees/1/cards']) {
      assert.strictEqual((await app.anon('POST', r, {})).status, 401, r);
    }
    for (const r of ['/api/admin/bookings/1/mark', '/api/admin/classes/1/cancel', '/api/admin/trainees', '/api/admin/trainees/1/cards']) {
      assert.strictEqual((await dana('POST', r, {})).status, 401, r);
    }
  } finally { app.close(); }
});

test('R-12: class list shows a neutral flag, never the answers', async () => {
  const app = await startApp([admin.mount, bookings.mount]);
  try {
    ensureClasses(app.db);
    const cls = app.db.prepare('SELECT id FROM classes WHERE starts_at > ? ORDER BY starts_at LIMIT 1').get(new Date(Date.now() + 24 * 3600000).toISOString()).id;
    const roni = await app.loginTrainee('0500000002');
    assert.strictEqual((await roni('POST', `/api/classes/${cls}/book`)).status, 200);
    const michal = await app.loginAdmin();
    const { body } = await michal('GET', '/api/admin/classes');
    // Dana: all "no"; Shira: no declaration (insert her row directly - she cannot book).
    const dana = await app.loginTrainee('0500000001');
    await dana('POST', `/api/classes/${cls}/book`);
    app.db.prepare("INSERT INTO bookings (class_id, trainee_id, status) VALUES (?, 3, 'waitlist')").run(cls);
    const people = (await michal('GET', '/api/admin/classes')).body.classes.find((c) => c.id === cls).people;
    const by = (id) => people.find((p) => p.traineeId === id);
    assert.deepStrictEqual([by(2).healthFlag, by(2).hasDeclaration], [true, true]);
    assert.deepStrictEqual([by(1).healthFlag, by(1).hasDeclaration], [false, true]);
    assert.deepStrictEqual([by(3).healthFlag, by(3).hasDeclaration], [false, false]);
    const json = JSON.stringify(body);
    for (const k of ['pregnant', 'injury', 'surgery', 'bloodPressure']) assert.ok(!json.includes(k), k);
  } finally { app.close(); }
});

test('R-06/R-21: mark no-show keeps the entry used, undo back to booked; studio cancel refunds everyone', async () => {
  const app = await startApp([admin.mount, bookings.mount]);
  try {
    ensureClasses(app.db);
    const cls = app.db.prepare('SELECT id FROM classes WHERE starts_at > ? ORDER BY starts_at LIMIT 1').get(new Date(Date.now() + 24 * 3600000).toISOString()).id;
    const dana = await app.loginTrainee('0500000001');
    const before = entriesLeft(app.db, 1);
    await dana('POST', `/api/classes/${cls}/book`);
    const michal = await app.loginAdmin();
    const bid = app.db.prepare('SELECT id FROM bookings WHERE class_id = ? AND trainee_id = 1').get(cls).id;
    assert.strictEqual((await michal('POST', `/api/admin/bookings/${bid}/mark`, { mark: 'no_show' })).status, 200);
    assert.strictEqual(entriesLeft(app.db, 1), before - 1);
    assert.strictEqual((await michal('POST', `/api/admin/bookings/${bid}/mark`, { mark: 'booked' })).status, 200);
    assert.strictEqual(app.db.prepare('SELECT status FROM bookings WHERE id = ?').get(bid).status, 'booked', 'undo returns to booked');
    assert.strictEqual(entriesLeft(app.db, 1), before - 1, 'undo does not change the entry count');
    // a waitlisted trainee is cleared by the studio cancel
    app.db.prepare("INSERT INTO bookings (class_id, trainee_id, status) VALUES (?, 4, 'waitlist')").run(cls);
    assert.strictEqual((await michal('POST', `/api/admin/bookings/${bid}/mark`, { mark: 'deleted' })).status, 400);
    const r = await michal('POST', `/api/admin/classes/${cls}/cancel`);
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(r.body, { refunded: 1, cleared: 1 });
    assert.strictEqual(entriesLeft(app.db, 1), before);
    assert.strictEqual((await michal('POST', `/api/admin/classes/${cls}/cancel`)).status, 400, 'already cancelled');
    const past = Number(app.db.prepare("INSERT INTO classes (template_id, starts_at, duration_min, title, instructor) VALUES (1, ?, 55, 'x', 'y')").run(new Date(Date.now() - 3600000).toISOString()).lastInsertRowid);
    assert.strictEqual((await michal('POST', `/api/admin/classes/${past}/cancel`)).status, 400, 'past class');
  } finally { app.close(); }
});

test('add trainee (phone checked, no duplicates) and record a card sale', async () => {
  const app = await startApp([admin.mount]);
  try {
    const michal = await app.loginAdmin();
    assert.strictEqual((await michal('POST', '/api/admin/trainees', { phone: '123', firstName: 'נועה' })).status, 400);
    const ok = await michal('POST', '/api/admin/trainees', { phone: '0500000009', firstName: 'נועה', lastInitial: 'ב' });
    assert.strictEqual(ok.status, 200);
    assert.strictEqual((await michal('POST', '/api/admin/trainees', { phone: '0500000009', firstName: 'נועה' })).status, 400);
    assert.strictEqual((await michal('POST', `/api/admin/trainees/${ok.body.id}/cards`, {})).status, 200);
    assert.strictEqual(entriesLeft(app.db, ok.body.id), 10);
    for (const bad of ['bad', '2026-13-45', '2027-02-30']) assert.strictEqual((await michal('POST', `/api/admin/trainees/${ok.body.id}/cards`, { purchasedOn: bad })).status, 400, bad);
    assert.strictEqual((await michal('POST', `/api/admin/trainees/${ok.body.id}/cards`, { purchasedOn: '2024-02-29' })).status, 200, 'real leap day in the past');
    assert.strictEqual((await michal('POST', `/api/admin/trainees/${ok.body.id}/cards`, { purchasedOn: '2099-01-01' })).status, 400, 'future date (S-12)');
  } finally { app.close(); }
});

test('admin page writes with textContent only', () => {
  const js = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'public', 'admin.js'), 'utf8');
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(js));
});
