# Runbook - Neshima Studio (local build)

**Deploy status: not deployed.** The exam brief says a cloud deployment is not required; this build runs on one computer at `http://127.0.0.1:3000`. What a real go-live needs is listed at the end, with the reason each item is not done.

## Requirements
Node.js 24 or newer (uses the built-in `node:sqlite`). Git.

## First run
```
git clone https://github.com/ozt5002-stack/neshima-studio.git
cd neshima-studio
npm ci
copy .env.example .env      (Windows)   /  cp .env.example .env
```
Fill `.env` yourself (never paste keys in chat or commit them):
- `ADMIN_PASSWORD` - Michal's password (at least 10 characters).
- `ANTHROPIC_API_KEY` - optional. Without it the site works and the assistant answers with a fixed "not available" message.
- `ANTHROPIC_MODEL` - default `claude-sonnet-5-5`.
- `DATA_DIR`, `PORT` - optional.

```
npm start
```
Open `http://127.0.0.1:3000` (trainee) and `http://127.0.0.1:3000/admin.html` (Michal).

## Demo data (fake, the repo is public)
Started with fake trainees (phones 0500000001-0500000004). Shira (0500000003) has no health declaration; Roni (0500000002) declared pregnancy; Yael's card is near expiry. **The login code is printed in the server console** (`[SMS stub] code for 050****003: 123456`) - there is no SMS provider in this build.

## Checks
| Command | What it proves |
|---|---|
| `npm test` | 91 automated tests (rules, both sides of every limit, privacy of JSON, auth) |
| `npm run scan-secrets` | no API key pattern in tracked files |
| `npm run check-files` | no `.env` or database file is tracked |
| `npm run eval` | assistant against the real model (needs the key; costs an estimated ~$0.30 a run - re-measure from the provider invoice). Last result: `evals/last-run.json` |
| `GET /health` | server answers |

## Backup and restore
Stop the server, copy `data/studio.db` (and `-wal`/`-shm` if present) to a dated folder. Restore: stop, copy back, start. Do not keep the data folder in a synced folder (OneDrive/Dropbox) - the server warns at start.

## Deleting a trainee on request (manual, Oz)
1. Stop the server and back up `data/studio.db` (backups keep the old rows until they rotate out - tell Michal).
2. Delete in this order (foreign keys are on). Replace 05XXXXXXXX:
```
node -e "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync('data/studio.db');db.exec('PRAGMA foreign_keys=ON');const p='05XXXXXXXX';const t=db.prepare('SELECT id FROM trainees WHERE phone=?').get(p);if(!t)throw new Error('not found');for(const s of ['DELETE FROM health_declarations WHERE trainee_id=?','DELETE FROM bookings WHERE trainee_id=?','DELETE FROM cards WHERE trainee_id=?','DELETE FROM sessions WHERE trainee_id=?','DELETE FROM assistant_usage WHERE trainee_id=?'])db.prepare(s).run(t.id);db.prepare('DELETE FROM login_codes WHERE phone=?').run(p);db.prepare('DELETE FROM trainees WHERE id=?').run(t.id);console.log('deleted',p)"
```
   To delete only the declaration, run just the first statement. 3. Start the server, confirm to Michal in writing.

## Monthly report numbers (from the DB)
```
node -e "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync('data/studio.db');const m=process.argv[1];console.log(db.prepare(\"SELECT b.status, COUNT(*) n, SUM(b.promoted_at IS NOT NULL) promoted FROM bookings b JOIN classes c ON c.id=b.class_id WHERE c.starts_at LIKE ? GROUP BY b.status\").all(m+'%'))" 2027-01
```
Gives bookings by status (booked/attended/no_show/cancelled_late = entries charged) and waitlist promotions for the month. WhatsApp bookings and Michal's time are her estimates; assistant referrals are not measured in this build.

## Before real use: replace the sample prices
`src/assistant.js` → `POLICY` holds sample prices (10-entry card 600 ₪, trial 60 ₪ - assumption A-04). Replace with Michal's prices, run `npm test` and `npm run eval`.

## Rollback
Code: `git checkout <previous tag or commit>` then `npm ci` and `npm start`. Data is not changed by code rollbacks (schema uses `CREATE TABLE IF NOT EXISTS`, no migrations yet).

## Troubleshooting
- "Refusing to start with NODE_ENV=production" - by design: this build has a console SMS stub and fake seed data.
- Assistant says it is not available - no key, the daily cap (300) is reached, or the provider timed out (15 s). The site keeps working.
- Michal locked out - 5 wrong passwords lock for 15 minutes; restarting the server also clears it.

## Not done, and why (go-live list)
| Item | Why not done here |
|---|---|
| Cloud hosting + HTTPS + `Secure` cookie flag | the brief says cloud is not required; HTTPS is needed before any real phone number is used |
| Real SMS provider (login codes) | costs money and needs an account/contract by Michal; the console stub refuses to run in production |
| Real WhatsApp | the brief says not required; the site replaces the booking part of WhatsApp |
| Payments | the brief says not required; Michal records a card sale after cash/Bit |
| Trainee delete button; automatic retention of declarations (expired codes/sessions ARE purged) | time box; manual procedure below |
| Logging Michal's reads of declarations | time box; listed in the security audit |
| Host allowlist (127.0.0.1 / localhost / [::1]) as an env value | behind a domain or tunnel every request gets 421 until it is set |
| Daily automatic backup | needs the hosting decision |
| Spend cap at the provider console | Michal (or Oz) sets a monthly limit in the Anthropic console; the app also has a daily cap of 300 questions |
