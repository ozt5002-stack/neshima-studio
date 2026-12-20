'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { openDb } = require('../src/db');
const { seed, TEMPLATES } = require('../src/seed');

function fresh() { const db = openDb(':memory:'); seed(db); return db; }

test('schema: all tables exist', () => {
  const db = fresh();
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name);
  for (const t of ['trainees', 'health_declarations', 'cards', 'class_templates', 'classes', 'bookings', 'login_codes', 'sessions', 'assistant_usage']) {
    assert.ok(names.includes(t), t);
  }
});

test('partial unique index: no duplicate active booking, re-booking after cancel allowed', () => {
  const db = fresh();
  db.prepare("INSERT INTO classes (template_id, starts_at, duration_min, title, instructor) VALUES (1, '2030-01-01T06:00:00.000Z', 55, 'x', 'y')").run();
  const ins = db.prepare("INSERT INTO bookings (class_id, trainee_id, card_id, status) VALUES (1, 1, 1, ?)");
  ins.run('booked');
  assert.throws(() => ins.run('booked'), /UNIQUE/);
  assert.throws(() => ins.run('waitlist'), /UNIQUE/);
  db.prepare("UPDATE bookings SET status = 'cancelled_late'").run();
  assert.doesNotThrow(() => ins.run('booked'));
});

test('R-10: a Saturday template is rejected by the schema', () => {
  const db = fresh();
  assert.throws(() => db.prepare("INSERT INTO class_templates (weekday, local_time, duration_min, title, instructor) VALUES (6, '09:00', 55, 'x', 'y')").run(), /CHECK/);
});

test('seed: 14 templates Sun-Fri, every card has 10 entries (R-08), fake phones only', () => {
  const db = fresh();
  assert.strictEqual(TEMPLATES.length, 14);
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM class_templates').get().n, 14);
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM class_templates WHERE weekday = 6').get().n, 0);
  assert.deepStrictEqual(db.prepare('SELECT DISTINCT entries_total e FROM cards').all().map((r) => r.e), [10]);
  for (const { phone } of db.prepare('SELECT phone FROM trainees').all()) assert.match(phone, /^0500000\d{3}$/);
  assert.strictEqual(seed(db), false, 'seeding twice does nothing');
});

test('tx commits, rolls back on a throw, and refuses an async body', async () => {
  const { tx } = require('../src/db');
  const db = fresh();
  const count = () => db.prepare('SELECT COUNT(*) n FROM trainees').get().n;
  const before = count();
  tx(db, () => db.prepare("INSERT INTO trainees (phone, first_name) VALUES ('0500000099', 'x')").run());
  assert.strictEqual(count(), before + 1);
  assert.throws(() => tx(db, () => { db.prepare("INSERT INTO trainees (phone, first_name) VALUES ('0500000098', 'y')").run(); throw new Error('boom'); }), /boom/);
  assert.strictEqual(count(), before + 1, 'rolled back');
  assert.throws(() => tx(db, async () => {}), /synchronous/);
  assert.doesNotThrow(() => tx(db, () => 1), 'db usable after refusing async');
});

test('time helpers: Israel wall time round-trips on both sides of the clock changes', () => {
  const { fromIsrael, israelParts, israelDate, israelWeekday } = require('../src/time');
  // Israel 2027: summer time from Fri 26 Mar 02:00, winter time from Sun 31 Oct 02:00.
  for (const [y, m, d, hh, offH] of [[2027, 3, 25, 9, 2], [2027, 3, 26, 9, 3], [2027, 10, 30, 9, 3], [2027, 10, 31, 9, 2]]) {
    const t = fromIsrael(y, m, d, hh, 0);
    assert.strictEqual(new Date(t).getUTCHours(), hh - offH, `${y}-${m}-${d}`);
    const p = israelParts(t);
    assert.deepStrictEqual([p.y, p.m, p.d, p.hh, p.mm], [y, m, d, hh, 0]);
  }
  assert.strictEqual(israelDate(Date.UTC(2027, 0, 1, 22, 30)), '2027-01-02'); // 00:30 Israel
  assert.strictEqual(israelWeekday(fromIsrael(2027, 1, 9, 10, 0)), 6); // Saturday
});

test('foreign keys are on', () => {
  const db = fresh();
  assert.throws(() => db.prepare("INSERT INTO cards (trainee_id, purchased_on) VALUES (999, '2026-01-01')").run(), /FOREIGN KEY/);
});
