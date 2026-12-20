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
| 5 | Plan & tickets | in review | docs/05-plan.md, CONTRIBUTING.md, issues #8-#17 | | |
| 6 | Build | todo | PRs #.. | tickets done: 0 / 10 | |
| 7 | Security & privacy | todo | docs/security-audit.md | | |
| 8 | QA | todo | qa/report.md | | |
| 9 | Deploy | todo (local only) | docs/runbook.md | | |
| 10 | Handover | todo | docs/10-handover.md | | |
| - | Final audit | todo | docs/final-audit.md | Stop 2: | |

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
- Anthropic API key: asked, not answered yet. The assistant must run without a key (graceful message); evals need the key.

## Exam time plan (4 hours, exam profile)
| Block | Planned | Actual |
|---|---|---|
| 0-2 Setup, diagnosis, proposal | 30 min | ~35 min |
| 3-5 Spec, architecture, plan | 45 min | ~60 min (two review rounds each) |
| 6 Build | 1 h 45 | |
| 7-8 Security + QA | 35 min | |
| 9-10 + final audit | 25 min | |

## Notes for the next session
- The 72-hour exam time box in rules.md was scaled to 4 hours, same proportions, cut scope not quality.
