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

test('/api/me shows her true entries left', async () => {
  const app = await startApp([declaration.mount]);
  try {
    const dana = await app.loginTrainee('0500000001');
    const { entriesLeft } = require('../src/cards');
    assert.strictEqual((await dana('GET', '/api/me')).body.entriesLeft, entriesLeft(app.db, 1));
  } finally { app.close(); }
});
