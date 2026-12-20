'use strict';
// Booking service (architecture D-3): every state change is ONE synchronous function inside
// BEGIN IMMEDIATE, doing all checks inside the transaction.
const { tx } = require('./db');
const R = require('./rules');

const { cardsWithUse, entriesLeft } = require('./cards');

class RuleError extends Error {
  constructor(message, code) { super(message); this.code = code; this.userMessage = message; }
}

function getClass(db, classId) {
  const c = db.prepare('SELECT * FROM classes WHERE id = ?').get(classId);
  if (!c) throw new RuleError('השיעור לא נמצא.', 'not_found');
  return { ...c, start: Date.parse(c.starts_at) };
}

function declarationOk(db, traineeId, now) {
  const d = db.prepare('SELECT submitted_at FROM health_declarations WHERE trainee_id = ?').get(traineeId);
  return R.declarationValid(d && d.submitted_at, now);
}

function bookedCount(db, classId) {
  return db.prepare("SELECT COUNT(*) n FROM bookings WHERE class_id = ? AND status IN ('booked','attended','no_show')").get(classId).n; // every row that holds a spot
}

function activeRow(db, classId, traineeId) {
  return db.prepare("SELECT * FROM bookings WHERE class_id = ? AND trainee_id = ? AND status IN ('booked','waitlist','attended','no_show')").get(classId, traineeId);
}

// Common checks for booking and joining the waitlist (R-02, R-03, R-07, R-09, R-11, R-15).
function checkEligible(db, cls, traineeId, now) {
  if (cls.cancelled) throw new RuleError(R.MSG.cancelled, 'cancelled');
  if (!R.beforeStart(now, cls.start)) throw new RuleError(R.MSG.started, 'started');
  if (!R.withinBookingWindow(now, cls.start)) {
    const opens = new Date(cls.start - R.BOOKING_WINDOW).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });
    throw new RuleError(R.MSG.tooEarly(opens), 'too_early');
  }
  if (!declarationOk(db, traineeId, now)) throw new RuleError(R.MSG.noDeclaration, 'no_declaration');
  if (activeRow(db, cls.id, traineeId)) throw new RuleError(R.MSG.already, 'already');
  const cards = cardsWithUse(db, traineeId);
  const card = R.chooseCard(cards, cls.start);
  if (!card) {
    // R-09 vs R-07: entries exist but no card is valid on the class day -> say until when.
    const withEntries = cards.filter((c) => c.entries_total - c.used >= 1);
    if (withEntries.length) {
      const last = Math.max(...withEntries.map((c) => R.cardExpiresAt(c.purchased_on)));
      const until = new Date(last - 1).toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem' });
      throw new RuleError(R.MSG.cardExpired(until), 'card_expired');
    }
    throw new RuleError(R.MSG.noEntries, 'no_entries');
  }
  return card;
}

// Book a spot; when full, returns {full:true} so the page can offer the waitlist (R-01).
function book(db, classId, traineeId, now = Date.now()) {
  return tx(db, () => {
    const cls = getClass(db, classId);
    const card = checkEligible(db, cls, traineeId, now);
    if (!R.hasSpace(bookedCount(db, classId), cls.capacity)) throw new RuleError(R.MSG.full, 'full');
    db.prepare("INSERT INTO bookings (class_id, trainee_id, card_id, status) VALUES (?, ?, ?, 'booked')").run(classId, traineeId, card.id);
    return { status: 'booked', cardId: card.id };
  });
}

// Join the waitlist: same eligibility, takes no entry (R-07, R-15).
function joinWaitlist(db, classId, traineeId, now = Date.now()) {
  return tx(db, () => {
    const cls = getClass(db, classId);
    checkEligible(db, cls, traineeId, now);
    if (R.hasSpace(bookedCount(db, classId), cls.capacity)) throw new RuleError('יש מקום פנוי בשיעור, אפשר להירשם ישירות.', 'has_space');
    db.prepare("INSERT INTO bookings (class_id, trainee_id, card_id, status) VALUES (?, ?, NULL, 'waitlist')").run(classId, traineeId);
    return { status: 'waitlist' };
  });
}

