'use strict';
// Fails (exit 1) if any tracked file, or the files given as arguments, contain an Anthropic key.
const fs = require('node:fs');
const { execSync } = require('node:child_process');

// Built from parts so this file never matches itself.
const KEY_PATTERN = new RegExp('sk-' + 'ant-' + '[A-Za-z0-9_-]{20,}');

function scan(files) {
  const hits = [];
  for (const f of files) {
    let text;
    try { text = fs.readFileSync(f, 'utf8'); } catch { if (fs.existsSync(f)) hits.push(f + ' (unreadable)'); continue; }
    if (KEY_PATTERN.test(text)) hits.push(f);
  }
  return hits;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const files = args.length ? args : execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean);
  const hits = scan(files);
  if (hits.length) { console.error('Possible API key in: ' + hits.join(', ')); process.exit(1); }
  console.log(`scan-secrets: ${files.length} files clean`);
}

module.exports = { scan, KEY_PATTERN };
