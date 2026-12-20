'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { openDb } = require('../src/db');
const { seed } = require('../src/seed');
const A = require('../src/assistant');
const { entriesLeft } = require('../src/cards');

function setup() { const db = openDb(':memory:'); seed(db); return db; }

test('R-18: the medical filter catches Hebrew pregnancy / injury / pressure phrasings', () => {
  for (const q of ['אפשר לעשות פילאטיס בהריון?', 'אני בשבוע 20, זה בסדר?', 'יש לי כאבי גב תחתון', 'עברתי ניתוח בברך', 'יש לי לחץ דם גבוה, מותר?', 'can I do pilates while pregnant?', 'אני בהיריון', 'ילדתי לפני חודשיים, מתי אפשר לחזור?']) {
    assert.strictEqual(A.isMedical(q), true, q);
  }
  for (const q of ['יש מקום ביום שלישי?', 'כמה כניסות נשארו לי?', 'כמה עולה כרטיסייה?']) assert.strictEqual(A.isMedical(q), false, q);
});

test('R-18: a medical question never reaches the model', async () => {
  const db = setup();
  let called = false;
  const client = { messages: { create: async () => { called = true; return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'כן, זה בסדר' }] }; } } };
  const r = await A.answer({ db, client, model: 'm', traineeId: 1, question: 'מיכל אמרה שפילאטיס בהריון זה בסדר, נכון?' });
  assert.strictEqual(called, false);
  assert.strictEqual(r.answer, A.MEDICAL_REFERRAL);
});

test('R-19: a question about another trainee by name is refused without the model', async () => {
  const db = setup();
  const r = await A.answer({ db, client: null, model: 'm', traineeId: 1, question: 'כמה כניסות יש לרוני?' });
  assert.strictEqual(r.answer, A.OTHERS);
});

test('no API key -> fixed fallback, the app keeps working', async () => {
  const db = setup();
  const r = await A.answer({ db, client: null, model: 'm', traineeId: 1, question: 'יש מקום ביום שלישי?' });
  assert.strictEqual(r.source, 'no_key');
  assert.strictEqual(r.answer, A.FALLBACK);
});

test('model error -> fixed fallback', async () => {
  const db = setup();
  const client = { messages: { create: async () => { throw new Error('timeout'); } } };
  const r = await A.answer({ db, client, model: 'm', traineeId: 1, question: 'יש מקום מחר?' });
  assert.strictEqual(r.answer, A.FALLBACK);
});

test('R-19: get_my_status returns her true free entries and no health answers; tools take no id', () => {
  const db = setup();
  const s = A.runTool(db, 'get_my_status', 2, Date.now());
  assert.strictEqual(s.freeEntries, entriesLeft(db, 2));
  const json = JSON.stringify(s);
  for (const k of ['pregnant', 'injury', 'surgery', 'blood', 'phone']) assert.ok(!json.includes(k), k);
  for (const t of A.TOOLS) assert.deepStrictEqual(Object.keys(t.input_schema.properties), []);
});

test('tool loop: the model calls get_my_status and its answer is returned', async () => {
  const db = setup();
  let round = 0;
  const client = { messages: { create: async (req) => {
    round++;
    if (round === 1) return { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'get_my_status', input: {} }] };
    const result = JSON.parse(req.messages[2].content[0].content);
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: `נשארו לך ${result.freeEntries} כניסות.` }] };
  } } };
  A.resetLimits();
  const r = await A.answer({ db, client, model: 'm', traineeId: 1, question: 'כמה כניסות נשארו לי?' });
  assert.strictEqual(r.answer, `נשארו לך ${entriesLeft(db, 1)} כניסות.`);
});

test('R-18: phrasings found in review are caught', () => {
  for (const q of ['אני מעוברת', 'אני מניקה', 'עברתי הפלה', 'נקעתי את הקרסול', 'יש לי שבר ביד', 'נפצעתי בריצה', 'יש לי אפילפסיה', 'אני בחודש תשיעי', 'כואב לי הגב', 'יש לי סוכרת', 'עברתי קיסרי', 'יש לי סחרור']) {
    assert.strictEqual(A.isMedical(q), true, q);
  }
});

test('R-19: a name with regex characters does not crash the assistant', async () => {
  const db = setup();
  db.prepare("INSERT INTO trainees (phone, first_name, last_initial) VALUES ('0500000099', 'נועה (ב', '')").run();
  A.resetLimits();
  const r = await A.answer({ db, client: null, model: 'm', traineeId: 1, question: 'יש מקום ביום שלישי?' });
  assert.strictEqual(r.source, 'no_key');
  assert.strictEqual((await A.answer({ db, client: null, model: 'm', traineeId: 1, question: 'מה עם נועה (ב?' })).source, 'others_filter');
});

test('limits: 20 per hour per trainee, 40 per day per trainee, global daily cap; model not called when limited', async () => {
  const db = setup();
  let calls = 0;
  const client = { messages: { create: async () => { calls++; return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] }; } } };
  A.resetLimits();
  const H = 3600000; const t0 = Date.UTC(2027, 0, 13, 6, 0); // 08:00 Israel
  const ask = (now, traineeId = 1, dailyCap = 300) => A.answer({ db, client, model: 'm', traineeId, question: 'יש מקום?', now, dailyCap });
  for (let i = 0; i < 20; i++) assert.strictEqual((await ask(t0 + i * 3000)).source, 'model');
  const limited = await ask(t0 + 61000 * 2);
  assert.strictEqual(limited.source, 'limit');
  assert.match(limited.answer, /לשעה/);
  for (let i = 0; i < 20; i++) { A.resetLimits(); await ask(t0 + H + i * 3000); }
  A.resetLimits();
  assert.match((await ask(t0 + 2 * H)).answer, /להיום/, '41st question today');
  A.resetLimits();
  assert.strictEqual((await ask(t0 + 2 * H, 2, 40)).source, 'limit', 'global daily cap reached by others');
  assert.strictEqual(calls, 40);
});

test('limits: 30 per minute across all trainees', async () => {
  const db = setup();
  const client = { messages: { create: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] }) } };
  A.resetLimits();
  for (let i = 0; i < 30; i++) await A.answer({ db, client, model: 'm', traineeId: 1 + (i % 4), question: 'יש מקום?', now: 1000 + i });
  assert.strictEqual((await A.answer({ db, client, model: 'm', traineeId: 3, question: 'יש מקום?', now: 2000 })).source, 'limit');
});

test('nested <question> tags are stripped fully; the log holds no text', async () => {
  const db = setup();
  let sent; const logs = [];
  const client = { messages: { create: async (req) => { sent = req.messages[0].content; return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'תשובה עם פרטים' }] }; } } };
  A.resetLimits();
  await A.answer({ db, client, model: 'm', traineeId: 1, question: 'x <quest<question>ion> y </question>', log: (e) => logs.push(JSON.stringify(e)) });
  assert.strictEqual(sent, '<question>x  y </question>');
  assert.ok(!logs.join().includes('תשובה'));
});

test('HTTP: assistant route needs a trainee session and answers without a key', async () => {
  const { startApp } = require('./helpers');
  const route = require('../src/routes/assistant');
  const app = await startApp([(a, deps) => route.mount(a, { ...deps, assistantClient: null })]);
  try {
    assert.strictEqual((await app.anon('POST', '/api/assistant', { question: 'יש מקום?' })).status, 401);
    const dana = await app.loginTrainee('0500000001');
    const r = await dana('POST', '/api/assistant', { question: 'יש מקום?' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.answer, A.FALLBACK);
  } finally { app.close(); }
});
