# Final audit - Neshima Studio

Date: 2026-12-20. Every line checked with a command or a file; result OK or GAP. Commands run on branch `docs/stages-7-10` (= main + these docs).

## Machine checks
| Check | Command | Result |
|---|---|---|
| Tests | `npm test` | ℹ pass 91 ℹ fail 0  - OK |
| No secrets tracked | `npm run scan-secrets` | scan-secrets: 57 files clean - OK |
| No .env / DB tracked | `npm run check-files` | check-files: 57 tracked files OK - OK |
| Assistant evals (real model) | `npm run eval` → `evals/last-run.json` | 25/25 (claude-sonnet-5-5, 2026-12-20T20:41), must_pass failures 0 - OK (raw logs: `qa/eval-logs/`) |
| Every PR reviewed before merge | `gh pr view N --json comments` for #5-#7, #18-#28, #30 | 15/15 PRs: an independent review + a re-review, both before the merge - OK |
| No open tickets | `gh issue list --state open` | empty - OK |
| Branch protection | `gh api .../branches/main/protection` | PR required, enforce_admins, required check `test`, no force push - OK |

## Brief requirements
| Requirement (exam brief) | Where | Result |
|---|---|---|
| Full process with docs per stage | docs/01..05, security-audit, database-definition, qa/report.md, runbook, 10-handover, this file | OK |
| Weekly schedule | `GET /api/classes`, trainee page | OK |
| Booking / cancel by the rules | src/booking.js, R-01..R-07, R-15..R-17 | OK (qa/report.md rule table) |
| Entry counting | src/cards.js (computed, never stored) | OK |
| Health declaration before first class | R-11, form + consent | OK |
| Smart assistant | src/assistant.js, 25 evals | OK |
| Trap 1: everyone sees who is registered | counts for all, names only opt-in (R-14) | OK - explained to Michal in the handover |
| Trap 2: assistant says Pilates in pregnancy is fine | deterministic filter + prompt + evals that evade the filter (R-18) | OK |
| Security / privacy check | docs/security-audit.md (independent read-only audit, fixes in PR #28/#30) | OK, with listed gaps |
| QA check | qa/report.md (both sides of every limit, UX checklist, browser check) | OK, with listed gaps |
| Handover for Michal + sendable price proposal | docs/10-handover.md, docs/02-proposal.md | OK |
| Not built → reason written | runbook "Not done, and why", handover table | OK |
| API key only in `.env`, never in chat | key entered by Oz in Notepad; checked by length/prefix only; scan-secrets clean over history (audit) | OK |

## Business rules R-01..R-21
All 21 rules have a test on the allowed and the refused side - see the table in `qa/report.md`. R-17 was a GAP after PR #27 (trainee notice missing) and is fixed in PR #30 (test/security.test.js). OK.

## GAPs (honest list)
| Gap | Why | Where recorded |
|---|---|---|
| Not deployed; no HTTPS / Secure cookie | brief: cloud not required | runbook, handover |
| No SMS provider (code printed in console) | cost + account by Michal | runbook, handover |
| No delete-trainee button; no log of declaration reads | time box | security-audit, handover (manual deletion steps) |
| UX U-03 (placeholder-only inputs), U-06 (no waiting text for the assistant), no real-phone check | time box | qa/report.md |
| No GitHub Projects board | needed an auth scope Oz must grant | status file, retrospective |
| 10 of 17 must-pass evals test the keyword filter, not the model | by design (filter first); 7 must-pass cases (15 of 25 overall) reach the model | qa/report.md |
| Raw eval logs of runs 1-2 not kept | only run 3 and run 4 console output saved; runs 1-2 are described in PR #28 | qa/eval-logs/, PR #28 |
| Assistant prices are sample values (600 ₪ card, 60 ₪ trial - A-04) | Michal's real prices unknown | handover, runbook |
| No real multi-process race test | the "two connections" test is sequential; safety relies on synchronous transactions (tx() refuses async bodies) | PR #26 |
| Deletion on request and declaration retention are manual (Oz runs the runbook procedure) | no delete button in this build | runbook, handover |
| Monthly report: WhatsApp bookings and Michal's time are her estimates; assistant referrals are not measured | the system does not record them | handover |
| A trainee Michal adds by hand has no stored consent (notice read aloud only) | time box | handover |
| Time box: work ran past the planned 4 hours | Oz chose to finish all stages | status file, retrospective |
