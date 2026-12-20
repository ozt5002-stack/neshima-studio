'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { openDb } = require('../src/db');
const { seed } = require('../src/seed');
const { ensureClasses } = require('../src/schedule');
const { fromIsrael, israelParts, israelWeekday } = require('../src/time');

function db0() { const db = openDb(':memory:'); seed(db); return db; }

test('generation is idempotent', () => {
  const db = db0();
  const now = fromIsrael(2027, 1, 10, 12, 0);
  const first = ensureClasses(db, now);
  assert.ok(first > 0);
  assert.strictEqual(ensureClasses(db, now), 0);
});

test('8 days of a full week = 14 classes + the repeated weekday ones, none on Saturday (R-10)', () => {
  const db = db0();
  ensureClasses(db, fromIsrael(2027, 1, 10, 0, 1)); // Sunday
  const rows = db.prepare('SELECT starts_at FROM classes').all();
  assert.strictEqual(rows.length, 14 + 2); // next Sunday's 2 classes again
  for (const r of rows) assert.notStrictEqual(israelWeekday(Date.parse(r.starts_at)), 6);
});

test('a 08:30 class stays 08:30 Israel time across both clock changes', () => {
  // Israel DST 2027: starts Fri 26 Mar, ends Sun 31 Oct.
  for (const [y, m, d] of [[2027, 3, 21], [2027, 10, 26]]) {
    const db = db0();
    ensureClasses(db, fromIsrael(y, m, d, 0, 1));
    for (const r of db.prepare('SELECT starts_at, template_id FROM classes').all()) {
      const t = db.prepare('SELECT local_time FROM class_templates WHERE id = ?').get(r.template_id);
      const p = israelParts(Date.parse(r.starts_at));
      assert.strictEqual(`${String(p.hh).padStart(2, '0')}:${String(p.mm).padStart(2, '0')}`, t.local_time, r.starts_at);
    }
  }
});
