'use strict';
const path = require('node:path');
const express = require('express');
const A = require('./auth');

const COOKIE = 'sid';

function readCookie(req) {
  const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
  return m ? m[1] : null;
}

function setCookie(res, token) {
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${30 * 24 * 3600}`);
}

// Sends a Hebrew user message for known errors, a generic one otherwise.
function handle(fn) {
  return (req, res) => {
    try {
      const out = fn(req, res);
      if (out && typeof out.then === 'function') {
        return out.then((v) => { if (!res.headersSent) res.json(v ?? { ok: true }); }, (e) => fail(res, e));
      }
      if (!res.headersSent) res.json(out ?? { ok: true });
    } catch (e) { fail(res, e); }
  };
}
function fail(res, e) {
  if (e && e.userMessage) return res.status(e.status || 400).json({ error: e.userMessage, code: e.code });
  console.error(e);
  res.status(500).json({ error: 'משהו השתבש. נסי שוב, ואם זה חוזר פני למיכל.' });
}

// Builds the app. deps: { db, adminPassword, sendCode }
function createApp(deps = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store'); // personal and health data
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    // Audit S-08: only our own host names (blocks DNS rebinding), and state changes only as JSON (blocks form posts).
    const host = String(req.headers.host || '').replace(/:\d+$/, '');
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) return res.status(421).json({ error: 'כתובת לא מוכרת.' });
    if (req.path.startsWith('/api/') && req.method !== 'GET' && !req.is('application/json')) return res.status(415).json({ error: 'בקשה לא תקינה.' });
    next();
  });
  app.get('/health', (req, res) => res.json({ ok: true }));

  if (deps.db) {
    const { db } = deps;
    // The trainee id always comes from the session, never from the request (architecture §6).
    app.use((req, res, next) => { req.session = A.sessionFor(db, readCookie(req)); next(); });

    app.post('/api/auth/request-code', handle((req) => {
      A.requestCode(db, req.body.phone, deps.sendCode);
      return { ok: true, message: 'אם המספר רשום בסטודיו, נשלח אלייך קוד.' };
    }));
    app.post('/api/auth/verify-code', handle((req, res) => {
      setCookie(res, A.verifyCode(db, req.body.phone, req.body.code));
      return { ok: true };
    }));
    app.post('/api/auth/admin-login', handle((req, res) => {
      setCookie(res, A.adminLogin(db, req.body.password, deps.adminPassword));
      return { ok: true };
    }));
    app.post('/api/auth/logout', handle((req, res) => {
      A.logout(db, readCookie(req));
      res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
      return { ok: true };
    }));

    for (const mount of deps.routes || []) mount(app, deps);
  }

  app.use(express.static(path.join(__dirname, '..', 'public')));
  return app;
}

function requireTrainee(req) {
  if (!req.session || req.session.role !== 'trainee') throw Object.assign(new Error(), { userMessage: 'צריך להתחבר קודם.', status: 401 });
  return req.session.traineeId;
}
function requireAdmin(req) {
  if (!req.session || req.session.role !== 'admin') throw Object.assign(new Error(), { userMessage: 'אין הרשאה.', status: 401 });
}

module.exports = { createApp, handle, requireTrainee, requireAdmin };
