'use strict';
const { createApp } = require('./app');
const { openDb, dbFile } = require('./db');
const { seed } = require('./seed');
const { ensureClasses } = require('./schedule');

const PORT = Number(process.env.PORT || 3000);
const HOST = '127.0.0.1'; // local only (architecture §6)

if (process.env.NODE_ENV === 'production') {
  // A-30 / architecture §6: the console code stub and the fake seed must never run in production.
  console.error('This local build has no SMS provider. Refusing to start with NODE_ENV=production.');
  process.exit(1);
}

// Local stand-in for SMS (A-30).
function consoleSms(phone, code) {
  if (process.env.NODE_ENV === 'production') throw new Error('console SMS stub must not run in production');
  console.log(`[SMS stub] code for ${phone.slice(0, 3)}****${phone.slice(-3)}: ${code}`);
}

const db = openDb(dbFile());
seed(db);
ensureClasses(db);
require('./auth').purgeExpired(db);
const routes = [require('./routes/schedule').mount, require('./routes/declaration').mount, require('./routes/bookings').mount, require('./routes/admin').mount, require('./routes/assistant').mount];
const app = createApp({ db, adminPassword: process.env.ADMIN_PASSWORD, sendCode: consoleSms, routes });
app.listen(PORT, HOST, () => console.log(`Neshima studio running at http://${HOST}:${PORT}`));
