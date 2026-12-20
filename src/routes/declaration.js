'use strict';
// T-07: health declaration (R-11, R-12, R-13). Answers leave the server only on admin routes.
const { handle, requireTrainee, requireAdmin } = require('../app');
const R = require('../rules');
const { entriesLeft, cardsWithUse } = require('../cards');

const FIELDS = ['pregnant', 'injury', 'surgeryLastYear', 'bloodPressure'];

function mount(app, { db }) {
  app.get('/api/me', handle((req) => {
    const id = requireTrainee(req);
    const t = db.prepare('SELECT first_name, last_initial, show_name FROM trainees WHERE id = ?').get(id);
    const d = db.prepare('SELECT submitted_at FROM health_declarations WHERE trainee_id = ?').get(id);
    const cards = cardsWithUse(db, id).map((c) => ({
      purchasedOn: c.purchased_on, left: c.entries_total - c.used,
      validUntil: new Date(R.cardExpiresAt(c.purchased_on) - 1).toISOString(),
      valid: Date.now() < R.cardExpiresAt(c.purchased_on),
    }));
    return {
      firstName: t.first_name, showName: !!t.show_name, entriesLeft: entriesLeft(db, id), cards,
      declaration: { valid: R.declarationValid(d && d.submitted_at, Date.now()), submittedAt: d ? d.submitted_at : null },
    };
  }));

  app.post('/api/declaration', handle((req) => {
    const id = requireTrainee(req);
    const b = req.body || {};
    if (b.consent !== true) throw Object.assign(new Error(), { userMessage: 'כדי לשלוח צריך לאשר את הודעת הפרטיות.' });
    for (const f of FIELDS) {
      if (typeof b[f] !== 'boolean') throw Object.assign(new Error(), { userMessage: 'צריך לענות כן או לא על כל השאלות.' });
    }
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO health_declarations (trainee_id, pregnant, injury, surgery_last_year, blood_pressure, consent_at, submitted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(trainee_id) DO UPDATE SET pregnant = excluded.pregnant, injury = excluded.injury,
        surgery_last_year = excluded.surgery_last_year, blood_pressure = excluded.blood_pressure,
        consent_at = excluded.consent_at, submitted_at = excluded.submitted_at`)
      .run(id, +b.pregnant, +b.injury, +b.surgeryLastYear, +b.bloodPressure, now, now);
    return { ok: true, message: 'ההצהרה נשמרה. רק מיכל רואה את התשובות.' };
  }));

  // R-13: the only route that sends the answers. Admin session required.
  app.get('/api/admin/trainees/:id/declaration', handle((req) => {
    requireAdmin(req);
    const d = db.prepare('SELECT pregnant, injury, surgery_last_year, blood_pressure, submitted_at FROM health_declarations WHERE trainee_id = ?').get(Number(req.params.id));
    if (!d) throw Object.assign(new Error(), { userMessage: 'אין הצהרה.', status: 404 });
    return { pregnant: !!d.pregnant, injury: !!d.injury, surgeryLastYear: !!d.surgery_last_year, bloodPressure: !!d.blood_pressure, submittedAt: d.submitted_at };
  }));
}

module.exports = { mount };
