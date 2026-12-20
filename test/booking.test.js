'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openDb } = require('../src/db');
const { seed } = require('../src/seed');
const B = require('../src/booking');
const { entriesLeft } = require('../src/cards');
const { fromIsrael } = require('../src/time');

const HOUR = 3600000, MIN = 60000;
const START = fromIsrael(2027, 1, 13, 9, 0); // Wed
const NOW = START - 2 * 24 * HOUR;

// 20 trainees with declarations and a card bought "now".
function setup(file = ':memory:') {
  const db = openDb(file); seed(db, NOW);
  const iso = new Date(NOW).toISOString();
  for (let i = 10; i < 30; i++) {
    const id = Number(db.prepare("INSERT INTO trainees (phone, first_name) VALUES (?, 'T')").run('05000001' + i).lastInsertRowid);
    db.prepare('INSERT INTO health_declarations (trainee_id, pregnant, injury, surgery_last_year, blood_pressure, consent_at, submitted_at) VALUES (?,0,0,0,0,?,?)').run(id, iso, iso);
    db.prepare("INSERT INTO cards (trainee_id, purchased_on) VALUES (?, '2027-01-01')").run(id);
  }
  const cls = Number(db.prepare("INSERT INTO classes (template_id, starts_at, duration_min, title, instructor) VALUES (1, ?, 55, 'x', 'y')").run(new Date(START).toISOString()).lastInsertRowid);
  const ids = db.prepare("SELECT id FROM trainees WHERE first_name = 'T' ORDER BY id").all().map((r) => r.id);
  return { db, cls, ids };
}
const fill = (db, cls, ids, n) => { for (let i = 0; i < n; i++) B.book(db, cls, ids[i], NOW); };

test('R-01: the 12th booking succeeds, the 13th is refused with the waitlist message', () => {
  const { db, cls, ids } = setup();
  fill(db, cls, ids, 12);
  assert.throws(() => B.book(db, cls, ids[12], NOW), (e) => e.code === 'full');
  assert.strictEqual(B.bookedCount(db, cls), 12);
});

test('R-01 concurrency: two connections race for the last spot, exactly one wins', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'race-')), 'r.db');
  const { db, cls, ids } = setup(file);
  fill(db, cls, ids, 11);
  const db2 = openDb(file);
  let wins = 0, full = 0;
  for (const [conn, who] of [[db, ids[11]], [db2, ids[12]]]) {
    try { B.book(conn, cls, who, NOW); wins++; } catch (e) { if (e.code === 'full') full++; else throw e; }
  }
  assert.deepStrictEqual([wins, full], [1, 1]);
  assert.strictEqual(B.bookedCount(db2, cls), 12);
});

test('R-15: double click gives one booking', () => {
  const { db, cls, ids } = setup();
  B.book(db, cls, ids[0], NOW);
  assert.throws(() => B.book(db, cls, ids[0], NOW), (e) => e.code === 'already');
});

test('R-07: one entry left and two classes at once - only one succeeds, never below 0', () => {
  const { db, cls, ids } = setup();
  const t = ids[0];
  const card = db.prepare('SELECT id FROM cards WHERE trainee_id = ?').get(t).id;
  const other = Number(db.prepare("INSERT INTO classes (template_id, starts_at, duration_min, title, instructor) VALUES (2, ?, 55, 'x', 'y')").run(new Date(START + 3 * HOUR).toISOString()).lastInsertRowid);
  for (let i = 0; i < 9; i++) db.prepare("INSERT INTO bookings (class_id, trainee_id, card_id, status) VALUES (?, ?, ?, 'cancelled_late')").run(other, t, card);
  assert.strictEqual(entriesLeft(db, t, NOW), 1);
  B.book(db, cls, t, NOW);
  assert.throws(() => B.book(db, other, t, NOW), (e) => e.code === 'no_entries');
  assert.strictEqual(entriesLeft(db, t, NOW), 0);
});

