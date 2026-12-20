'use strict';
// Card balance helpers (R-07, R-08, R-09). Used entries are counted, never stored.
const R = require('./rules');

const HOLDS_ENTRY = "('booked','cancelled_late','attended','no_show')";

function cardsWithUse(db, traineeId) {
  return db.prepare(`SELECT c.id, c.purchased_on, c.entries_total,
      (SELECT COUNT(*) FROM bookings b WHERE b.card_id = c.id AND b.status IN ${HOLDS_ENTRY}) AS used
    FROM cards c WHERE c.trainee_id = ?`).all(traineeId);
}

// Free entries on cards that are still valid now.
function entriesLeft(db, traineeId, now = Date.now()) {
  return cardsWithUse(db, traineeId)
    .filter((c) => now < R.cardExpiresAt(c.purchased_on))
    .reduce((sum, c) => sum + Math.max(0, c.entries_total - c.used), 0);
}

module.exports = { cardsWithUse, entriesLeft, HOLDS_ENTRY };
