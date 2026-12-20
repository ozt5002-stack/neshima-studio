'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startApp } = require('./helpers');
const schedule = require('../src/routes/schedule');
const R = require('../src/rules');

test('T-06: schedule needs login; shows counts; names only for opted-in; no health fields; 7-day window', async () => {
  const app = await startApp([schedule.mount]);
  try {
    assert.strictEqual((await app.anon('GET', '/api/classes')).status, 401);
    const { db } = app;
    require('../src/schedule').ensureClasses(db);
    const cls = db.prepare('SELECT id FROM classes WHERE starts_at > ? ORDER BY starts_at LIMIT 1').get(new Date(Date.now() + 3600000).toISOString()).id;
    // Dana (1) opted in, Roni (2) did not.
    db.prepare("INSERT INTO bookings (class_id, trainee_id, card_id, status) VALUES (?, 1, 1, 'booked'), (?, 2, 2, 'booked')").run(cls, cls);
    const yael = await app.loginTrainee('0500000004');
    const { body } = await yael('GET', '/api/classes');
    const c = body.classes.find((x) => x.id === cls);
    assert.strictEqual(c.booked, 2);
    assert.deepStrictEqual(c.names, ['דנה ל.']);
    const json = JSON.stringify(body);
    for (const k of ['pregnant', 'injury', 'surgery', 'blood', 'phone', 'רוני']) assert.ok(!json.includes(k), k);
    const now = Date.now();
    for (const x of body.classes) assert.ok(Date.parse(x.startsAt) - now <= R.BOOKING_WINDOW && Date.parse(x.startsAt) > now);
  } finally { app.close(); }
});

test('T-06: show_name is off by default and can be turned on and off', async () => {
  const app = await startApp([schedule.mount]);
  try {
    assert.strictEqual(app.db.prepare("SELECT show_name FROM trainees WHERE phone = '0500000002'").get().show_name, 0);
    const roni = await app.loginTrainee('0500000002');
    assert.strictEqual((await roni('PATCH', '/api/me', { showName: true })).status, 200);
    assert.strictEqual(app.db.prepare("SELECT show_name FROM trainees WHERE phone = '0500000002'").get().show_name, 1);
    await roni('PATCH', '/api/me', { showName: false });
    assert.strictEqual(app.db.prepare("SELECT show_name FROM trainees WHERE phone = '0500000002'").get().show_name, 0);
    assert.strictEqual((await roni('PATCH', '/api/me', { showName: 'yes' })).status, 400);
  } finally { app.close(); }
});
