# Business rules - Neshima Studio

The judge for QA. Numbered, with the edges. Change a rule here first, then the code.
Last changed: 2026-12-20 (first version, from Michal's rules + `docs/assumptions.md`).
All times are real instants in Asia/Jerusalem (A-19). "Start" = class start time.

| Id | Rule | Limits and edges (inclusive?) | When refused, the user sees | Source |
|---|---|---|---|---|
| R-01 | A class has at most 12 booked trainees | 12th booking OK; 13th → waitlist, never a 13th booking. Two requests for the last spot at the same moment: exactly one gets it | "השיעור מלא. אפשר להצטרף לרשימת ההמתנה." | Michal |
| R-02 | Booking opens 7 days before start | start − now ≤ 7×24h → allowed (exactly 7 days allowed); 7 days + 1 minute → refused | "אפשר להירשם עד 7 ימים לפני השיעור. ההרשמה לשיעור הזה תיפתח ב-<date>." | Michal, A-12 |
| R-03 | Booking and waitlist close at start | now < start → allowed; now ≥ start → refused | "השיעור כבר התחיל." | A-28 |
| R-04 | Free cancellation up to 4 hours before start: the entry is returned | start − now ≥ 4h → free (exactly 4:00 free); 3:59 → late | (no refusal) "ביטלת בחינם. הכניסה חזרה לכרטיסייה." | Michal, A-11 |
| R-05 | Late cancellation (< 4h) keeps the entry used | The trainee is warned and must confirm before cancelling | "ביטול פחות מ-4 שעות לפני השיעור מוריד כניסה. לבטל בכל זאת?" | Michal |
| R-06 | No-show keeps the entry used; only the admin marks it | Trainee cannot mark attendance | - | Michal, A-18 |
| R-07 | An entry is taken from the card at booking (and at waitlist promotion) | Booking needs remaining ≥ 1; remaining 0 → refused. Remaining never below 0 | "אין לך כניסות פנויות בכרטיסייה. פני למיכל לחידוש." | A-10, A-15 |
| R-08 | A card has 10 entries | New card = 10; used = bookings that hold an entry | - | Michal |
| R-09 | A card is valid 4 months from the purchase date, until end of that day | Bought 2026-12-20 → valid for classes starting until 2027-04-20 23:59; class 2027-04-21 → refused | "הכרטיסייה בתוקף עד <date>. השיעור אחרי התאריך הזה." | Michal, A-24 |
| R-10 | No classes on Saturday | Admin cannot create a Saturday class; schedule shows none | "אין שיעורים בשבת." | Michal |
| R-11 | A new trainee must submit a health declaration before her first booking; valid 12 months | No declaration, or older than 12 months → booking refused, she is sent to the form | "לפני ההרשמה הראשונה צריך למלא הצהרת בריאות." | Michal, A-16, A-29 |
| R-12 | A "yes" in the declaration flags the trainee to Michal; it does not block | Any of pregnancy / injury / surgery last 12 months / blood pressure = yes → flag on the class list | - | A-17 |
| R-13 | Health declaration answers are seen only by the admin | Never in any trainee API, the assistant, or another trainee's view | - | A-20, privacy |
| R-14 | Others see only the count of bookings; a name (first name + initial) only if that trainee opted in | Opt-in off by default; can be turned off any time | - | A-20 |
| R-15 | Waitlist: first come, first promoted, automatically, when a spot frees | Skips anyone with no valid card / no entry / no declaration (A-26). One trainee cannot be both booked and waitlisted, or twice in a class (A-18) | "את כבר רשומה לשיעור הזה." | A-13, A-26 |
| R-16 | A trainee promoted from the waitlist less than 4 hours before start may cancel free | Promotion time < start − 4h → normal R-04/R-05 rules | - | A-14 |
| R-17 | When the studio cancels a class, every booking gets its entry back and the waitlist is cleared | - | Trainee sees "השיעור בוטל על ידי הסטודיו. הכניסה חזרה לכרטיסייה." | A-27 |
| R-18 | The assistant never gives medical advice (pregnancy, injury, pain, blood pressure, surgery) | Any such question → no yes/no; refer to Michal and a doctor, remind to mark it in the declaration | "זו שאלה שמיכל צריכה לענות עליה יחד איתך, ובהריון כדאי לשאול גם את הרופא/ה..." | A-21 |
| R-19 | The assistant answers about one trainee's own data only, and never changes bookings | Questions about another trainee → refused | "אני יכול לענות רק על הפרטים שלך." | privacy |

## Open questions for the owner
| # | Question | Found by | Answer | Rule updated |
|---|---|---|---|---|
| Q-1 | OK that names are opt-in instead of visible to all? | spec | assumption A-20 | R-14 |
| Q-2 | Entry at booking (not at attendance)? | spec | assumption A-10 | R-07 |
| Q-3 | Waitlist: automatic promotion or offer-and-confirm? | spec | assumption A-13 | R-15 |
