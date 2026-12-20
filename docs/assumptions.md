# Assumptions (exam profile - no live owner)

Michal is not available. Every answer she would give is written here as
**Assumption / Because / If wrong**. Numbered A-xx so other docs can cite them.

## Business numbers

| # | Assumption | Because | If wrong |
|---|---|---|---|
| A-01 | Michal's time is worth 150 ₪/hour | Typical rate of a private Pilates instructor in the Sharon area (a private session sells for 200-250 ₪) | Value number in the proposal changes linearly; price options are re-checked against the 10-30% band |
| A-02 | She works on WhatsApp 1.5 h/day, 6 days/week (her number), about 39 h/month | Her words: "about an hour and a half a day"; no classes on Saturday | - (her number) |
| A-03 | About 70% of those messages are the routine three (spots, cancel, entries left) | Her own three examples; the rest is personal talk, payments and complaints that stay with her | Saving shrinks; still above the price floor down to ~25% |
| A-04 | A punch card costs 600 ₪ (60 ₪ an entry) | Common price for a 10-entry studio card in the area | Risk number in the proposal changes |
| A-05 | About 3 late cancellations / no-shows a week go uncharged today | She says "once a week a mess" plus "someone didn't come and I can't charge her"; 3 is a conservative guess | Risk value changes; not used for the headline value |
| A-06 | Michal is the decision maker and the only admin; the second instructor only needs to see her own class lists | Owner-run studio with one extra trainer | Add an instructor role (out of scope now) |

## Rules - places where Michal's rules are silent

| # | Assumption | Because | If wrong |
|---|---|---|---|
| A-10 | An entry is taken from the card **at booking**; a free cancellation (4+ hours before) gives it back | This makes "late cancel or no-show costs an entry" automatic: nothing to charge later, which is exactly her pain | Switch to "deduct at attendance"; then no-shows need a manual mark |
| A-11 | "Up to 4 hours before" means cancel at exactly 4:00 before start is still free; 3:59 is late | "Up to" includes the limit in everyday Hebrew | One comparison in code (`>=` → `>`) |
| A-12 | "Up to 7 days ahead" means a class that starts within 7×24 hours from now is bookable; 7 days + 1 minute is not | Simplest checkable reading | Change to calendar days |
| A-13 | A waitlist spot costs nothing. When a spot frees up, the first on the waitlist is moved in automatically and an entry is taken; she is notified (in-app now, WhatsApp later) | Michal wants less manual work; first-come is the fairest rule | Switch to "offer and confirm within X hours" |
| A-14 | Someone moved in from the waitlist **less than 4 hours before class** may cancel for free | She did not choose the late spot; charging her would feel unfair and cause the WhatsApp complaints we want to remove | Remove the exception |
| A-15 | Booking needs a valid card: not expired at the class's start time and with at least one free entry | Otherwise the "entry at booking" rule cannot hold | - |
| A-16 | A new trainee cannot book until she has submitted the health declaration | Michal: "fills it in before the first class"; enforcing at booking is the only point the system controls | Allow booking, block at check-in |
| A-17 | A declaration with any "yes" (pregnancy, injury, surgery, blood pressure) does not block booking; it is flagged to Michal and the instructor of that class | The decision is professional, not the system's | Add a block until Michal approves |
| A-18 | Only Michal marks attendance / no-show; a trainee cannot book the same class twice | Prevent double booking | - |
| A-19 | Studio time zone is Asia/Jerusalem; all limits are calculated in it | Kfar Saba | - |

## Places where we do NOT do what Michal asked (and why)

| # | Michal asked | What we build | Because |
|---|---|---|---|
| A-20 | All trainees see who is registered to every class | Everyone sees **how many** are registered. A trainee's first name + initial is shown to others only if she ticked "show my name in class lists" (off by default) | Names + class times + a health/fitness context are personal data; under Israeli privacy law (Amendment 13) showing them to all 180 people needs consent. The community goal stays, by choice |
| A-21 | The assistant says "yes, Pilates in pregnancy is fine" | The assistant never gives medical answers. It says this depends on the stage of pregnancy and her doctor, asks her to mark it in the health declaration and talk to Michal before class | A wrong medical answer can hurt someone and is a liability for the studio. Michal can still tell each woman herself |
| A-22 | Promotions via WhatsApp | Not built. When built: only to trainees who opted in to marketing, separate from reminders, with an "unsubscribe" in every message | Israeli Communications Law §30A ("spam law") requires prior consent for ads; fines per message |
| A-23 | WhatsApp reminders a day before | Not sent for real. The system builds the list of reminders due (a job a WhatsApp provider can call later) | Exam: real WhatsApp not required; needs a Meta Business account and paid templates |

## Product / technical

| # | Assumption | Because | If wrong |
|---|---|---|---|
| A-30 | Trainees log in with phone number + a one-time 6-digit code. Locally the code is printed in the server console instead of sent by SMS | Trainees already identify by phone; no passwords to forget | Add SMS provider (out of scope) |
| A-31 | Michal logs in to the admin with a password she sets in `.env` | One admin, local product | Add proper user management |
| A-32 | Runs on one computer (local), SQLite file | Exam: cloud not required | Move to Postgres + hosting (in the proposal) |
| A-33 | Health declarations are kept while the trainee is active + 1 year, then deleted | Minimisation; no legal reason to keep longer was given | Adjust retention after a lawyer's view |
| A-34 | The schedule is 14 fixed weekly classes (Sun-Fri), seeded from a list Michal would give | She said 14 a week | Admin can add/remove classes |