test('R-11: no declaration (or older than 12 months) cannot book or join the waitlist', () => {
  const { db, cls, ids } = setup();
  const shira = db.prepare("SELECT id FROM trainees WHERE phone = '0500000003'").get().id; // seeded without declaration
  assert.throws(() => B.book(db, cls, shira, NOW), (e) => e.code === 'no_declaration');
  fill(db, cls, ids, 12);
  assert.throws(() => B.joinWaitlist(db, cls, shira, NOW), (e) => e.code === 'no_declaration');
  db.prepare('UPDATE health_declarations SET submitted_at = ? WHERE trainee_id = ?').run(new Date(NOW - 366 * 24 * HOUR).toISOString(), ids[13]);
  assert.throws(() => B.joinWaitlist(db, cls, ids[13], NOW), (e) => e.code === 'no_declaration');
});

test('R-02/R-03 through the service: 7 days + 1 minute and at start are refused', () => {
  const { db, cls, ids } = setup();
  assert.throws(() => B.book(db, cls, ids[0], START - 7 * 24 * HOUR - MIN), (e) => e.code === 'too_early');
  assert.doesNotThrow(() => B.book(db, cls, ids[0], START - 7 * 24 * HOUR));
  assert.throws(() => B.book(db, cls, ids[1], START), (e) => e.code === 'started');
});

test('R-04/R-05: cancel at exactly 4:00 is free (entry back), at 3:59 needs confirm and keeps the entry', () => {
  const { db, cls, ids } = setup();
  B.book(db, cls, ids[0], NOW); B.book(db, cls, ids[1], NOW);
  B.cancel(db, cls, ids[0], {}, START - 4 * HOUR);
  assert.strictEqual(entriesLeft(db, ids[0], NOW), 10);
  assert.throws(() => B.cancel(db, cls, ids[1], {}, START - 4 * HOUR + MIN), (e) => e.code === 'confirm_late');
  B.cancel(db, cls, ids[1], { confirmLate: true }, START - 4 * HOUR + MIN);
  assert.strictEqual(entriesLeft(db, ids[1], NOW), 9);
  assert.throws(() => B.cancel(db, cls, ids[2], {}, NOW), (e) => e.code === 'not_booked');
});

test('R-03: cancelling at start is refused', () => {
  const { db, cls, ids } = setup();
  B.book(db, cls, ids[0], NOW);
  assert.throws(() => B.cancel(db, cls, ids[0], { confirmLate: true }, START), (e) => e.code === 'started');
});

test('R-15/R-07/R-16: waitlist takes no entry; promotion takes one, skips the ineligible, and the promoted trainee cancels free', () => {
  const { db, cls, ids } = setup();
  fill(db, cls, ids, 12);
  B.joinWaitlist(db, cls, ids[12], NOW);
  B.joinWaitlist(db, cls, ids[13], NOW);
  assert.strictEqual(entriesLeft(db, ids[12], NOW), 10, 'waitlist takes no entry');
  db.prepare('DELETE FROM health_declarations WHERE trainee_id = ?').run(ids[12]); // first in line becomes ineligible
  const r = B.cancel(db, cls, ids[0], {}, NOW);
  assert.strictEqual(r.promotedTraineeId, ids[13]);
  assert.strictEqual(entriesLeft(db, ids[13], NOW), 9);
  B.cancel(db, cls, ids[13], {}, START - MIN); // 1 minute before: still free (R-16)
  assert.strictEqual(entriesLeft(db, ids[13], NOW), 10);
});

test('R-06/R-21: no-show keeps the entry used; undo returns to booked', () => {
  const { db, cls, ids } = setup();
  B.book(db, cls, ids[0], NOW);
  const bid = db.prepare('SELECT id FROM bookings WHERE trainee_id = ?').get(ids[0]).id;
  B.adminMark(db, bid, 'no_show');
  assert.strictEqual(entriesLeft(db, ids[0], NOW), 9);
  B.adminMark(db, bid, 'booked');
  assert.strictEqual(db.prepare('SELECT status FROM bookings WHERE id = ?').get(bid).status, 'booked');
});

