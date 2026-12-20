# Security and privacy audit - Neshima Studio

Date: 2026-12-20. Auditor: an independent **read-only** agent (no edits; did not read `.env`; did not run paid evals), on branch `feat/assistant` (all features merged). `npm test` 81/81 at audit time. Fixes were made by the builder in separate PRs and checked by a different reviewer agent - the fixer did not grade its own fixes.

## Findings and status

| Id | Severity | Finding | Status | Where fixed / why not |
|---|---|---|---|---|
| S-01 | medium (high if deployed) | Login codes guessable at scale: 15 guesses/phone/10 min, no global limit | **Fixed** - verify refused for everyone after 30 wrong codes in 10 min | PR #30, test/security.test.js |
| S-02 | medium | Assistant log printed model text with trainee id (personal / health text in logs) | **Fixed** - log keeps round, stop reason, tool names, token usage only | PR #28, test "the log holds no text" |
| S-03 | medium | Privacy notice promised automatic deletion; nothing is ever deleted | **Partly fixed** - expired codes and sessions purged; notice text corrected to what the code does (declaration valid 1 year, deletion on request through Michal). **Gap:** no delete-trainee button | PR #30; gap on the go-live list |
| S-04 | low-med | Unauthenticated code requests can flood the DB | **Fixed** - 60 requests/min globally, purge on each request | PR #30 |
| S-05 | low | Trainee names used in a RegExp unescaped → 500 for everyone / ReDoS | **Fixed** - escaped, tested with "נועה (ב" | PR #28 |
| S-06 | low | Medical filter gaps send health text to the provider | **Fixed** - list widened (מעוברת, מניקה, הפלה, נקע, שבר, אפילפסיה, סוכרת, סחרור, גב, ...) + 3 eval cases that evade the list on purpose | PR #28, #30 |
| S-07 | low | One trainee could use the whole daily cap | **Fixed** - 40 questions/day per trainee | PR #28 |
| S-08 | low | Same-site CSRF and DNS rebinding | **Fixed** - non-GET /api must be JSON (415), Host allowlist (421) | PR #30 |
| S-09 | low | Admin lockout global and in memory: anyone can lock Michal out | **Accepted** for a local single-admin build | go-live: per-IP + DB |
| S-10 | low | No `Secure` cookie flag; 30-day trainee sessions | **Accepted** locally (http://127.0.0.1) | go-live: HTTPS + Secure |
| S-11 | low | Missing Referrer-Policy, Permissions-Policy, CSP base-uri/form-action/object-src | **Fixed** | PR #30 |
| S-12 | low | Card purchase date could be in the future | **Fixed** | PR #30 |
| S-13 | low | Assistant notice understated what is sent to Anthropic | **Fixed** - notice lists first name, card balance, upcoming bookings, declaration valid yes/no | PR #30 |
| S-14 | low | `express` caret range, unused SESSION_SECRET | **Fixed** (pinned, removed). Actions pinned by tag, history not scanned in CI: accepted | PR #30 |
| S-15 | info | Health data unencrypted at rest on the laptop | **Handover** - BitLocker, DATA_DIR outside OneDrive, encrypted backup | docs/10-handover.md |

No critical or high finding in the local build. S-01 would be high on a public server; it is fixed.

## Checked and OK (auditor)
- Every `/api/admin/*` route calls `requireAdmin`; every trainee route takes the id from the session only; no IDOR.
- Assistant tools take no input, are read-only, bound to the session's trainee; the model cannot book or cancel.
- All SQL is parameterised.
- No `innerHTML` in the pages; CSP `script-src 'self'`, no inline scripts, `frame-ancestors 'none'`, nosniff, `Cache-Control: no-store` on `/api`.
- Session token 32 random bytes stored as SHA-256; HttpOnly, SameSite=Strict; admin session 8 h.
- Unknown phones get the same answer, row and limits (no enumeration).
- `git log --all -p` over all commits: no API key, no filled password, no `.env` or database file ever tracked. CI runs `scan-secrets` and `check-files`.
- Server binds to 127.0.0.1 and refuses `NODE_ENV=production` (console SMS stub, fake seed).

## Privacy (Israeli Privacy Protection Law, Amendment 13 - health data is sensitive)
- Privacy notice with consent on the declaration form; notice on the assistant box; notice Michal reads to a new trainee on the admin form.
- Data minimisation: yes/no answers only (free-text details dropped), no ID number, no email, no payment data. Full inventory: `docs/database-definition.md`.
- Who sees answers: Michal only, through one admin route; class list shows a neutral flag.
- Provider: Anthropic receives the question plus her first name, card balance, upcoming bookings, declaration valid yes/no - never phone or answers. Stateless; nothing stored on our side.

## Known gaps (go-live list)
Delete-trainee button; log of Michal's reads of declarations; IP-keyed limits stored in the DB; HTTPS + Secure cookie; encryption at rest and encrypted backups; retention job for declarations of inactive trainees.
