'use strict';
const { fromIsrael, israelParts } = require('./time');
const { tx } = require('./db');

const DAYS_AHEAD = 8;

// Creates the concrete classes for the next 8 Israel calendar days from the weekly
// templates (architecture D-11). Idempotent thanks to UNIQUE (template_id, starts_at).
function ensureClasses(db, now = Date.now()) {
  return tx(db, () => {
    const templates = db.prepare('SELECT * FROM class_templates').all();
    const insert = db.prepare(`INSERT INTO classes
      (template_id, starts_at, duration_min, title, instructor) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (template_id, starts_at) DO NOTHING`);
    const today = israelParts(now);
    let created = 0;
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const day = new Date(Date.UTC(today.y, today.m - 1, today.d + i));
      const weekday = day.getUTCDay();
      for (const t of templates) {
        if (t.weekday !== weekday) continue;
        if (weekday === 6) continue; // R-10, also blocked by the table CHECK
        const [hh, mm] = t.local_time.split(':').map(Number);
        const startsAt = new Date(fromIsrael(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), hh, mm)).toISOString();
        created += Number(insert.run(t.id, startsAt, t.duration_min, t.title, t.instructor).changes);
      }
    }
    return created;
  });
}

module.exports = { ensureClasses, DAYS_AHEAD };
