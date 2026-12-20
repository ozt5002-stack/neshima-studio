'use strict';
// Fails (exit 1) if a secrets file or a database file is tracked by git.
const { execSync } = require('node:child_process');

const FORBIDDEN = [/(^|\/)\.env(\.(?!example$)[^/]+)?$/, /\.db$/, /\.db-wal$/, /\.db-shm$/, /\.db-journal$/];

function forbidden(files) {
  return files.filter((f) => FORBIDDEN.some((re) => re.test(f)));
}

if (require.main === module) {
  const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean);
  const bad = forbidden(files);
  if (bad.length) { console.error('Must not be committed: ' + bad.join(', ')); process.exit(1); }
  console.log(`check-files: ${files.length} tracked files OK`);
}

module.exports = { forbidden };
