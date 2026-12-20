'use strict';
// Pure business-rule checks (qa/business-rules.md). No database, no clock:
// every function gets `now` and the facts it needs. Times are ms instants.
const { fromIsrael, israelDate } = require('./time');

const HOUR = 3600000;
const DAY = 24 * HOUR;
const CAPACITY = 12;            // R-01
const BOOKING_WINDOW = 7 * DAY; // R-02 (real hours, A-12)
const FREE_CANCEL = 4 * HOUR;   // R-04
const CARD_ENTRIES = 10;        // R-08
const CARD_MONTHS = 4;          // R-09
const DECLARATION_MONTHS = 12;  // R-11 / A-29

const MSG = {
  started: 'השיעור כבר התחיל.',
  tooEarly: (opensAt) => `אפשר להירשם עד 7 ימים לפני השיעור. ההרשמה לשיעור הזה תיפתח ב-${opensAt}.`,
  full: 'השיעור מלא. אפשר להצטרף לרשימת ההמתנה.',
  noEntries: 'אין לך כניסות פנויות בכרטיסייה. פני למיכל לחידוש.',                       // R-07
  cardExpired: (until) => `הכרטיסייה בתוקף עד ${until}. השיעור אחרי התאריך הזה.`,        // R-09
  confirmLate: 'ביטול פחות מ-4 שעות לפני השיעור מוריד כניסה. לבטל בכל זאת?',              // R-05
  freeCancel: 'ביטלת בחינם. הכניסה חזרה לכרטיסייה.',                                      // R-04
  promotedCancel: 'עברת מרשימת ההמתנה, ולכן הביטול בחינם.',                               // R-16
  noDeclaration: 'לפני ההרשמה הראשונה צריך למלא הצהרת בריאות.',
  already: 'את כבר רשומה לשיעור הזה.',
  cancelled: 'השיעור בוטל על ידי הסטודיו.',                                               // R-17 (booking a cancelled class)
  studioCancelled: 'השיעור בוטל על ידי הסטודיו. הכניסה חזרה לכרטיסייה.',                  // R-17
};

// R-03: nothing changes at or after start.
function beforeStart(now, startsAt) { return now < startsAt; }

// R-02: bookable when start - now <= 7 days (exactly 7 days allowed).
function withinBookingWindow(now, startsAt) { return startsAt - now <= BOOKING_WINDOW; }

// R-04 / R-05 / R-16: 'free' or 'late'. Exactly 4:00 before is free.
function cancelKind(now, startsAt, wasPromoted) {
  if (wasPromoted) return 'free';                 // R-16: promoted trainee cancels free until start
  return startsAt - now >= FREE_CANCEL ? 'free' : 'late';
}

// Adds months to a YYYY-MM-DD date; a missing day becomes the month's last day.
function addMonths(dateStr, months) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return { y: target.getUTCFullYear(), m: target.getUTCMonth() + 1, d: Math.min(d, lastDay) };
}

// R-09: card valid through the end of the Israel calendar day 4 months after purchase.
// Returns the first instant at which the card is no longer valid.
function cardExpiresAt(purchasedOn) {
  const { y, m, d } = addMonths(purchasedOn, CARD_MONTHS);
  return fromIsrael(y, m, d + 1, 0, 0);
}
function cardValidFor(purchasedOn, startsAt) { return startsAt < cardExpiresAt(purchasedOn); }

// R-07: among cards valid at the class start with remaining >= 1, the one expiring first.
// cards: [{id, purchased_on, used, entries_total}]
function chooseCard(cards, startsAt) {
  const usable = cards
    .filter((c) => cardValidFor(c.purchased_on, startsAt) && c.entries_total - c.used >= 1)
    .sort((a, b) => cardExpiresAt(a.purchased_on) - cardExpiresAt(b.purchased_on) || a.id - b.id);
  return usable[0] || null;
}

// R-11 / A-29: same convention as R-09 - valid through the end of the Israel calendar day
// 12 months after submission (29 Feb -> 28 Feb next year).
function declarationValidUntil(submittedAt) {
  const { y, m, d } = addMonths(israelDate(Date.parse(submittedAt)), DECLARATION_MONTHS);
  return fromIsrael(y, m, d + 1, 0, 0);
}
function declarationValid(submittedAt, now) {
  if (!submittedAt) return false;
  return now < declarationValidUntil(submittedAt);
}

// R-01: can one more trainee be booked?
function hasSpace(bookedCount, capacity = CAPACITY) { return bookedCount < capacity; }

module.exports = {
  CAPACITY, BOOKING_WINDOW, FREE_CANCEL, CARD_ENTRIES, HOUR, DAY, MSG,
  beforeStart, withinBookingWindow, cancelKind, addMonths, cardExpiresAt, cardValidFor,
  chooseCard, declarationValid, declarationValidUntil, hasSpace,
};
