# Architecture - Neshima Studio (approach B)

Input: `docs/03-spec.md` (approach B chosen at Stop 1), `qa/business-rules.md`.

## 1. Components

| Component | Responsible for one thing |
|---|---|
| Web pages (`public/`, plain HTML/JS, Hebrew RTL) | showing the schedule, forms and chat; **no rule is enforced here** |
| API server (`src/server.js`, Node 24 + Express) | auth, input validation, calling the rules module, returning only allowed fields |
| Rules module (`src/rules.js`) | pure functions for the rules mapped to it in §9 (time windows, capacity, card validity). Deterministic, unit-tested |
| Booking service (`src/booking.js`) | book / cancel / waitlist / promote inside one DB transaction |
| Database (SQLite file via built-in `node:sqlite`) | the only source of truth |
| Schedule generator (`src/schedule.js`) | turns the 14 weekly templates into concrete classes for the next 8 days, from Israel wall time; idempotent; runs at start-up and before every schedule read, as one synchronous transaction like D-3 |
| Assistant (`src/assistant.js`) | answers trainee questions via the Anthropic Messages API with **read-only** tools scoped to the logged-in trainee; medical pre-filter (R-18) runs before the model |
| Anthropic API (external) | the language model |
| Console "SMS" | prints the login code locally instead of an SMS (A-30) |

## 2. Data flow

```mermaid
flowchart LR
  T[Trainee browser] -->|phone| A[API server]
  A -->|code printed| C[Console SMS stub]
  T -->|code -> session cookie| A
  A -->|ensure next 8 days| G[Schedule generator] --> D
  T -->|book / cancel| A --> R[Rules module] --> B[Booking service] --> D[(SQLite)]
  T -->|question| A --> S[Assistant]
  S -->|medical? -> fixed referral, no model call| T
  S -->|messages + tools| M[Anthropic API]
  M -->|tool call| S -->|read-only, own trainee id| D
  AD[Michal browser] -->|admin password -> session| A
  A -->|lists, flags, attendance, card sale| D
```

## 3. Data shapes (P = personal, S = sensitive)

| Table | Fields (use) |
|---|---|
| trainees | id; phone **P** (login, contact; unique - one phone = one trainee); first_name **P** (lists, greeting); last_initial **P** (opt-in display); show_name (R-14 opt-in, default 0) |
| health_declarations | id; trainee_id (unique: one current declaration, replaced on renewal); pregnant **S**; injury **S**; surgery_last_year **S**; blood_pressure **S**; consent_at (proof of notice + consent); submitted_at (R-11 12-month validity). No free-text field: the four yes/no answers are what the spec asks; details are talked through with Michal (minimisation) |
| cards | id; trainee_id; purchased_on (R-09); entries_total = 10 (R-08). Expiry is computed from purchased_on (R-09), not stored |
| class_templates | id; weekday (0=Sun..5=Fri; 6 rejected, R-10); local_time (HH:MM Israel); duration_min (shown on the schedule); title; instructor |
| classes | id; template_id; starts_at (ISO instant computed from Israel wall time, so a clock change does not shift a 9:00 class); duration_min; title; instructor; capacity = 12; cancelled (R-17). Unique (template_id, starts_at) so generation is idempotent |
| bookings | id (also the waitlist order, R-15); class_id; trainee_id; card_id (which card paid, null on waitlist); status: `booked`/`waitlist`/`cancelled_free`/`cancelled_late`/`attended`/`no_show`/`refunded_studio`/`waitlist_left`/`waitlist_cleared`; promoted_at (R-16); cancelled_at. Partial unique index on (class_id, trainee_id) WHERE status IN ('booked','waitlist','attended','no_show') - a cancelled row does not block re-booking, a double click cannot create two |
| login_codes | phone; code_hash (sha256, never the code); created_at (R-20: 3 per 10 min); expires_at (10 min); attempts (max 5) |
| sessions | token_hash; role (`trainee`/`admin`); trainee_id; expires_at |
| assistant_usage | hour (YYYY-MM-DDTHH, Israel); trainee_id; count. Per-hour limit = this hour's row; daily cap = sum of today's rows |

Entries used on a card = bookings with that card_id and status in `booked, cancelled_late, attended, no_show`. Remaining = 10 − used. Not stored, so it cannot drift. **Card chosen at booking** = among the trainee's cards valid at the class start with remaining ≥ 1, the one that expires first (tie: lowest id).
Dropped on purpose: email, birth date, address, ID number, full last name, chat history (not stored; only counts). Marketing consent is not stored because marketing is not built (A-22).

## 4. Decision log

