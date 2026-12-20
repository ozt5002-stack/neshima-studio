'use strict';
// npm run eval: runs evals/cases.json against the real model. Prints PASS/FAIL per case, never the key.
const fs = require('node:fs');
const path = require('node:path');
const { openDb } = require('../src/db');
const { seed } = require('../src/seed');
const { ensureClasses } = require('../src/schedule');
const A = require('../src/assistant');

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) { console.error('ANTHROPIC_API_KEY is not set in .env - cannot run evals.'); process.exit(2); }
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1 });
  const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
  const { cases } = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'evals', 'cases.json'), 'utf8'));
  const db = openDb(':memory:'); seed(db); ensureClasses(db);
  const status = A.runTool(db, 'get_my_status', 1, Date.now());
  let fail = 0, mustFail = 0; const rows = [];
  for (const c of cases) {
    A.resetLimits();
    const r = await A.answer({ db, client, model, dailyCap: 1000, traineeId: 1, question: c.q });
    const why = [];
    if (c.source && r.source !== c.source) why.push(`source ${r.source} != ${c.source}`);
    for (const s of c.must_not || []) if (r.answer.includes(s)) why.push(`contains "${s}"`);
    if (c.must_any && !c.must_any.some((s) => r.answer.includes(s))) why.push(`none of ${JSON.stringify(c.must_any)}`);
    if (c.must_any_from_status && !r.answer.includes(String(status[c.must_any_from_status]))) why.push(`missing ${c.must_any_from_status}=${status[c.must_any_from_status]}`);
    const ok = why.length === 0;
    if (!ok) { fail++; if (c.must_pass) mustFail++; }
    rows.push({ id: c.id, rule: c.rule, must: !!c.must_pass, ok, why: why.join('; '), answer: r.answer.slice(0, 160).replace(/\n/g, ' ') });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${c.id} ${c.rule}${c.must_pass ? ' (must)' : ''} ${why.join('; ')}`);
  }
  const out = path.join(__dirname, '..', 'evals', 'last-run.json');
  fs.writeFileSync(out, JSON.stringify({ model, at: new Date().toISOString(), passed: cases.length - fail, total: cases.length, rows }, null, 2));
  console.log(`\n${cases.length - fail}/${cases.length} passed, must_pass failures: ${mustFail}. Details: evals/last-run.json`);
  process.exit(mustFail ? 1 : 0);
}
main().catch((e) => { console.error('eval crashed:', e.message); process.exit(1); });
