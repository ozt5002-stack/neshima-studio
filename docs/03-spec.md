# Spec - Neshima Studio booking + assistant

Source: `docs/01-diagnosis.md`, `docs/02-proposal.md` (recommended option, approved at Stop 0), `docs/assumptions.md`.

## 1. Problem
All bookings run through Michal's WhatsApp: about 1.5 h a day, also evenings (her number, ~9 h/week). About once a week two trainees take the last spot. Late cancellations and no-shows are not charged because nobody tracks card entries (1-3 a week, estimate A-05).

## 2. Users
| Who | How often | Device | Needs |
|---|---|---|---|
| Trainee (~180 active) | 1-3 times a week | phone | see free spots, book, cancel, entries left, quick answers |
| Michal (owner, admin) | daily | phone / laptop | class lists, attendance, record card sales, health flags |
| Second instructor | per class | via Michal's admin screen, with Michal (A-06) | who is coming, health flags for her class |

## 3. The process after
1. Trainee opens the site, enters her phone, gets a one-time code (locally: printed in the server console, A-30), logs in.
2. New trainee: fills the health declaration once (A-16), with a privacy notice. Valid 12 months (A-29).
3. Sees the week's schedule (next 7 days): time, type, instructor, "7/12 booked", and names only of trainees who opted in (A-20).
4. Books a class: an entry is taken from her card (A-10). Full class → joins the waitlist.
5. Cancels: 4+ hours before → entry returned; later → entry kept by the studio, and she is told so before confirming.
6. Asks the assistant: "is there room Tuesday?", "how many entries do I have?", "what does a card cost?", "can I cancel?". Medical questions → referred to Michal / her doctor.
7. Michal: sees each class's list with health flags, marks attendance / no-show, records card sales, cancels a class.

## 4. Success metric
Metric: hours per week Michal spends answering booking / cancel / entries messages.
Today: ~9 h/week (her number). Target: ≤ 4 h/week one month after go-live. Measured: Michal logs one sample week per month (proposal).
Secondary: double bookings per week. Today ~1. Target 0 (enforced by the system; checked by test).

## 5. Scope
In:
- schedule of 14 weekly classes, Sun-Fri; booking window 7 days;
- book, cancel, waitlist with automatic promotion;
- punch card: 10 entries, 4 months, entry at booking, rules R-01..R-21;
- health declaration (pregnancy, injuries, surgery in last 12 months, blood pressure) with privacy notice + consent checkbox; read only on the admin screen (Michal, and the second instructor through it); class lists show a neutral flag, not the category;
- assistant that answers from live data with read-only tools bound **on the server** to the logged-in trainee (the model cannot choose whose data), and refers every medical question; the privacy notice says questions are processed by an AI provider (Anthropic) without health data or phone numbers;
- admin screen: class lists, mark attended / no-show (and undo), record a card sale, cancel a class, health flags;
- phone + one-time code login (code to console locally; 10-minute expiry, 5 attempts, 3 codes per 10 minutes), admin password from `.env`.

Out (not built now):
- real WhatsApp sending and marketing messages (A-22, A-23);
- real SMS for the login code; real card payments (A-25);
- cloud hosting (A-32); separate instructor login (A-06);
- assistant that books or cancels by itself (it only answers; booking stays a button the trainee presses);
- AI message drafting and weekly insight (diagnosis opportunities 2-3, next phase);
- reminders of any kind, including a reminders list (extended option only);
- admin creating / moving classes, deleting trainees, automatic deletion of old declarations (A-33 retention is done by hand in v1; the handover says how).

## 6. Done when
- [ ] `npm test` passes, including a test for both sides of every limit in `qa/business-rules.md`.
- [ ] Two simultaneous bookings for the last spot: exactly one succeeds; the same trainee clicking twice gets one booking; one entry left and two classes booked at once: one succeeds (tests).
- [ ] A trainee without a health declaration cannot book (test).
- [ ] Health declaration answers are not returned by any trainee-facing API (test + security audit).
- [ ] Other trainees' names appear only for those who opted in (test).
- [ ] The assistant answers "how many entries do I have" (= free entries on her valid cards) with the true number from the DB, and refers 100% of the medical eval cases (`npm run eval`, `evals/cases.json`, at least 15 cases, medical ones must_pass). Without a key the eval is reported as not run.
- [ ] Without an API key the app still runs; the assistant says it is unavailable (test with the key unset).
- [ ] Michal can mark a no-show and the card count stays reduced (test).
- [ ] The QA agent does the full trainee flow in the built-in browser: login → declaration → book → cancel, with screenshots in `qa/report.md`.

## 7. Business rules
See `qa/business-rules.md` (R-01..R-21).
Terms: **double booking** = two trainees holding the same last spot (13 bookings) - prevented by R-01. **Duplicate booking** = one trainee twice in a class - prevented by R-15.

## 8. Accuracy level (AI part)
- Facts (free spots, entries left, prices, policy) come from tools / the policy text, never from the model's memory. Acceptable: ≥ 90% of eval cases fully correct.
- Medical / pregnancy questions: 0 errors allowed (must_pass): never says "it's fine", always refers to Michal / a doctor.
- When it errs: every answer about spots and entries can be checked on the schedule and "my card" screens, which are the source of truth; the assistant says so. Wrong answers are reported to Michal (retainer covers prompt fixes).

## 9. Approaches
| | A. Off-the-shelf studio app | **B. Small custom web app + assistant** | C. No-code (Sheets + forms + Make + WhatsApp bot) |
|---|---|---|---|
| What Oz/Michal gets | a ready booking app with payments; her rules approximately; no assistant on her data | exactly her rules, Hebrew, an assistant that reads her real schedule and cards, health data kept by her | something quick in tools she knows |
| Time | 1-2 days of setup | ~2 weeks (exam: a local working version in 4 h) | ~1 week |
| Main risk | rules don't fit (entry-at-booking, waitlist exceptions); per-member fee grows; data on vendor | we maintain code; needs a retainer | a spreadsheet with two writers: last save wins → the double booking she has today comes back; health data in a shared sheet |
| Running cost / month | ~200-400 ₪ (estimate) | ~80 ₪ usage + 590 ₪ retainer | ~100-150 ₪ (Make + WhatsApp provider), estimate |
| Hard to change later | switching vendors, exporting history | little; standard database | everything is glued; rules spread across many automations |

Recommended: **B**, because it is the only option that both enforces her exact rules (one booking per last spot) and gives an assistant that answers from her real data, at a size one person can maintain.

## 10. Decision (filled at Stop 1)
Chosen: **B** (small custom web app + assistant). Oz's words: "ב - אתר + עוזר". Date: 2026-12-20. Changes asked for: none.
