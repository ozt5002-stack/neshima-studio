'use strict';
// T-08: book, waitlist, cancel (R-01..R-07, R-09, R-11, R-15..R-17). All checks in src/booking.js.
const { handle, requireTrainee } = require('../app');
const B = require('../booking');
const R = require('../rules');

function classId(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw Object.assign(new Error(), { userMessage: 'שיעור לא תקין.' });
  return id;
}

function mount(app, { db }) {
  app.post('/api/classes/:id/book', handle((req) => {
    B.book(db, classId(req), requireTrainee(req));
    return { ok: true, message: 'נרשמת! ירדה כניסה אחת מהכרטיסייה.' };
  }));
  app.post('/api/classes/:id/waitlist', handle((req) => {
    B.joinWaitlist(db, classId(req), requireTrainee(req));
    return { ok: true, message: 'נכנסת לרשימת ההמתנה. אם יתפנה מקום תועברי אוטומטית ותרד כניסה.' };
  }));
  app.get('/api/classes/:id/cancel-preview', handle((req) => B.cancelPreview(db, classId(req), requireTrainee(req))));
  app.post('/api/classes/:id/cancel', handle((req) => {
    const r = B.cancel(db, classId(req), requireTrainee(req), { confirmLate: req.body.confirmLate === true });
    const message = {
      waitlist_left: 'יצאת מרשימת ההמתנה.',
      cancelled_free: r.promotedFree ? `${R.MSG.promotedCancel} ${R.MSG.freeCancel}` : R.MSG.freeCancel,
      cancelled_late: 'הביטול נקלט. בגלל שהוא פחות מ-4 שעות לפני השיעור, הכניסה לא חוזרת.',
    }[r.status];
    return { ok: true, message };
  }));
}

module.exports = { mount };
