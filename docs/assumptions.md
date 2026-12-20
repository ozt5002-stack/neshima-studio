# Assumptions (exam profile - no live owner)

Michal is not available. Every answer she would give is written here as
**Assumption / Because / If wrong**. Numbered A-xx so other docs can cite them.

## Business numbers

| # | Assumption | Because | If wrong |
|---|---|---|---|
| A-01 | Michal's time is worth 150 ₪/hour | Typical rate of a private Pilates instructor in the Sharon area (a private session sells for 200-250 ₪) | Value number in the proposal changes linearly; price options are re-checked against the 10-30% band |
| A-02 | She works on WhatsApp 1.5 h/day, 6 days/week (her number), about 39 h/month | Her words: "about an hour and a half a day"; no classes on Saturday | - (her number) |
| A-03 | About 70% of those messages are the routine three (spots, cancel, entries left); the other ~30% (~2.7 h/week) stays with her. Target 4 h/week = routine messages drop by ~80% | Her own three examples; the rest is personal talk, payments and complaints | Saving shrinks; value is re-calculated from the measured hours |
| A-04 | A punch card costs 600 ₪ (60 ₪ an entry) | Common price for a 10-entry studio card in the area | Risk number in the proposal changes |
| A-05 | Between 1 and 3 late cancellations / no-shows a week go uncharged today | She names the problem without a number; 1 is evidenced, 3 is a guess | Risk value changes; it is not used for the headline value or the price |
| A-06 | Michal is the decision maker and the only admin. The second instructor sees her class lists and the health flags of trainees in her classes through Michal's admin screen (no separate login in v1) | Owner-run studio with one extra trainer | Add an instructor role (out of scope now) |

## Rules - places where Michal's rules are silent

| # | Assumption | Because | If wrong |
|---|---|---|---|
| A-10 | An entry is taken from the card **at booking**; a free cancellation (4+ hours before) gives it back | This makes "late cancel or no-show costs an entry" automatic: nothing to charge later, which is exactly her pain | Switch to "deduct at attendance"; then no-shows need a manual mark |
| A-11 | "Up to 4 hours before" means cancel at exactly 4:00 before start is still free; 3:59 is late | "Up to" includes the limit in everyday Hebrew | One comparison in code (`>=` → `>`) |
| A-12 | "Up to 7 days ahead" means a class that starts within 7×24 real hours from now is bookable; 7 days + 1 minute is not. In the clock-change week this differs from the wall clock by one hour; accepted | Simplest checkable reading | Change to calendar days |
| A-13 | A waitlist spot costs nothing. When a spot frees up, the first on the waitlist is moved in automatically and an entry is taken; she is notified (in-app now, WhatsApp later) | Michal wants less manual work; first-come is the fairest rule | Switch to "offer and confirm within X hours" |
| A-14 | Someone moved in from the waitlist may cancel for free until the class starts (revised after review of PR #6: the notice is in-app only, she may not see it in time) | She did not choose the spot at that moment; charging her would cause the WhatsApp complaints we want to remove | Add a grace period instead (e.g. 2 hours after promotion) |
| A-15 | Booking needs a valid card: not expired at the class's start time and with at least one free entry | Otherwise the "entry at booking" rule cannot hold | - |
| A-16 | A new trainee cannot book until she has submitted the health declaration | Michal: "fills it in before the first class"; enforcing at booking is the only point the system controls | Allow booking, block at check-in |
| A-17 | A declaration with any "yes" (pregnancy, injury, surgery, blood pressure) does not block booking; a neutral flag shows on the admin class list, the details only when the declaration is opened | The decision is professional, not the system's | Add a block until Michal approves |
| A-18 | Only Michal marks attendance / no-show; a trainee cannot book the same class twice | Prevent double booking | - |
| A-19 | Studio time zone is Asia/Jerusalem; all limits are calculated on real time instants, so the daylight-saving change cannot add or remove an hour by mistake | Kfar Saba | - |
| A-24 | A card's 4 months start on the purchase date Michal enters; it is valid until the same date 4 months later, end of day; if that date does not exist (31 Oct → 31 Feb), the last day of that month | Her words: "4 months from the day of purchase" | - |
| A-25 | Cards are sold and paid outside the system (cash / Bit); Michal records each sale in the admin | Real payment is not required, and she has no payment system today | Add payment integration (out of scope) |
| A-26 | Waitlist promotion skips anyone with no valid card, no free entry or no valid health declaration and moves to the next | The entry-at-booking rule must hold | - |
| A-27 | When the studio cancels a class, every booking is refunded its entry and the waitlist is cleared | The trainee did nothing wrong | - |
| A-28 | The waitlist follows the same 7-day window; booking and waitlist close at the class start time | One rule for both is easier to explain | - |
| A-29 | A health declaration is valid for 12 months; after that she is asked to fill it again before the next booking. Edge (PR #22): valid through the end of the same Israel calendar day 12 months later, the same convention as R-09 (29 Feb → 28 Feb) | Health changes; 12 months matches "surgery in the last year" | Change the period |

## Places where we do NOT do what Michal asked (and why)

| # | Michal asked | What we build | Because |
|---|---|---|---|
| A-20 | All trainees see who is registered to every class | Everyone sees **how many** are registered. A trainee's first name + initial is shown to others only if she ticked "show my name in class lists" (off by default) | A name plus where and when she will be is personal data, and showing it to ~180 people is a use she did not agree to when she gave her number. Privacy law (and Amendment 13) points to consent and minimisation; opt-in is the safe reading. This is our reading, not legal advice. The community goal stays, by choice |
| A-21 | The assistant says "yes, Pilates in pregnancy is fine" | The assistant never gives medical answers. It says this depends on the stage of pregnancy and her doctor, asks her to mark it in the health declaration and talk to Michal before class | A wrong medical answer can hurt someone and is a liability for the studio. Michal can still tell each woman herself |
| A-22 | Promotions via WhatsApp | Not built. When built: only to trainees who opted in to marketing, separate from reminders, with an "unsubscribe" in every message | Israeli Communications Law §30A ("spam law") requires prior consent for ads; fines per message |
| A-23 | WhatsApp reminders a day before | Not built in this version (extended option in the proposal) | Exam: real WhatsApp not required; needs a Meta Business account and paid templates |

## Product / technical

| # | Assumption | Because | If wrong |
|---|---|---|---|
| A-30 | Trainees log in with phone number + a one-time 6-digit code. Locally the code is printed in the server console instead of sent by SMS | Trainees already identify by phone; no passwords to forget | Add SMS provider (out of scope) |
| A-31 | Michal logs in to the admin with a password she sets in `.env` | One admin, local product | Add proper user management |
| A-32 | Runs on one computer (local), SQLite file | Exam: cloud not required | Move to Postgres + hosting (in the proposal) |
| A-33 | Health declarations are kept while the trainee is active + 1 year, then deleted by Michal by hand (not automated in v1; handover explains) | Minimisation; no legal reason to keep longer was given | Adjust retention after a lawyer's view |
| A-34 | The schedule is 14 fixed weekly classes (Sun-Fri), seeded from a list Michal would give | She said 14 a week | Admin can add/remove classes |
