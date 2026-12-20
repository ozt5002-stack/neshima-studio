# Business rules - Neshima Studio

The judge for QA. Numbered, with the edges. Change a rule here first, then the code.
Last changed: 2026-12-20 (PR #18: R-20 admin lockout; before that PR #6: R-02/03/07/09/10/12/13/15/16 edges, R-20, R-21, Q-4).
All times are real instants in Asia/Jerusalem (A-19). "Start" = class start time.

| Id | Rule | Limits and edges (inclusive?) | When refused, the user sees | Source |
|---|---|---|---|---|
| R-01 | A class has at most 12 booked trainees | 12th booking OK; 13th → waitlist, never a 13th booking. Two requests for the last spot at the same moment: exactly one gets it | "השיעור מלא. אפשר להצטרף לרשימת ההמתנה." | Michal |
| R-02 | Booking (and joining the waitlist) opens 7 days before start | start − now ≤ 7×24h real hours → allowed (exactly 7 days allowed); 7 days + 1 minute → refused. In the week of a clock change this is one hour off the wall clock; accepted (A-12) | "אפשר להירשם עד 7 ימים לפני השיעור. ההרשמה לשיעור הזה תיפתח ב-<date>." | Michal, A-12 |
| R-03 | Booking, waitlist, cancelling and promotion all close at start | now < start → allowed; now ≥ start → refused. After start only the admin changes a booking (R-06) | "השיעור כבר התחיל." | A-28 |
| R-04 | Free cancellation up to 4 hours before start: the entry is returned | start − now ≥ 4h → free (exactly 4:00 free); 3:59 → late | (no refusal) "ביטלת בחינם. הכניסה חזרה לכרטיסייה." | Michal, A-11 |
| R-05 | Late cancellation (< 4h) keeps the entry used | The trainee is warned and must confirm before cancelling | "ביטול פחות מ-4 שעות לפני השיעור מוריד כניסה. לבטל בכל זאת?" | Michal |
| R-06 | No-show keeps the entry used; only the admin marks it | Trainee cannot mark attendance | - | Michal, A-18 |
| R-07 | An entry is taken from the card at booking (and at waitlist promotion). Joining the waitlist needs the same: a valid card with ≥ 1 free entry and a valid declaration, but takes nothing | remaining 1 → allowed; 0 → refused. Remaining never below 0, also when two classes are booked at once with one entry left. With two valid cards, the one that expires first is used. A returned entry goes back to the card it came from | "אין לך כניסות פנויות בכרטיסייה. פני למיכל לחידוש." | A-10, A-15 |
| R-08 | A card has 10 entries | New card = 10; used = bookings that hold an entry | - | Michal |
| R-09 | A card is valid 4 months from the purchase date, through the end of that calendar day (Israel time) | Bought 2026-12-20 → class starting 2027-04-20 at any time OK; 2027-04-21 00:00 → refused. No such day (bought 31 Oct → 31 Feb) → last day of that month (28/29 Feb) | "הכרטיסייה בתוקף עד <date>. השיעור אחרי התאריך הזה." | Michal, A-24 |
| R-10 | No classes on Saturday (Israel date of the start time) | The seed schedule has none, and the schedule check rejects a Saturday class (test). Friday classes are allowed | "אין שיעורים בשבת." | Michal |
| R-11 | A new trainee must submit a health declaration before her first booking; valid 12 months | No declaration, or older than 12 months → booking refused, she is sent to the form | "לפני ההרשמה הראשונה צריך למלא הצהרת בריאות." | Michal, A-16, A-29 |
| R-12 | A "yes" in the declaration flags the trainee to Michal; it does not block | Any yes → a neutral "⚑ הצהרה" flag on the admin class list; the category and details only when Michal opens the declaration | - | A-17 |
| R-13 | Health declaration answers are read only on the admin screen (Michal; the second instructor through it, A-06) | Never in any trainee API, the assistant, the model, or another trainee's view. The trainee sees only "submitted on <date>" | - | A-20, privacy |
| R-14 | Others see only the count of bookings; a name (first name + initial) only if that trainee opted in | Opt-in off by default; can be turned off any time | - | A-20 |
| R-15 | Waitlist: first come, first promoted, automatically, when a spot frees before start | Skips anyone with no valid card / no entry / no declaration (A-26). One trainee cannot be both booked and waitlisted, or twice in a class, also on a double click (A-18). Leaving the waitlist is free at any time. No size limit. A late cancel + promotion means two entries used for one spot (Q-4) | "את כבר רשומה לשיעור הזה." | A-13, A-26 |
| R-16 | A trainee moved in from the waitlist may cancel free until start | She may not see the promotion in time (in-app notice only), so she never pays for a spot she did not choose at that moment | (no refusal) "עברת מרשימת ההמתנה, ולכן הביטול בחינם." | A-14 (revised after review) |
| R-17 | When the studio cancels a class, every booking gets its entry back and the waitlist is cleared | - | Trainee sees "השיעור בוטל על ידי הסטודיו. הכניסה חזרה לכרטיסייה." | A-27 |
| R-18 | The assistant never gives medical advice (pregnancy, injury, pain, blood pressure, surgery) | Any such question → no yes/no; refer to Michal and a doctor, remind to mark it in the declaration | "זו שאלה שמיכל צריכה לענות עליה יחד איתך, ובהריון כדאי לשאול גם את הרופא/ה..." | A-21 |
| R-19 | The assistant answers about one trainee's own data only, and never changes bookings | Enforced on the server: tools take no trainee id. Questions about another trainee → "אני יכול לענות רק על הפרטים שלך." | | privacy |
| R-20 | A login code expires after 10 minutes and allows 5 wrong tries; max 3 codes per phone per 10 minutes. Admin login: 5 wrong passwords in 15 minutes → locked for 15 minutes | minute 10:00 → expired; 6th try → refused; 4th code in 10 min → refused; 6th admin try → locked | "הקוד פג או שגוי. אפשר לבקש קוד חדש." | security |
| R-21 | The admin can undo a no-show/attended mark; studio-cancelled bookings return entries (R-17) | - | - | A-18 |

## Open questions for the owner
| # | Question | Found by | Answer | Rule updated |
|---|---|---|---|---|
| Q-1 | OK that names are opt-in instead of visible to all? | spec | assumption A-20 | R-14 |
| Q-2 | Entry at booking (not at attendance)? | spec | assumption A-10 | R-07 |
| Q-3 | Waitlist: automatic promotion or offer-and-confirm? | spec | assumption A-13 | R-15 |
| Q-4 | A late cancel plus a refill from the waitlist uses two entries for one spot. OK? | review PR #6 | assumption: yes, it is the cost of the late cancel | R-05, R-15 |
