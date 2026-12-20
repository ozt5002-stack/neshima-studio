'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('../src/rules');
const { fromIsrael } = require('../src/time');

const MIN = 60000;
const start = fromIsrael(2027, 2, 10, 9, 0);

test('R-02: exactly 7 days before is bookable, 7 days + 1 minute is not', () => {
  assert.strictEqual(R.withinBookingWindow(start - R.BOOKING_WINDOW, start), true);
  assert.strictEqual(R.withinBookingWindow(start - R.BOOKING_WINDOW - MIN, start), false);
});

test('R-03: 1 ms before start is allowed, at start is not', () => {
  assert.strictEqual(R.beforeStart(start - 1, start), true);
  assert.strictEqual(R.beforeStart(start, start), false);
});

test('R-04/R-05: exactly 4:00 before is free, 3:59 is late', () => {
  assert.strictEqual(R.cancelKind(start - 4 * R.HOUR, start, false), 'free');
  assert.strictEqual(R.cancelKind(start - 4 * R.HOUR + MIN, start, false), 'late');
});

test('R-16: promoted trainee cancels free even 1 minute before start', () => {
  assert.strictEqual(R.cancelKind(start - MIN, start, true), 'free');
});

test('R-01: 11 booked has space, 12 booked is full', () => {
  assert.strictEqual(R.hasSpace(11), true);
  assert.strictEqual(R.hasSpace(12), false);
});

test('R-09: card bought 2026-12-20 is valid all of 2027-04-20, not at 2027-04-21 00:00', () => {
  assert.strictEqual(R.cardValidFor('2026-12-20', fromIsrael(2027, 4, 20, 23, 59)), true);
  assert.strictEqual(R.cardValidFor('2026-12-20', fromIsrael(2027, 4, 21, 0, 0)), false);
});

test('R-09: month end - bought 31 Oct 2026 is valid through 28 Feb 2027', () => {
  assert.deepStrictEqual(R.addMonths('2026-10-31', 4), { y: 2027, m: 2, d: 28 });
  assert.strictEqual(R.cardValidFor('2026-10-31', fromIsrael(2027, 2, 28, 20, 0)), true);
  assert.strictEqual(R.cardValidFor('2026-10-31', fromIsrael(2027, 3, 1, 8, 0)), false);
});

test('R-07: remaining 1 is usable, 0 is not; the card that expires first is chosen', () => {
  const cards = [
    { id: 1, purchased_on: '2027-01-15', entries_total: 10, used: 9 },
    { id: 2, purchased_on: '2026-12-01', entries_total: 10, used: 10 },
    { id: 3, purchased_on: '2027-02-01', entries_total: 10, used: 0 },
  ];
  assert.strictEqual(R.chooseCard(cards, start).id, 1);
  assert.strictEqual(R.chooseCard([{ id: 2, purchased_on: '2026-12-01', entries_total: 10, used: 10 }], start), null);
});

test('R-11: declaration valid through the Israel day 12 months later, not the next day', () => {
  const sub = new Date(fromIsrael(2026, 2, 10, 9, 0)).toISOString();
  assert.strictEqual(R.declarationValid(sub, fromIsrael(2027, 2, 10, 23, 59)), true);
  assert.strictEqual(R.declarationValid(sub, fromIsrael(2027, 2, 11, 0, 0)), false);
  assert.strictEqual(R.declarationValid(null, start), false);
});

test('R-11: submitted 29 Feb 2028 is valid through 28 Feb 2029, not 1 Mar', () => {
  const sub = new Date(fromIsrael(2028, 2, 29, 12, 0)).toISOString();
  assert.strictEqual(R.declarationValid(sub, fromIsrael(2029, 2, 28, 22, 0)), true);
  assert.strictEqual(R.declarationValid(sub, fromIsrael(2029, 3, 1, 0, 0)), false);
});

test('R-09: leap year - bought 31 Oct 2027 is valid through 29 Feb 2028', () => {
  assert.deepStrictEqual(R.addMonths('2027-10-31', 4), { y: 2028, m: 2, d: 29 });
  assert.strictEqual(R.cardValidFor('2027-10-31', fromIsrael(2028, 2, 29, 20, 0)), true);
  assert.strictEqual(R.cardValidFor('2027-10-31', fromIsrael(2028, 3, 1, 8, 0)), false);
});

test('R-07: a card expired at class start is skipped; equal expiry -> lowest id', () => {
  const expired = { id: 1, purchased_on: '2026-09-01', entries_total: 10, used: 0 }; // until 1 Jan 2027
  const a = { id: 3, purchased_on: '2027-01-20', entries_total: 10, used: 0 };
  const b = { id: 2, purchased_on: '2027-01-20', entries_total: 10, used: 5 };
  assert.strictEqual(R.chooseCard([expired], start), null);
  assert.strictEqual(R.chooseCard([expired, a, b], start).id, 2);
});

test('refusal texts match qa/business-rules.md', () => {
  const fs = require('node:fs');
  const rules = fs.readFileSync(require('node:path').join(__dirname, '..', 'qa', 'business-rules.md'), 'utf8');
  for (const t of [R.MSG.started, R.MSG.full, R.MSG.noEntries, R.MSG.noDeclaration, R.MSG.already, R.MSG.confirmLate, R.MSG.freeCancel, R.MSG.promotedCancel, R.MSG.studioCancelled]) {
    assert.ok(rules.includes(t), t);
  }
});
