# Database definition - Neshima Studio

Engine: SQLite through Node's built-in `node:sqlite`, one file `data/studio.db` (folder set by `DATA_DIR`), WAL mode. Schema: `src/db.js`. The file is git-ignored and refused by `scripts/check-files.js`.

## Tables and fields (why each field exists, who sees it)

| Table | Field | Why it is needed | Who sees it |
|---|---|---|---|
| trainees | phone | login (code by SMS) and Michal's contact | the trainee (her own), Michal |
| | first_name, last_initial | Michal's lists; shown to other trainees **only** if show_name = 1 (R-14) | Michal; others only with opt-in |
| | show_name | opt-in to appear in the class list, default 0 | the trainee |
| health_declarations | pregnant, injury, surgery_last_year, blood_pressure (yes/no) | the brief's required declaration (R-11); yes/no only - the free-text "details" field was dropped as excess data | **Michal only**, through `GET /api/admin/trainees/:id/declaration` (R-13). Class list shows a neutral flag only (R-12) |
| | consent_at | proof the privacy notice was accepted | Michal |
| | submitted_at | 12-month validity (R-11) | the trainee sees "valid until" only |
| cards | purchased_on, entries_total | entries and 4-month validity (R-07, R-09). Used entries are **computed** from bookings, never stored | the trainee (her own), Michal |
| class_templates | weekday (0-5, Saturday impossible by CHECK), local_time, duration, title, instructor | the 14 weekly classes | everyone logged in |
| classes | starts_at (UTC instant), capacity 12, cancelled | concrete classes for the next 8 days | everyone logged in |
| bookings | class_id, trainee_id, card_id, status, promoted_at, cancelled_at | booking state; `id` order is the waitlist order (R-15). Partial unique index = one active row per trainee per class | the trainee (her own); counts to everyone; Michal all |
| login_codes | phone, code_hash (sha256), expiry, attempts | login codes - the code itself is never stored | nobody (server only) |
| sessions | token_hash, role, trainee_id, expires_at | sessions - the token itself is never stored | nobody (server only) |
| assistant_usage | hour, trainee_id, count | per-trainee hourly limit and daily cap | nobody (server only) |

## Not stored
Payment details (payment is outside the system, A-25), ID numbers, addresses, email, birth dates, free-text medical details, the conversation with the assistant (stateless).

## Retention (proposal for Michal, not automated in this build)
- Health declaration: while the trainee is active + 12 months (it expires after 12 months anyway), then deleted by hand (A-33). Deleting a trainee on request: **Oz** runs the procedure in `docs/runbook.md` on Michal's request - no delete button in this build (known gap, see security audit).
- Expired login codes and sessions: purged automatically at start and on each code request (PR #30). `assistant_usage` rows are not purged (counts only, no text).
- Backups: copy `data/studio.db` daily while the server is stopped or with `sqlite3 .backup` (runbook).