test('R-17: studio cancel returns every entry and clears the waitlist; the class stays cancelled', () => {
  const { db, cls, ids } = setup();
  fill(db, cls, ids, 12);
  B.joinWaitlist(db, cls, ids[12], NOW);
  assert.deepStrictEqual(B.studioCancel(db, cls, NOW), { refunded: 12, cleared: 1 });
  for (let i = 0; i < 12; i++) assert.strictEqual(entriesLeft(db, ids[i], NOW), 10);
  assert.throws(() => B.book(db, cls, ids[13], NOW), (e) => e.code === 'cancelled');
});

test('R-09 through the service: entries left but card expired on the class day -> "valid until" message', () => {
  const { db, cls, ids } = setup();
  db.prepare("UPDATE cards SET purchased_on = '2026-09-01' WHERE trainee_id = ?").run(ids[0]); // until 1 Jan 2027
  assert.throws(() => B.book(db, cls, ids[0], NOW), (e) => e.code === 'card_expired' && /בתוקף עד/.test(e.message));
});

test('R-15: promotion skips a trainee with 0 entries and one whose card expired', () => {
  const { db, cls, ids } = setup();
  fill(db, cls, ids, 12);
  for (const i of [12, 13, 14]) B.joinWaitlist(db, cls, ids[i], NOW);
  // ids[12]: all 10 entries used elsewhere (attended rows). ids[13]: card expired.
  for (let k = 0; k < 10; k++) {
    const c = Number(db.prepare("INSERT INTO classes (template_id, starts_at, duration_min, title, instructor) VALUES (2, ?, 55, 'p', 'y')").run(new Date(NOW - (k + 1) * 24 * HOUR).toISOString()).lastInsertRowid);
    db.prepare("INSERT INTO bookings (class_id, trainee_id, card_id, status) VALUES (?, ?, (SELECT id FROM cards WHERE trainee_id = ?), 'attended')").run(c, ids[12], ids[12]);
  }
  db.prepare("UPDATE cards SET purchased_on = '2026-01-01' WHERE trainee_id = ?").run(ids[13]);
  const r = B.cancel(db, cls, ids[0], {}, NOW);
  assert.strictEqual(r.promotedTraineeId, ids[14]);
});

test('R-07/R-09: a card valid until the class day can be used; one day less cannot', () => {
  const { db, cls, ids } = setup();
  // START is 2027-01-13; valid 4 months from purchase -> bought 2026-09-13 is valid through 2027-01-13.
  db.prepare("UPDATE cards SET purchased_on = '2026-09-13' WHERE trainee_id = ?").run(ids[0]);
  assert.doesNotThrow(() => B.book(db, cls, ids[0], NOW));
  db.prepare("UPDATE cards SET purchased_on = '2026-09-12' WHERE trainee_id = ?").run(ids[1]);
  assert.throws(() => B.book(db, cls, ids[1], NOW), B.RuleError);
});

test('Q-4: a late cancel plus a promotion uses two entries for one spot', () => {
  const { db, cls, ids } = setup();
  fill(db, cls, ids, 12);
  B.joinWaitlist(db, cls, ids[12], NOW);
  B.cancel(db, cls, ids[0], { confirmLate: true }, START - 2 * HOUR);
  assert.strictEqual(entriesLeft(db, ids[0], NOW), 9, 'late cancel keeps the entry used');
  assert.strictEqual(entriesLeft(db, ids[12], NOW), 9, 'promoted trainee pays one');
});

test('a spot marked attended before start still counts toward 12', () => {
  const { db, cls, ids } = setup();
  fill(db, cls, ids, 12);
  db.prepare("UPDATE bookings SET status = 'attended' WHERE trainee_id = ?").run(ids[0]);
  assert.throws(() => B.book(db, cls, ids[12], NOW), B.RuleError);
});
