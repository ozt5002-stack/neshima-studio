'use strict';
// Login (R-20, architecture D-5): phone + one-time code for trainees, password for Michal.
const crypto = require('node:crypto');

const CODE_TTL = 10 * 60000;
const MAX_ATTEMPTS = 5;
const MAX_CODES = 3;              // per phone per 10 minutes
const ADMIN_WINDOW = 15 * 60000;
const ADMIN_MAX = 5;
const SESSION_TTL = 30 * 24 * 3600000;      // trainee
const ADMIN_SESSION_TTL = 8 * 3600000;       // admin sees health data: one working day

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const iso = (t) => new Date(t).toISOString();

class AuthError extends Error {
  constructor(message, status = 400) { super(message); this.userMessage = message; this.status = status; }
}

function normalizePhone(raw) {
  const p = String(raw || '').replace(/[\s-]/g, '');
  if (!/^05\d{8}$/.test(p)) throw new AuthError('מספר טלפון לא תקין. כתבי 10 ספרות שמתחילות ב-05.');
  return p;
}

// Creates a code and hands it to `send` (console locally). Returns nothing about the code.
// Global limits (audit S-01, S-04): in memory, local single server.
const globalRequests = [];
const globalFails = [];
const GLOBAL_REQUESTS_PER_MIN = 60;
const GLOBAL_FAILS_PER_10MIN = 30;
function trim(list, since) { while (list.length && list[0] <= since) list.shift(); }

// Deletes expired login codes and sessions (audit S-03). Run at start and on each code request.
function purgeExpired(db, now = Date.now()) {
  db.prepare('DELETE FROM login_codes WHERE expires_at <= ?').run(iso(now));
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(iso(now));
}

function requestCode(db, rawPhone, send, now = Date.now()) {
  const phone = normalizePhone(rawPhone);
  trim(globalRequests, now - 60000);
  if (globalRequests.length >= GLOBAL_REQUESTS_PER_MIN) throw new AuthError('המערכת עמוסה. נסי שוב בעוד דקה.', 429);
  globalRequests.push(now);
  purgeExpired(db, now);
  const trainee = db.prepare('SELECT id FROM trainees WHERE phone = ?').get(phone);
  const recent = db.prepare('SELECT COUNT(*) n FROM login_codes WHERE phone = ? AND created_at > ?').get(phone, iso(now - CODE_TTL)).n;
  if (recent >= MAX_CODES) throw new AuthError('ביקשת יותר מדי קודים. נסי שוב בעוד כמה דקות.', 429);
  // Unknown phones get a row too (with a hash nobody knows) and the same answer and limits,
  // so the form never reveals who is a trainee.
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const stored = trainee ? sha(phone + ':' + code) : sha(crypto.randomBytes(16).toString('hex'));
  db.prepare('INSERT INTO login_codes (phone, code_hash, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(phone, stored, iso(now), iso(now + CODE_TTL));
  if (trainee) send(phone, code);
}

function newSession(db, role, traineeId, now, ttl) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token_hash, role, trainee_id, expires_at) VALUES (?, ?, ?, ?)')
    .run(sha(token), role, traineeId, iso(now + ttl));
  return token;
}

const BAD_CODE = 'הקוד פג או שגוי. אפשר לבקש קוד חדש.';

function verifyCode(db, rawPhone, code, now = Date.now()) {
  const phone = normalizePhone(rawPhone);
  trim(globalFails, now - CODE_TTL);
  if (globalFails.length >= GLOBAL_FAILS_PER_10MIN) throw new AuthError('יותר מדי ניסיונות כניסה כרגע. נסי שוב בעוד כמה דקות.', 429);
  const row = db.prepare('SELECT * FROM login_codes WHERE phone = ? ORDER BY id DESC LIMIT 1').get(phone);
  if (!row || Date.parse(row.expires_at) <= now || row.attempts >= MAX_ATTEMPTS) throw new AuthError(BAD_CODE, 401);
  db.prepare('UPDATE login_codes SET attempts = attempts + 1 WHERE id = ?').run(row.id);
  const a = Buffer.from(sha(phone + ':' + String(code || '').trim()));
  const b = Buffer.from(row.code_hash);
  if (!crypto.timingSafeEqual(a, b)) { globalFails.push(now); throw new AuthError(BAD_CODE, 401); }
  db.prepare('DELETE FROM login_codes WHERE phone = ?').run(phone);
  const trainee = db.prepare('SELECT id FROM trainees WHERE phone = ?').get(phone);
  if (!trainee) throw new AuthError(BAD_CODE, 401);
  return newSession(db, 'trainee', trainee.id, now, SESSION_TTL);
}

// Wrong admin passwords, kept in memory (one local admin; resets on restart - noted in PR).
// 5 wrong in 15 minutes -> locked for 15 minutes from the 5th (R-20).
const adminFails = [];
let adminLockedUntil = 0;
function adminLogin(db, password, adminPassword, now = Date.now()) {
  if (now < adminLockedUntil) throw new AuthError('יותר מדי ניסיונות. נסי שוב בעוד 15 דקות.', 429);
  while (adminFails.length && adminFails[0] <= now - ADMIN_WINDOW) adminFails.shift();
  if (!adminPassword || adminPassword.length < 10) throw new AuthError('סיסמת הניהול לא הוגדרה בקובץ ‎.env.', 503);
  const ok = crypto.timingSafeEqual(Buffer.from(sha(password || '')), Buffer.from(sha(adminPassword)));
  if (!ok) {
    adminFails.push(now);
    if (adminFails.length >= ADMIN_MAX) { adminLockedUntil = now + ADMIN_WINDOW; adminFails.length = 0; }
    throw new AuthError('סיסמה שגויה.', 401);
  }
  return newSession(db, 'admin', null, now, ADMIN_SESSION_TTL);
}

function sessionFor(db, token, now = Date.now()) {
  if (!token) return null;
  const s = db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(sha(token));
  if (!s || Date.parse(s.expires_at) <= now) return null;
  return { role: s.role, traineeId: s.trainee_id };
}

function logout(db, token) { if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token)); }

function resetAdminFails() { adminFails.length = 0; adminLockedUntil = 0; globalRequests.length = 0; globalFails.length = 0; }

module.exports = { purgeExpired, resetAdminFails, AuthError, requestCode, verifyCode, adminLogin, sessionFor, logout, normalizePhone, sha, CODE_TTL, MAX_ATTEMPTS };