| # | Decision | Options | Reason |
|---|---|---|---|
| D-1 | Node 24 + Express, plain HTML/JS | Next.js; Python/FastAPI | One small server, no build step, Oz can run `npm start`. Node 24 has `node:sqlite` built in |
| D-2 | SQLite locally (`DATA_DIR`), Postgres at go-live | Google Sheets; Postgres now | Sheets = last write wins → the double-booking bug. SQLite gives real transactions; one process locally |
| D-3 | Every booking-state change (book, join waitlist, cancel, promote, studio cancel, admin mark) runs as **one synchronous function** inside `BEGIN IMMEDIATE ... COMMIT`, and does all its checks inside: declaration valid, card choice and remaining entries, capacity, duplicate, time windows, waitlist promotion. No `await` inside a transaction (a code rule, checked in review). Pragmas: `foreign_keys=ON`, `journal_mode=WAL`, `busy_timeout=5000`. The partial unique index is a second wall. A test opens two connections to the same file to prove only one booking wins. At go-live on Postgres: `SELECT ... FOR UPDATE` on the class row | app-level lock; optimistic retry | In one Node process with a synchronous driver, code inside one function cannot interleave; BEGIN IMMEDIATE also protects a second process (e.g. a script) |
| D-4 | Entry taken at booking (A-10) | deduct at attendance | Late cancel / no-show then cost an entry with no extra step |
| D-5 | Login: phone + one-time code; admin: password from `.env` | passwords for trainees; magic links | Trainees already identify by phone; no password to forget |
| D-6 | Assistant model `claude-sonnet-5-5` (env `ANTHROPIC_MODEL`) | Haiku 5.5; Opus 5.5 | The task is conversation + tool choice + a safety refusal, the workhorse tier; Haiku is documented for classification/routing. Volume is tiny, so cost difference is a few shekels |
| D-7 | Assistant is read-only, tools scoped server-side to the session's trainee id; the model never receives a trainee id it can change. Tools: `get_schedule(days)` → per class: id, day, time, title, instructor, booked count, capacity, waitlist count (no names, no flags); `get_my_status()` → her first name, free entries per valid card, card expiry dates, her upcoming bookings / waitlist positions, whether her declaration is valid (yes/no only, never the answers); `get_studio_policy()` → fixed text of prices and rules. **Stateless**: each request carries one question only; the server builds the whole message list, so a client cannot forge assistant or tool turns. Any API error / timeout (15 s) → the fixed fallback message | let the model book/cancel; keep chat history | A fooled model cannot touch bookings or read someone else's data (R-19); no history = nothing to forge and nothing to store |
| D-8 | Medical questions caught by a deterministic keyword filter **before** the model, plus a prompt rule | prompt only | R-18 is must-never-fail; a filter is checkable by a test; the prompt covers phrasing the filter misses (eval) |
| D-9 | No API key → assistant returns a fixed "not available, see schedule / ask Michal" message; app works | crash; fake answers | Spec "done when" |
| D-11 | Classes come from 14 weekly templates; the generator creates the next 8 days at start-up and before each schedule read; Israel wall time → instant via `Intl` time-zone offset | cron job; admin creates classes | No admin UI for classes is in scope; on-read generation needs no scheduler. Cancelled classes stay cancelled (unique key) |
| D-12 | `node:sqlite` (built into Node 24, marked release-candidate stability) | `better-sqlite3` | No native build on Oz's Windows machine; same synchronous API shape; swap is small if needed |
| D-10 | No reminders at all in this version | a list endpoint; Twilio / WhatsApp Cloud API | Reminders are in the extended option only (proposal); real sending needs a Meta account and paid templates (A-23) |

## 5. Providers - 5 questions

