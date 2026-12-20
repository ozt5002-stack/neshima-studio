# Architecture - Neshima Studio (approach B)

Input: `docs/03-spec.md` (approach B chosen at Stop 1), `qa/business-rules.md`.

## 1. Components

| Component | Responsible for one thing |
|---|---|
| Web pages (`public/`, plain HTML/JS, Hebrew RTL) | showing the schedule, forms and chat; **no rule is enforced here** |
| API server (`src/server.js`, Node 24 + Express) | auth, input validation, calling the rules module, returning only allowed fields |
| Rules module (`src/rules.js`) | pure functions for R-01..R-17 (time windows, capacity, card validity). Deterministic, unit-tested |
| Booking service (`src/booking.js`) | book / cancel / waitlist / promote inside one DB transaction |
| Database (SQLite file via built-in `node:sqlite`) | the only source of truth |
| Assistant (`src/assistant.js`) | answers trainee questions via the Anthropic Messages API with **read-only** tools scoped to the logged-in trainee; medical pre-filter (R-18) runs before the model |
| Anthropic API (external) | the language model |
| Console "SMS" | prints the login code locally instead of an SMS (A-30) |

## 2. Data flow

```mermaid
flowchart LR
  T[Trainee browser] -->|phone| A[API server]
  A -->|code printed| C[Console SMS stub]
  T -->|code -> session cookie| A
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
| trainees | id; phone **P** (login, contact); first_name **P** (lists, greeting); last_initial **P** (opt-in display); show_name (R-14 opt-in, default 0); created_at |
| health_declarations | id; trainee_id (unique: one current declaration, replaced on renewal); pregnant **S**; injury **S**; surgery_last_year **S**; blood_pressure **S**; details **S** (short free text so the instructor knows what to watch; max 300 chars); consent_at (proof of notice + consent); submitted_at (R-11 12-month validity) |
| cards | id; trainee_id; purchased_on (R-09); entries_total = 10 (R-08); created_at |
| classes | id; starts_at (ISO instant); duration_min; title; instructor; capacity = 12; cancelled (R-17) |
| bookings | id; class_id; trainee_id; card_id (which card paid, null on waitlist); status: `booked`/`waitlist`/`cancelled_free`/`cancelled_late`/`attended`/`no_show`/`refunded_studio`; created_at; promoted_at (R-16); cancelled_at |
| login_codes | phone; code_hash (sha256, never the code); expires_at (10 min); attempts (max 5) |
| sessions | token_hash; role (`trainee`/`admin`); trainee_id; expires_at |
| assistant_usage | day; trainee_id; count (rate limits) |

Entries used on a card = bookings with that card_id and status in `booked, cancelled_late, attended, no_show`. Remaining = 10 − used. Not stored, so it cannot drift.
Dropped on purpose: email, birth date, address, ID number, full last name, chat history (not stored; only counts). Marketing consent is not stored because marketing is not built (A-22).

## 4. Decision log

| # | Decision | Options | Reason |
|---|---|---|---|
| D-1 | Node 24 + Express, plain HTML/JS | Next.js; Python/FastAPI | One small server, no build step, Oz can run `npm start`. Node 24 has `node:sqlite` built in |
| D-2 | SQLite locally (`DATA_DIR`), Postgres at go-live | Google Sheets; Postgres now | Sheets = last write wins → the double-booking bug. SQLite gives real transactions; one process locally |
| D-3 | Double booking prevented by `BEGIN IMMEDIATE` transaction around count-and-insert + unique index on active (class_id, trainee_id) | app-level lock; optimistic retry | SQLite takes the write lock at BEGIN IMMEDIATE, so two bookings serialize; the index is a second wall |
| D-4 | Entry taken at booking (A-10) | deduct at attendance | Late cancel / no-show then cost an entry with no extra step |
| D-5 | Login: phone + one-time code; admin: password from `.env` | passwords for trainees; magic links | Trainees already identify by phone; no password to forget |
| D-6 | Assistant model `claude-sonnet-5-5` (env `ANTHROPIC_MODEL`) | Haiku 5.5; Opus 5.5 | The task is conversation + tool choice + a safety refusal, the workhorse tier; Haiku is documented for classification/routing. Volume is tiny, so cost difference is a few shekels |
| D-7 | Assistant is read-only, tools scoped server-side to the session's trainee id; the model never receives a trainee id it can change | let the model book/cancel | A fooled model cannot touch bookings or read someone else's data (R-19) |
| D-8 | Medical questions caught by a deterministic keyword filter **before** the model, plus a prompt rule | prompt only | R-18 is must-never-fail; a filter is checkable by a test; the prompt covers phrasing the filter misses (eval) |
| D-9 | No API key → assistant returns a fixed "not available, see schedule / ask Michal" message; app works | crash; fake answers | Spec "done when" |
| D-10 | No reminders at all in this version | a list endpoint; Twilio / WhatsApp Cloud API | Reminders are in the extended option only (proposal); real sending needs a Meta account and paid templates (A-23) |

## 5. Providers - 5 questions

| Question | Anthropic API (only external provider) |
|---|---|
| Reports | SOC 2 Type II and ISO 27001 published in Anthropic's Trust Center (to re-check before go-live) |
| Region | Processed in the US by default; no choice needed for this data because **no health data and no phone number are sent** to the model - only first name, card counts, schedule |
| Contract | Commercial Terms include a DPA; accepted with the API account (Michal's own account at go-live) |
| Training | API inputs are not used for training by default; kept for a limited period for abuse monitoring (check current policy at go-live) |
| Leaving | Nothing is stored at the provider by us; switching model = change one env var |

Local SQLite and console have no provider. At go-live hosting + SMS providers get the same 5 questions (proposal).

## 6. Threat model (10 minutes)

**Assets:** health declarations (sensitive), phone numbers + names of ~180 women, who is where and when (class lists), card balances, admin access, API key.

**Doors:**
1. `POST /api/auth/request-code` + `verify-code` - guessing codes, flooding.
2. Trainee API (`/api/classes`, `/api/bookings`, `/api/me`) - reading other trainees' data (IDOR), booking past the rules by calling the API directly.
3. `/api/assistant` - prompt injection to leak data or other trainees' details; cost abuse.
4. `/api/admin/*` - weak password, no session check.
5. The SQLite file and `.env` on Michal's computer / in git.

**Worst day (ranked):** (1) health declarations of all trainees exposed; (2) anyone can log in as anyone (code guessing) and cancel or see bookings; (3) API key leaked → bill; (4) rules bypassed via direct API calls (13th booking, free late cancel).

**Fixes (never trust what arrives; check on the server every time):** declarations returned only by admin routes, never selected in trainee queries (test); codes 6 digits, hashed, 10-minute expiry, 5 attempts, 3 requests per phone per 10 min; session cookie HttpOnly + SameSite=Strict, token stored hashed; every rule enforced in the booking service, not the page; trainee id always from the session, never from the request body; assistant tools take no id argument; `.env` and `*.db` in `.gitignore`, secrets scan in CI; admin password compared with `timingSafeEqual`, admin login rate-limited; outputs escaped in the page (`textContent`, never `innerHTML` with data).

## 7. Limits and cost

- Per trainee: 20 assistant messages per hour (`assistant_usage`).
- Per minute against the model: max 30 calls/minute for the whole app.
- Daily cap: `ASSISTANT_DAILY_CAP` (default 300 calls/day ≈ a few dollars at most); over the cap → the fixed fallback message.
- Max 4 tool rounds per question; max_tokens 600.

## 8. Deployment shape (answered now, built locally only)

| Question | Answer |
|---|---|
| Frontend | static files served by the same Express server |
| Backend | one Node process |
| Communication | JSON over HTTP, same origin (no CORS) |
| Database | SQLite file in `data/` locally; Postgres at go-live via `DATABASE_URL` (not built now) |
| Secrets | `.env` (gitignored): `ANTHROPIC_API_KEY`, `ADMIN_PASSWORD`, `SESSION_SECRET`; `.env.example` lists names only |
| Scheduled jobs | none now; the extended option adds a daily 18:00 reminder job |
| External limits | Anthropic rate limits; our caps in §7 |
| Health | `GET /health` → `{ok:true}` |
