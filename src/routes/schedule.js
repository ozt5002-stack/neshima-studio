'use strict';
// T-06: schedule with counts and opt-in names (R-02, R-13, R-14).
const { handle, requireTrainee } = require('../app');
const { ensureClasses } = require('../schedule');
const R = require('../rules');

function scheduleFor(db, traineeId, now = Date.now()) {
  ensureClasses(db, now);
  const classes = db.prepare('SELECT * FROM classes WHERE starts_at > ? ORDER BY starts_at').all(new Date(now).toISOString());
  const names = db.prepare(`SELECT t.first_name, t.last_initial FROM bookings b JOIN trainees t ON t.id = b.trainee_id
    WHERE b.class_id = ? AND b.status = 'booked' AND t.show_name = 1 ORDER BY b.id`);
  const counts = db.prepare(`SELECT
      SUM(status = 'booked') AS booked, SUM(status = 'waitlist') AS waitlist FROM bookings WHERE class_id = ?`);
  const mine = db.prepare("SELECT status, promoted_at FROM bookings WHERE class_id = ? AND trainee_id = ? AND status IN ('booked','waitlist','refunded_studio')");
  return classes
    .filter((c) => R.withinBookingWindow(now, Date.parse(c.starts_at)))
    .map((c) => {
      const n = counts.get(c.id);
      const m = mine.get(c.id, traineeId);
      return {
        id: c.id, startsAt: c.starts_at, durationMin: c.duration_min, title: c.title, instructor: c.instructor,
        capacity: c.capacity, cancelled: !!c.cancelled,
        booked: n.booked || 0, waitlist: n.waitlist || 0,
        names: names.all(c.id).map((t) => (t.last_initial ? `${t.first_name} ${t.last_initial}.` : t.first_name)),
        myStatus: m ? m.status : null,
      };
    });
}

function mount(app, { db }) {
  app.get('/api/classes', handle((req) => ({ classes: scheduleFor(db, requireTrainee(req)) })));
  app.patch('/api/me', handle((req) => {
    const id = requireTrainee(req);
    if (typeof req.body.showName !== 'boolean') throw Object.assign(new Error(), { userMessage: 'ערך לא תקין.' });
    db.prepare('UPDATE trainees SET show_name = ? WHERE id = ?').run(req.body.showName ? 1 : 0, id);
    return { ok: true };
  }));
}

module.exports = { mount, scheduleFor };
