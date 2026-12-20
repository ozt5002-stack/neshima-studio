'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS trainees (
  id INTEGER PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_initial TEXT NOT NULL DEFAULT '',
  show_name INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS health_declarations (
  id INTEGER PRIMARY KEY,
  trainee_id INTEGER NOT NULL UNIQUE REFERENCES trainees(id),
  pregnant INTEGER NOT NULL,
  injury INTEGER NOT NULL,
  surgery_last_year INTEGER NOT NULL,
  blood_pressure INTEGER NOT NULL,
  consent_at TEXT NOT NULL,
  submitted_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cards (
  id INTEGER PRIMARY KEY,
  trainee_id INTEGER NOT NULL REFERENCES trainees(id),
  purchased_on TEXT NOT NULL,             -- YYYY-MM-DD, Israel date
  entries_total INTEGER NOT NULL DEFAULT 10
);
CREATE TABLE IF NOT EXISTS class_templates (
  id INTEGER PRIMARY KEY,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 5), -- 0=Sun..5=Fri, never Saturday (R-10)
  local_time TEXT NOT NULL,               -- HH:MM Israel
  duration_min INTEGER NOT NULL,
  title TEXT NOT NULL,
  instructor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS classes (
  id INTEGER PRIMARY KEY,
  template_id INTEGER NOT NULL REFERENCES class_templates(id),
  starts_at TEXT NOT NULL,                -- ISO instant (UTC)
  duration_min INTEGER NOT NULL,
  title TEXT NOT NULL,
  instructor TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 12,
  cancelled INTEGER NOT NULL DEFAULT 0,
  UNIQUE (template_id, starts_at)
);
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY,                 -- also the waitlist order (R-15)
  class_id INTEGER NOT NULL REFERENCES classes(id),
  trainee_id INTEGER NOT NULL REFERENCES trainees(id),
  card_id INTEGER REFERENCES cards(id),
  status TEXT NOT NULL CHECK (status IN ('booked','waitlist','cancelled_free','cancelled_late','attended','no_show','refunded_studio','waitlist_left','waitlist_cleared')),
  promoted_at TEXT,
  cancelled_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_booking
  ON bookings (class_id, trainee_id)
  WHERE status IN ('booked','waitlist','attended','no_show');
CREATE TABLE IF NOT EXISTS login_codes (
  id INTEGER PRIMARY KEY,
  phone TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('trainee','admin')),
  trainee_id INTEGER REFERENCES trainees(id),
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_attempts (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS assistant_usage (
  hour TEXT NOT NULL,
  trainee_id INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (hour, trainee_id)
);
`;

const SYNCED = /onedrive|dropbox|google drive/i;

// Opens (and creates) the database. `file` may be ':memory:' for tests.
function openDb(file) {
  if (file !== ':memory:') {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (SYNCED.test(path.resolve(file))) {
      console.warn('WARNING: the database is inside a synced cloud folder. Move DATA_DIR out of it (architecture §6).');
    }
  }
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  return db;
}

// Runs fn synchronously inside BEGIN IMMEDIATE ... COMMIT (architecture D-3).
// fn must not be async: an await inside would break the guarantee.
function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    if (out && typeof out.then === 'function') throw new Error('tx body must be synchronous');
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function dbFile() {
  return path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'studio.db');
}

module.exports = { openDb, tx, dbFile };
