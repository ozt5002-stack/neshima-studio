'use strict';
// Fake demo data only - this repo is public (architecture §6).
const { tx, openDb, dbFile } = require('./db');
const { israelDate } = require('./time');

const TEMPLATES = [
  // weekday 0=Sun..5=Fri; 14 classes a week, none on Saturday (R-10)
  [0, '08:30', 55, 'פילאטיס מכשירים', 'מיכל'], [0, '19:00', 60, 'יוגה', 'נועה'],
  [1, '09:00', 55, 'פילאטיס מזרן', 'מיכל'], [1, '19:30', 55, 'פילאטיס מכשירים', 'מיכל'],
  [2, '08:30', 60, 'יוגה', 'נועה'], [2, '18:00', 55, 'פילאטיס מזרן', 'מיכל'], [2, '20:00', 60, 'יוגה', 'נועה'],
  [3, '09:00', 55, 'פילאטיס מכשירים', 'מיכל'], [3, '19:00', 55, 'פילאטיס מזרן', 'מיכל'],
  [4, '08:30', 60, 'יוגה', 'נועה'], [4, '18:30', 55, 'פילאטיס מכשירים', 'מיכל'], [4, '20:00', 55, 'פילאטיס מזרן', 'מיכל'],
  [5, '08:00', 55, 'פילאטיס מזרן', 'מיכל'], [5, '09:30', 60, 'יוגה', 'נועה'],
];

const TRAINEES = [
  // phone, first name, last initial, show_name, has declaration, card bought N days ago
  ['0500000001', 'דנה', 'ל', 1, true, 10],
  ['0500000002', 'רוני', 'כ', 0, true, 30],
  ['0500000003', 'שירה', 'א', 1, false, 2],   // new trainee: no declaration yet
  ['0500000004', 'יעל', 'מ', 0, true, 115],   // card about to expire
];

function seed(db, now = Date.now()) {
  return tx(db, () => {
    if (db.prepare('SELECT COUNT(*) n FROM class_templates').get().n > 0) return false;
    const t = db.prepare('INSERT INTO class_templates (weekday, local_time, duration_min, title, instructor) VALUES (?,?,?,?,?)');
    for (const row of TEMPLATES) t.run(...row);
    const tr = db.prepare('INSERT INTO trainees (phone, first_name, last_initial, show_name) VALUES (?,?,?,?)');
    const decl = db.prepare(`INSERT INTO health_declarations
      (trainee_id, pregnant, injury, surgery_last_year, blood_pressure, consent_at, submitted_at) VALUES (?,?,?,?,?,?,?)`);
    const card = db.prepare('INSERT INTO cards (trainee_id, purchased_on) VALUES (?, ?)');
    const iso = new Date(now).toISOString();
    TRAINEES.forEach(([phone, name, initial, show, hasDecl, daysAgo], i) => {
      const id = Number(tr.run(phone, name, initial, show).lastInsertRowid);
      if (hasDecl) decl.run(id, i === 1 ? 1 : 0, 0, 0, 0, iso, iso);
      card.run(id, israelDate(now - daysAgo * 86400000));
    });
    return true;
  });
}

if (require.main === module) {
  const db = openDb(dbFile());
  console.log(seed(db) ? 'seeded fake demo data' : 'already seeded');
}

module.exports = { seed, TEMPLATES, TRAINEES };
