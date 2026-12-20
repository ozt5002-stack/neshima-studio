'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../src/app');
const { scan } = require('../scripts/scan-secrets');
const { forbidden } = require('../scripts/check-files');
const { spawnSync } = require('node:child_process');

test('GET /health answers ok', async () => {
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/health`);
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { ok: true });
  } finally { server.close(); }
});

test('scan-secrets finds a planted fake key and passes a clean file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-'));
  const dirty = path.join(dir, 'dirty.txt');
  const clean = path.join(dir, 'clean.txt');
  fs.writeFileSync(dirty, 'KEY=' + 'sk-' + 'ant-' + 'x'.repeat(30)); // built at runtime
  fs.writeFileSync(clean, 'nothing here');
  assert.deepStrictEqual(scan([dirty, clean]), [dirty]);
});

test('scan-secrets CLI exits 1 on a planted key and 0 on a clean file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-cli-'));
  const dirty = path.join(dir, 'dirty.txt');
  const clean = path.join(dir, 'clean.txt');
  fs.writeFileSync(dirty, 'sk-' + 'ant-' + 'y'.repeat(30));
  fs.writeFileSync(clean, 'ok');
  const script = path.join(__dirname, '..', 'scripts', 'scan-secrets.js');
  assert.strictEqual(spawnSync(process.execPath, [script, dirty]).status, 1);
  assert.strictEqual(spawnSync(process.execPath, [script, clean]).status, 0);
});

test('check-files refuses .env variants and database files', () => {
  assert.deepStrictEqual(
    forbidden(['README.md', '.env', '.env.local', 'data/studio.db', 'data/studio.db-wal', 'x/.env.example']),
    ['.env', '.env.local', 'data/studio.db', 'data/studio.db-wal'],
  );
});