// R-15 / R-26: move the first eligible waitlisted trainee in. Must run inside a tx.
function promote(db, cls, now) {
  if (cls.cancelled || !R.beforeStart(now, cls.start)) return null;
  if (!R.hasSpace(bookedCount(db, cls.id), cls.capacity)) return null;
  const waiting = db.prepare("SELECT * FROM bookings WHERE class_id = ? AND status = 'waitlist' ORDER BY id").all(cls.id);
  for (const w of waiting) {
    if (!declarationOk(db, w.trainee_id, now)) continue;
    const card = R.chooseCard(cardsWithUse(db, w.trainee_id), cls.start);
    if (!card) continue;
    db.prepare("UPDATE bookings SET status = 'booked', card_id = ?, promoted_at = ? WHERE id = ?").run(card.id, new Date(now).toISOString(), w.id);
    return w.trainee_id;
  }
  return null;
}

// Preview what a cancel would cost (for the confirm step, R-05).
function cancelPreview(db, classId, traineeId, now = Date.now()) {
  const cls = getClass(db, classId);
  const row = activeRow(db, classId, traineeId);
  if (!row || !['booked', 'waitlist'].includes(row.status)) throw new RuleError('אין לך הרשמה פעילה לשיעור הזה.', 'not_booked');
  if (!R.beforeStart(now, cls.start)) throw new RuleError(R.MSG.started, 'started');
  if (row.status === 'waitlist') return { kind: 'free', waitlist: true };
  return { kind: R.cancelKind(now, cls.start, !!row.promoted_at), waitlist: false };
}

// Cancel a booking or leave the waitlist. A late cancel needs confirmLate = true (R-05).
function cancel(db, classId, traineeId, { confirmLate = false } = {}, now = Date.now()) {
  return tx(db, () => {
    const cls = getClass(db, classId);
    const row = activeRow(db, classId, traineeId);
    if (!row || !['booked', 'waitlist'].includes(row.status)) throw new RuleError('אין לך הרשמה פעילה לשיעור הזה.', 'not_booked');
    if (!R.beforeStart(now, cls.start)) throw new RuleError(R.MSG.started, 'started');
    const at = new Date(now).toISOString();
    if (row.status === 'waitlist') {
      db.prepare("UPDATE bookings SET status = 'waitlist_left', cancelled_at = ? WHERE id = ?").run(at, row.id);
      return { status: 'waitlist_left' };
    }
    const kind = R.cancelKind(now, cls.start, !!row.promoted_at);
    if (kind === 'late' && !confirmLate) {
      throw new RuleError(R.MSG.confirmLate, 'confirm_late');
    }
    const status = kind === 'free' ? 'cancelled_free' : 'cancelled_late';
    db.prepare('UPDATE bookings SET status = ?, cancelled_at = ? WHERE id = ?').run(status, at, row.id);
    const promoted = promote(db, cls, now);
    return { status, promotedFree: !!row.promoted_at, promotedTraineeId: promoted };
  });
}

// Admin: mark attended / no_show, or undo back to booked (R-06, R-21). Entry stays used.
function adminMark(db, bookingId, mark) {
  if (!['attended', 'no_show', 'booked'].includes(mark)) throw new RuleError('סימון לא חוקי.', 'bad_mark');
  return tx(db, () => {
    const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
    if (!row || !['booked', 'attended', 'no_show'].includes(row.status)) throw new RuleError('אפשר לסמן רק הרשמה פעילה.', 'bad_row');
    db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(mark, bookingId);
    return { status: mark };
  });
}

// Admin: studio cancels a class (R-17): entries returned, waitlist cleared.
function studioCancel(db, classId, now = Date.now()) {
  return tx(db, () => {
    const cls = getClass(db, classId);
    if (cls.cancelled) return { already: true };
    const at = new Date(now).toISOString();
    db.prepare('UPDATE classes SET cancelled = 1 WHERE id = ?').run(classId);
    const refunded = db.prepare("UPDATE bookings SET status = 'refunded_studio', cancelled_at = ? WHERE class_id = ? AND status IN ('booked','attended','no_show')").run(at, classId).changes;
    const cleared = db.prepare("UPDATE bookings SET status = 'waitlist_cleared', cancelled_at = ? WHERE class_id = ? AND status = 'waitlist'").run(at, classId).changes;
    return { refunded: Number(refunded), cleared: Number(cleared) };
  });
}

module.exports = { RuleError, book, joinWaitlist, cancel, cancelPreview, adminMark, studioCancel, cardsWithUse, entriesLeft, bookedCount, declarationOk };
