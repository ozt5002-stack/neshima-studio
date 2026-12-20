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

test('R-11: declaration valid up to 12 months, not after', () => {
  const sub = new Date(Date.UTC(2026, 1, 10, 7, 0)).toISOString();
  assert.strictEqual(R.declarationValid(sub, Date.UTC(2027, 1, 10, 6, 59)), true);
  assert.strictEqual(R.declarationValid(sub, Date.UTC(2027, 1, 10, 7, 0)), false);
  assert.strictEqual(R.declarationValid(null, start), false);
});