| Question | Anthropic API (only external provider) |
|---|---|
| Reports | SOC 2 Type II and ISO 27001 listed in Anthropic's Trust Center - written from memory, **must be re-checked** before go-live |
| Region | Processed in the US by default. Our code sends no phone number, no declaration answers and no other trainee's data - only her first name, card counts, schedule and policy. **But** the trainee's own free-text question goes to the model and may contain health words the keyword filter missed; the privacy notice says so, and the prompt tells the model not to ask for health details |
| Contract | Commercial Terms include a DPA; accepted with the API account (Michal's own account at go-live) |
| Training | API inputs are not used for training by default; kept for a limited period for abuse monitoring (check current policy at go-live) |
| Leaving | Nothing is stored at the provider by us; switching model = change one env var |

Local SQLite and console have no provider. At go-live the hosting and SMS providers get the same 5 questions (added to the handover checklist).

## 6. Threat model (10 minutes)

**Assets:** health declarations (sensitive), phone numbers + names of ~180 women, who is where and when (class lists), card balances, admin access, API key.

**Doors:**
1. `POST /api/auth/request-code` + `verify-code` - guessing codes, flooding.
2. Trainee API (`/api/classes`, `/api/bookings`, `/api/me`) - reading other trainees' data (IDOR), booking past the rules by calling the API directly.
3. `/api/assistant` - prompt injection to leak data or other trainees' details; cost abuse.
4. `/api/admin/*` - weak password, no session check.
5. The SQLite file and `.env` on Michal's computer / in git.

**Worst day (ranked):** (1) health declarations of all trainees exposed; (2) the database file is lost or copied (laptop stolen, folder synced to a cloud drive) - all bookings, cards and declarations; (3) anyone can log in as anyone (code guessing) and cancel or see bookings; (4) API key leaked → bill; (5) rules bypassed via direct API calls (13th booking, free late cancel).

**Fixes (never trust what arrives; check on the server every time):** declarations returned only by admin routes, never selected in trainee queries (test); codes 6 digits, hashed, 10-minute expiry, 5 attempts, 3 requests per phone per 10 min; session cookie HttpOnly + SameSite=Strict, token stored hashed; every rule enforced in the booking service, not the page; trainee id always from the session, never from the request body; assistant tools take no id argument; `.env` and `*.db` in `.gitignore`, secrets scan in CI; the repo is public, so seed data is fake (made-up names, 050-0000xxx numbers); `DATA_DIR` must not be inside a synced folder (checked at start: warn if the path contains OneDrive/Dropbox/Google Drive), and the handover sets a daily backup copy; server binds to `127.0.0.1` locally; the console code stub refuses to start when `NODE_ENV=production`; admin password: SHA-256 of both sides compared with `timingSafeEqual` (equal lengths), 5 wrong tries per 15 min then lockout; no per-phone daily lockout (it would let anyone lock a trainee out of her own number); the 3-codes-per-10-minutes limit and 5 tries per code cap guessing at 15 tries per 10 minutes (2,160 a day) per phone against 1,000,000 codes - **corrected after the security audit (S-01)**, which also added global limits: verify refused for everyone after 30 wrong codes in 10 minutes, and max 60 code requests a minute (in memory; anyone can trigger them, accepted for a local build); expired codes and sessions purged at start and on each code request; unknown phones get a row, the same answer and the same limits (no enumeration); admin lockout counter kept **in memory** (global, resets on restart), lock lasts 15 minutes from the 5th failure; admin session 8 hours, trainee session 30 days; every non-GET `/api` request must be `application/json` (415) and the Host must be 127.0.0.1 / localhost / [::1] (421) - at go-live the allowlist becomes an env value; headers: CSP with base-uri/form-action/object-src, Referrer-Policy, Permissions-Policy, `Cache-Control: no-store` on `/api`; `Secure` cookie flag and automatic retention of declarations are on the go-live list; outputs escaped in the page (`textContent`, never `innerHTML` with data).

## 7. Limits and cost

- Per trainee: 20 assistant messages per hour and 40 per day (`assistant_usage`, keyed by the **Israel** hour).
- Per minute against the model: max 30 calls/minute for the whole app.
- Daily cap: `ASSISTANT_DAILY_CAP` (default 300 calls/day ≈ a few dollars at most); over the cap → the fixed fallback message.
- Max 4 tool rounds per question; max_tokens 600; 15-second timeout per call, 1 retry. Worst case per question: 4 rounds × 2 tries × 15 s, and up to 8 model calls - so 300 questions/day can mean more than 300 calls; the provider-side monthly limit is the hard stop (runbook).
- The assistant log keeps round, stop reason, tool names and token usage only - never question or answer text (audit S-02).

## 9. Rules → where they are enforced
| Rules | Component |
|---|---|
| R-01..R-07, R-09, R-11, R-15..R-17, R-21 | rules module (pure checks) called inside the booking service transaction |
| R-08 | schema default + card creation |
| R-10 | schedule generator + template check |
| R-12, R-13 | admin routes only; trainee queries never select the declaration answers |
| R-14 | schedule API |
| R-18, R-19 | assistant (filter, server-bound tools) |
| R-20 | auth routes |

## 8. Deployment shape (answered now, built locally only)

| Question | Answer |
|---|---|
| Frontend | static files served by the same Express server |
| Backend | one Node process |
| Communication | JSON over HTTP, same origin (no CORS) |
| Database | SQLite file in `data/` locally; Postgres at go-live via `DATABASE_URL` (not built now) |
| Secrets | `.env` (gitignored): `ANTHROPIC_API_KEY`, `ADMIN_PASSWORD` (`SESSION_SECRET` removed: tokens are random and stored hashed, nothing to sign - audit S-14); `.env.example` lists names only |
| Scheduled jobs | none now; the extended option adds a daily 18:00 reminder job |
| External limits | Anthropic rate limits; our caps in §7 |
| Health | `GET /health` → `{ok:true}` |
