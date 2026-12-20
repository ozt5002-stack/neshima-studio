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
