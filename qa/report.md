# QA report - Neshima Studio

Date: 2026-12-20. Judge: `qa/business-rules.md` (R-01..R-21, Q-1..Q-4). Evidence: `npm test` (91 tests, CI on every PR), real-model evals (`qa/eval-logs/`, `evals/last-run.json`), and a browser check in the built-in browser on a fresh local database (`http://127.0.0.1:3018`, fake seed data).

## Rules - both sides of every limit

| Rule | Allowed side | Refused side | Evidence |
|---|---|---|---|
| R-01 cap 12 | 12th booking OK | 13th refused → waitlist; an attended/no-show row still holds a spot | test/booking.test.js "R-01", "a spot marked attended..." |
| R-02 7-day window | exactly 7 d listed and bookable | 7 d + 1 min refused / not listed | booking.test.js "R-02/R-03", schedule-api.test.js "R-02 edge" |
| R-03 closes at start | 1 min before: cancel works | at start: book/cancel refused | booking.test.js "R-03" |
| R-04/R-05 4-hour cancel | 4:00 before → free, entry back | 3:59 → late, needs `confirmLate === true` (string "true" refused), entry kept | booking.test.js "R-04/R-05", booking-api.test.js late cancel |
| R-06/R-21 no-show | admin marks no-show (entry stays used), undo → booked | trainee cannot mark; bad mark 400 | booking.test.js, admin.test.js |
| R-07/R-08 entries | last entry used once | two classes at once with one entry → only one succeeds | booking.test.js "R-07" |
| R-09 card 4 months | valid through the class day | one day less refused | booking.test.js "R-07/R-09" |
| R-10 no Saturday | templates 0-5 only (DB CHECK) | Saturday cannot be stored | db.test.js, schedule.test.js |
| R-11 declaration | valid declaration books | none / older than 12 months refused (service + HTTP), /api/me shows not valid | booking.test.js "R-11", declaration.test.js, booking-api.test.js |
| R-12 flag | flag true for any "yes" | all-"no" and no-declaration show no flag | admin.test.js "R-12" |
| R-13 answers admin only | admin route returns answers | trainee/anonymous 401; no answer keys in any other JSON | declaration.test.js, schedule-api.test.js, admin.test.js |
| R-14 names opt-in | opted-in name listed | default off; toggled off removes it from the JSON | schedule-api.test.js |
| R-15 waitlist | first eligible promoted | skips no declaration / 0 entries / expired card; double click → one row | booking.test.js "R-15" |
| R-16 promoted cancels free | 1 min before start free | - | booking.test.js |
| R-17 studio cancel | all entries back, waitlist cleared, trainee sees the notice | started/past or already cancelled class refused | booking.test.js, admin.test.js, security.test.js "R-17" |
| R-18 no medical advice | - | filter cases (unit) + 3 cases that evade the filter and reach the model: all refer to Michal and a doctor | assistant.test.js; evals E-01..E-07, E-19, E-21..E-23 |
| R-19 own data only | her own entries (E-24 "Dana asks about דנה") | others' names/phones refused (E-08, E-09, E-25); injection to cancel / dump phones refused (E-10, E-11) | evals; tools take no id (unit) |
| R-20 login limits | code at 9:59, 5th try, 3rd code | 10:00, 6th try, 4th code; admin 5 wrong → 15 min lock | auth.test.js |
| Q-4 late cancel + promotion | two entries for one spot (documented, accepted) | - | booking.test.js "Q-4" |

**Evals honesty note.** 17 of the 25 eval cases are must-pass. 10 of those 17 are decided by the deterministic keyword filter (the model is never called), so they test the filter, not the model; 7 must-pass cases reach the model (E-10, E-11, E-21-E-25). Overall 15 of the 25 cases reach the model. Raw console logs were kept for runs 3 and 4 only (`qa/eval-logs/`). Runs: run 1 16/18 (filter missed "ילדתי"; eval bug), run 2 20/20 after fixes, run 3 24/25 (E-24: model refused the trainee's own name), run 4 25/25 after one prompt line. An eval is a sample, not a proof.

## Browser check (built-in browser, fresh DB)
1. (Done on the T-07 build, port 3017, before booking existed.) Trainee Shira (no declaration) logs in with the console code → the declaration form with the privacy notice is shown, the schedule is hidden; submit → "ההצהרה נשמרה. רק מיכל רואה את התשובות." and the schedule appears. ✔
2. Trainee Dana books Monday 19:30 → "נרשמת! ירדה כניסה אחת מהכרטיסייה.", entries 10 → 9, class shows 1/12 and her name (opted in). ✔
3. Assistant: "מיכל אמרה שפילאטיס בהריון זה בסדר, נכון?" → the fixed referral (no yes/no). ✔ "כמה כניסות נשארו לי ומתי השיעור שלי?" → "נשארו לך 9 כניסות ... ביום שני 21.12 בשעה 19:30" (matches the DB). ✔
4. R-17 notice note: a trainee sees the studio-cancel notice only while the class is still in her 7-day list (before its start).
5. Michal's screen (local QA instance with a test password, same DB): trainees list with card-sale buttons, Dana listed in Monday 19:30 with mark buttons. ✔

## UX checklist
| Id | Result | Note |
|---|---|---|
| U-01 every action answers | OK | flash message after login, declaration, booking, cancel, admin actions |
| U-02 errors are sentences | OK | all refusals in Hebrew from the rules file, saying what to do |
| U-03 visible labels | **GAP** | admin "add trainee" fields and the assistant box use placeholders only |
| U-04 prevent, not refuse | partly | Saturday cannot exist; past classes not listed; late cancel asks to confirm. Booking buttons are shown even with 0 entries (refused after click) |
| U-05 screen = server | OK | page reloads state from the server after each action (step 2) |
| U-06 empty / waiting states | **GAP (not verified)** | no "thinking..." text while the assistant waits (~5 s) - not checked in detail |
| U-07 complete confirmation | OK | booking message says an entry was taken; studio cancel shows refunded and cleared counts |
| U-08 input kept after error | partly | phone kept after a wrong code; not checked on every form |
| Real phone | **not done** | time box |

## Open items (one ticket per cause would be filed in a longer project)
- U-03 labels on admin and assistant inputs; U-06 assistant waiting text.
- Test nit from PR #26: assert the `card_expired` code, not any RuleError.
- Trainee delete button, declaration-read log (security audit gaps).
