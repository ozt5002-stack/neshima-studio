'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startApp } = require('./helpers');
const declaration = require('../src/routes/declaration');

const ANSWERS = { pregnant: true, injury: false, surgeryLastYear: false, bloodPressure: false };

test('T-07: declaration needs consent and all four answers; trainee never gets the answers back', async () => {
  const app = await startApp([declaration.mount]);
  try {
    const shira = await app.loginTrainee('0500000003');
    assert.strictEqual((await shira('GET', '/api/me')).body.declaration.valid, false);
    assert.strictEqual((await shira('POST', '/api/declaration', { ...ANSWERS, consent: false })).status, 400);
    assert.strictEqual((await shira('POST', '/api/declaration', { consent: true, pregnant: true })).status, 400);
    assert.strictEqual((await shira('POST', '/api/declaration', { ...ANSWERS, consent: true })).status, 200);
    const me = (await shira('GET', '/api/me')).body;
    assert.strictEqual(me.declaration.valid, true);
    const json = JSON.stringify(me);
    for (const k of ['pregnant', 'injury', 'surgery', 'blood']) assert.ok(!json.includes(k), k);
  } finally { app.close(); }
});

test('T-07: answers only through the admin route; trainee and anonymous get 401', async () => {
  const app = await startApp([declaration.mount]);
  try {
    const shira = await app.loginTrainee('0500000003');
    await shira('POST', '/api/declaration', { ...ANSWERS, consent: true });
    const id = app.db.prepare("SELECT id FROM trainees WHERE phone = '0500000003'").get().id;
    assert.strictEqual((await shira('GET', `/api/admin/trainees/${id}/declaration`)).status, 401);
    assert.strictEqual((await app.anon('GET', `/api/admin/trainees/${id}/declaration`)).status, 401);
    const michal = await app.loginAdmin();
    const d = (await michal('GET', `/api/admin/trainees/${id}/declaration`)).body;
    assert.strictEqual(d.pregnant, true);
  } finally { app.close(); }
});

test('pages write data with textContent only, never innerHTML', () => {
  const fs = require('node:fs');
  const js = fs.readFileSync(require('node:path').join(__dirname, '..', 'public', 'app.js'), 'utf8');
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(js));
});

test('the form shows the privacy notice and a consent checkbox before sending', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const form = html.slice(html.indexOf('id="declForm"'), html.indexOf('</form>', html.indexOf('id="declForm"')));
  for (const t of ['הודעת פרטיות', 'רק מיכל רואה', 'לראות או לתקן', 'id="consent"']) assert.ok(form.includes(t), t);
  assert.ok(!/style="/.test(html), 'no inline styles (CSP)');
});

test('R-11: /api/me reports an expired declaration (older than 12 months) as not valid; responses are no-store', async () => {
  const app = await startApp([declaration.mount]);
  try {
    app.db.prepare('UPDATE health_declarations SET submitted_at = ? WHERE trainee_id = 1').run(new Date(Date.now() - 400 * 86400000).toISOString());
    const dana = await app.loginTrainee('0500000001');
    const r = await dana('GET', '/api/me');
    assert.strictEqual(r.body.declaration.valid, false);
    assert.strictEqual(r.headers.get('cache-control'), 'no-store');
  } finally { app.close(); }
});

test('/api/me shows her true entries left', async () => {
  const app = await startApp([declaration.mount]);
  try {
    const dana = await app.loginTrainee('0500000001');
    const { entriesLeft } = require('../src/cards');
    assert.strictEqual((await dana('GET', '/api/me')).body.entriesLeft, entriesLeft(app.db, 1));
  } finally { app.close(); }
});
