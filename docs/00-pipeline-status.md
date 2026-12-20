# Pipeline status - Neshima Studio (booking + assistant)

Profile: **exam** (AIDO mock exam, 4 hours, no live owner - owner answers in `docs/assumptions.md`)
Started: 2026-12-20   Repo: https://github.com/ozt5002-stack/neshima-studio   Live URL: not deployed (local only, see stage 9)
File-name mapping: none; the exam names no files.

Read this first when resuming. Update it every time a gate passes, with the evidence.

| # | Stage | Status | Output | Gate evidence (command, PR, link) | Date |
|---|---|---|---|---|---|
| 0 | Setup | done with 2 known gaps (no Projects board; CI check added in T-01) | repo, protection, issues #1-#4 | see "Stage 0 evidence" below | 2026-12-20 |
| 1 | Business diagnosis | done | docs/01-diagnosis.md | PR #5, review comment fixed | |
| 2 | Value & proposal | done | docs/02-proposal.md | Stop 0: Oz approved "כן, זה בסדר" (recommended option, 7,500 ₪ + 590 ₪/mo); PR #5 reviewed | |
| 3 | Spec | done | docs/03-spec.md, qa/business-rules.md | Stop 1: chosen approach = B (Oz: "ב - אתר + עוזר"); PR #6 reviewed twice, merged | 2026-12-20 |
| 4 | Architecture | done | docs/04-architecture.md | PR #7 reviewed twice, merged | |
| 5 | Plan & tickets | done | docs/05-plan.md, CONTRIBUTING.md, issues #8-#17 | PR #18 reviewed twice, merged | 2026-12-20 |
| 6 | Build | done | PRs #19-#28, #30 | tickets done: 10 / 10 + security fix (#29); every PR: independent review + re-review, CI green, merged on Oz's standing approval "מזג כשכל השערים ירוקים" | 2026-12-20 |
| 7 | Security & privacy | done | docs/security-audit.md, docs/database-definition.md | independent read-only audit agent; 0 critical/high; medium fixed in PR #28/#30 and re-reviewed; gaps listed | 2026-12-20 |
| 8 | QA | done with gaps | qa/report.md, qa/eval-logs/ | both sides of R-01..R-21 tested (91 tests); evals 25/25; browser check; UX U-03/U-06 and real phone = GAP | 2026-12-20 |
| 9 | Deploy | local only (by the brief) | docs/runbook.md | not deployed - reasons and go-live list in the runbook | 2026-12-20 |
| 10 | Handover | done | docs/10-handover.md (Hebrew) | weekly status format, response times, retainer scope, monthly value report, Michal's acceptance checks | 2026-12-20 |
| - | Final audit | done | docs/final-audit.md | Stop 2: Oz approved "כן, זה מה שסיכמנו" after the result and the gap list | 2026-12-20 |

## Stage 0 evidence
- Right folder: `git rev-parse --show-toplevel` → `Desktop/neshima-studio`.
- Auto-commit hook: `*neshima-studio*` added to the Stop hook's `case` exclusion in `~/.claude/settings.json` (Oz approved).
- Repo: public (Oz chose), `gh repo set-default --view` → `ozt5002-stack/neshima-studio`.
- Protection: `gh api repos/ozt5002-stack/neshima-studio/branches/main/protection` → PR required, enforce_admins true, force push false. Required CI check is added once the CI workflow exists (ticket T-01).
- Issues: #1 diagnosis+proposal, #2 spec, #3 architecture, #4 plan.
- Board: GitHub Projects board **not created** - needs `gh auth refresh -s project`, which Oz must run in a terminal; in a 4-hour exam this was cut. Substitute: issue labels (`ready`, `doing`, `review`) and the ticket table in `docs/05-plan.md`.
- Budget (estimate; $0.015/case is the pipeline's rule of thumb, 3.7 ₪/$ assumed): evals ≈ 20 cases × 2 runs × $0.015 ≈ $0.60 per run, ~3 runs ≈ $2 (≈ 7 ₪). Running cost in the proposal.
- Tools: `security-privacy`, `qa-debug` installed. gstack `/review` and `/qa` listed; independent review is done by a separate reviewer agent, browser check by the built-in browser.

## Open decisions and questions for Oz
- Anthropic API key: Oz put it in `.env` himself (checked by length and prefix only). Evals ran 4 times.
- Stop 2: approved by Oz.

## Exam time plan (4 hours, exam profile)
| Block | Planned | Actual |
|---|---|---|
| 0-2 Setup, diagnosis, proposal | 30 min | ~35 min |
| 3-5 Spec, architecture, plan | 45 min | ~60 min (two review rounds each) |
| 6 Build | 1 h 45 | longer than planned (each PR: review + fix + re-review) |
| 7-8 Security + QA | 35 min | longer than planned |
| 9-10 + final audit | 25 min | |

Git timestamps (UTC): first commit 19:32, last code merge (PR #30) 20:50. Time before the first commit (reading the brief, setup questions, the key) is not in git. The work ran past the 4-hour box; Oz chose to continue to the end rather than stop after T-07.

## Notes for the next session
- The 72-hour exam time box in rules.md was scaled to 4 hours, same proportions, cut scope not quality.
