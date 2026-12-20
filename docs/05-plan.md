# Plan - Neshima Studio

Input: `docs/03-spec.md`, `docs/04-architecture.md`, `qa/business-rules.md`.

## Goal
Michal's WhatsApp time for booking questions: ~9 h/week → ≤ 4 h/week one month after go-live (spec §4).

## Epics
| Epic | Outcome (number, date) | Out |
|---|---|---|
| E-1 Self-service booking | every booking/cancel in the pilot goes through the site; 0 double bookings; exam: local version 2026-12-20 | payments, WhatsApp |
| E-2 Assistant | ≥ 90% of eval cases correct, 100% of medical cases refer; exam: 2026-12-20 | assistant actions (booking), marketing drafts |

## Features
- **F-1 Book a class** - As a trainee, I want to book a free spot myself, so that I don't need to WhatsApp Michal.
  Given a class starting in exactly 7 days and 5 booked, When I book, Then I am booked and my entries drop by 1. Given 7 days + 1 minute, Then refused (R-02). Given 12 booked, Then I'm offered the waitlist (R-01).
- **F-2 Cancel** - As a trainee, I want to cancel myself and know the cost first. Given exactly 4:00 before, Then free (R-04); 3:59 → warning + entry kept (R-05).
- **F-3 Health declaration** - As a new trainee I fill it once before booking (R-11), only Michal sees it (R-13).
- **F-4 Ask the assistant** - As a trainee I ask "how many entries do I have?" and get the true number; a medical question gets a referral (R-18).
- **F-5 Manage the studio** - As Michal I see lists with health flags, mark no-show (R-06), record a card sale, cancel a class (R-17).

## Tickets (in build order; the app runs after each one)

Each ticket is a GitHub issue with the full 8-part text; summary here.

| # | Title | Rules | Done when (short) | Issue |
|---|---|---|---|---|
| T-01 | Add server skeleton with /health and CI | - | `npm test` runs in CI; `/health` → `{ok:true}`; secrets scan step; binds 127.0.0.1 | #8 |
| T-02 | Add database schema with fake seed data | R-08 | tables + pragmas + partial unique index; 14 templates; fake trainees + cards; schema test | #9 |
| T-03 | Generate the next 8 days of classes from templates | R-10 | idempotent; Israel wall time (DST test); no Saturday (test) | #10 |
| T-04 | Add rules module with edge tests | R-01..R-05, R-07, R-09, R-11, R-16 | both sides of every limit tested | #11 |
| T-05 | Add phone-code and admin login | R-20 | code hashed, expiry, 5 attempts, 3 per 10 min, lockout; HttpOnly cookie; tests | #12 |
| T-06 | Show the weekly schedule with counts and opt-in names | R-02, R-13, R-14 | counts shown; names only if opted in; no health fields in API (test) | #13 |
| T-07 | Require a health declaration before first booking | R-11, R-12, R-13 | form with privacy notice + consent; booking refused without it; admin-only read | #14 |
| T-08 | Book, cancel and waitlist through one booking service | R-01..R-07, R-09, R-15..R-17 | two-connection test: 1 of 2 wins; double click; all edge tests; UI buttons | #15 |
| T-09 | Add admin screen for lists, attendance and cards | R-06, R-12, R-17, R-21 | mark/undo no-show, add card, cancel class, neutral flags | #16 |
| T-10 | Add read-only assistant with medical referral | R-18, R-19 | tools match DB; filter tests; no-key fallback test; eval set with must_pass | #17 |

Riskiest unknown first? The model call (T-10) is the riskiest, but it needs data and login to be meaningful; it is isolated (read-only tools, fallback without key), so a bad surprise there cannot break booking. Concurrency (D-3) is tested in T-08.

## Spec "done when" → tickets
| Spec done-when | Ticket |
|---|---|
| `npm test` incl. both sides of every limit | T-01, T-04, T-08 |
| two simultaneous bookings, one wins | T-08 |
| no declaration → no booking | T-07, T-08 |
| declaration never in trainee API | T-06, T-07 |
| names only opt-in | T-06 |
| assistant true entries + medical refusal | T-10 |
| app runs without API key | T-10 |
| Michal marks no-show, count stays reduced | T-09 |
| full flow in browser | QA (stage 8) |

## Ticket size (conscious trade-off)
The review of this plan flagged titles that bundle related parts (T-01 server + CI, T-05 two logins, T-08 book + cancel + waitlist, T-09 admin screen). Each is one user-visible capability that cannot be tested half-built in this app; splitting them would add ~8 PR/review cycles the 4-hour exam cannot hold. Recorded here and in `docs/retrospective.md` rather than hidden.

## Time
Build block 1 h 45 for 10 tickets (exam). If time runs short, cut the admin "undo" (R-21) first and record it as a gap - never a test or a rule.

## Changes during the build
- The trainee page moved from T-06 to T-07 (review of PR #24): the page cannot work without /api/me and the declaration form. Noted on issues #13 and #14.
- A security-fix ticket was added after the audit: issue #29, PR #30 (also delivers the R-17 trainee notice found missing in the PR #27 review).
