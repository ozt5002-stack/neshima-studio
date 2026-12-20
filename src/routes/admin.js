'use strict';
// T-09: admin screen (R-06, R-12, R-13, R-17, R-21). Every route requires the admin session.
const { handle, requireAdmin } = require('../app');
const B = require('../booking');
const { ensureClasses } = require('../schedule');
const { israelDate } = require('../time');

const bad = (m) => Object.assign(new Error(), { userMessage: m });

function mount(app, { db }) {
  app.get('/api/admin/classes', handle((req) => {
    requireAdmin(req);
    const now = Date.now();
    ensureClasses(db, now);
    const classes = db.prepare('SELECT * FROM classes WHERE starts_at > ? ORDER BY starts_at').all(new Date(now - 12 * 3600000).toISOString());
    const people = db.prepare(`SELECT b.id, b.status, b.promoted_at, t.id AS trainee_id, t.first_name, t.last_initial, t.phone,
        (h.pregnant + h.injury + h.surgery_last_year + h.blood_pressure) > 0 AS flag, h.id IS NOT NULL AS has_decl
      FROM bookings b JOIN trainees t ON t.id = b.trainee_id LEFT JOIN health_declarations h ON h.trainee_id = t.id
      WHERE b.class_id = ? AND b.status IN ('booked','waitlist','attended','no_show') ORDER BY b.status = 'waitlist', b.id`);
    return {
      classes: classes.map((c) => ({
        id: c.id, startsAt: c.starts_at, title: c.title, instructor: c.instructor, cancelled: !!c.cancelled,
        people: people.all(c.id).map((p) => ({
          bookingId: p.id, status: p.status, traineeId: p.trainee_id, name: p.last_initial ? `${p.first_name} ${p.last_initial}.` : p.first_name,
          phone: p.phone, healthFlag: !!p.flag, hasDeclaration: !!p.has_decl,
        })),
      })),
    };
  }));

  // The declaration answers themselves: GET /api/admin/trainees/:id/declaration in routes/declaration.js (R-13).

  app.post('/api/admin/bookings/:id/mark', handle((req) => {
    requireAdmin(req);
    return B.adminMark(db, Number(req.params.id), req.body.mark);
  }));

  app.post('/api/admin/classes/:id/cancel', handle((req) => {
    requireAdmin(req);
    const cls = db.prepare('SELECT starts_at, cancelled FROM classes WHERE id = ?').get(Number(req.params.id));
    if (!cls) throw bad('שיעור לא נמצא.');
    if (cls.cancelled) throw bad('השיעור כבר בוטל.');
    if (Date.parse(cls.starts_at) <= Date.now()) throw bad('אי אפשר לבטל שיעור שכבר התחיל או עבר.');
    return B.studioCancel(db, Number(req.params.id));
  }));

  app.get('/api/admin/trainees', handle((req) => {
    requireAdmin(req);
    return { trainees: db.prepare('SELECT id, first_name, last_initial, phone FROM trainees ORDER BY first_name').all() };
  }));

  app.post('/api/admin/trainees', handle((req) => {
    requireAdmin(req);
    const { normalizePhone } = require('../auth');
    const phone = normalizePhone(req.body.phone);
    const first = String(req.body.firstName || '').trim().slice(0, 30);
    const initial = String(req.body.lastInitial || '').trim().slice(0, 2);
    if (!first) throw bad('צריך שם פרטי.');
    if (db.prepare('SELECT 1 FROM trainees WHERE phone = ?').get(phone)) throw bad('המספר כבר רשום.');
    const r = db.prepare('INSERT INTO trainees (phone, first_name, last_initial) VALUES (?, ?, ?)').run(phone, first, initial);
    return { ok: true, id: Number(r.lastInsertRowid) };
  }));

  // Record a card sale (A-25): payment happens outside the system.
  app.post('/api/admin/trainees/:id/cards', handle((req) => {
    requireAdmin(req);
    const id = Number(req.params.id);
    if (!db.prepare('SELECT 1 FROM trainees WHERE id = ?').get(id)) throw bad('מתאמנת לא נמצאה.');
    const purchasedOn = req.body.purchasedOn || israelDate(Date.now());
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(purchasedOn);
    const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (!d || d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) throw bad('תאריך לא תקין.');
    if (purchasedOn > israelDate(Date.now())) throw bad('תאריך הקנייה לא יכול להיות בעתיד.');
    db.prepare('INSERT INTO cards (trainee_id, purchased_on) VALUES (?, ?)').run(id, purchasedOn);
    return { ok: true, message: 'כרטיסייה של 10 כניסות נוספה.' };
  }));
}

module.exports = { mount };
