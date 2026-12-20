'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startApp } = require('./helpers');
const bookings = require('../src/routes/bookings');
const { ensureClasses } = require('../src/schedule');

function futureClass(db, hours) {
  ensureClasses(db);
  return db.prepare('SELECT id FROM classes WHERE starts_at > ? ORDER BY starts_at LIMIT 1').get(new Date(Date.now() + hours * 3600000).toISOString()).id;
}

test('HTTP: login required; no declaration -> Hebrew refusal; book then free cancel returns the entry', async () => {
  const app = await startApp([bookings.mount]);
  try {
    const cls = futureClass(app.db, 24);
    assert.strictEqual((await app.anon('POST', `/api/classes/${cls}/book`)).status, 401);
    const shira = await app.loginTrainee('0500000003');
    const no = await shira('POST', `/api/classes/${cls}/book`);
    assert.strictEqual(no.status, 400);
    assert.match(no.body.error, /הצהרת בריאות/);
    const dana = await app.loginTrainee('0500000001');
    const { entriesLeft } = require('../src/cards');
    const before = entriesLeft(app.db, 1);
    assert.strictEqual((await dana('POST', `/api/classes/${cls}/book`)).status, 200);
    assert.strictEqual(entriesLeft(app.db, 1), before - 1);
    assert.strictEqual((await dana('POST', `/api/classes/${cls}/cancel`, {})).status, 200);
    assert.strictEqual(entriesLeft(app.db, 1), before);
  } finally { app.close(); }
});

test('HTTP: bad class id -> 400 in Hebrew, not 500', async () => {
  const app = await startApp([bookings.mount]);
  try {
    const dana = await app.loginTrainee('0500000001');
    const r = await dana('POST', '/api/classes/abc/book');
    assert.strictEqual(r.status, 400);
    assert.match(r.body.error, /[א-ת]/);
  } finally { app.close(); }
});

test('HTTP: late cancel needs confirmLate === true (string does not count); preview says late; waitlist route', async () => {
  const app = await startApp([bookings.mount]);
  try {
    ensureClasses(app.db);
    const soon = app.db.prepare('SELECT id FROM classes WHERE starts_at > ? AND starts_at < ? ORDER BY starts_at LIMIT 1')
      .get(new Date(Date.now() + 10 * 60000).toISOString(), new Date(Date.now() + 4 * 3600000 - 60000).toISOString());
    const cls = soon ? soon.id : Number(app.db.prepare("INSERT INTO classes (template_id, starts_at, duration_min, title, instructor) VALUES (1, ?, 55, 'x', 'y')").run(new Date(Date.now() + 2 * 3600000).toISOString()).lastInsertRowid);
    const dana = await app.loginTrainee('0500000001');
    assert.strictEqual((await dana('POST', `/api/classes/${cls}/book`)).status, 200);
    assert.strictEqual((await dana('GET', `/api/classes/${cls}/cancel-preview`)).body.kind, 'late');
    assert.strictEqual((await dana('POST', `/api/classes/${cls}/cancel`, { confirmLate: 'true' })).status, 400);
    const ok = await dana('POST', `/api/classes/${cls}/cancel`, { confirmLate: true });
    assert.strictEqual(ok.status, 200);
    assert.match(ok.body.message, /לא חוזרת/);
    // waitlist route: refused while there is space
    const yael = await app.loginTrainee('0500000004');
    const w = await yael('POST', `/api/classes/${cls}/waitlist`);
    assert.strictEqual(w.status, 400);
    assert.match(w.body.error, /יש מקום/);
  } finally { app.close(); }
});
