# Retrospective notes

Things that went differently from the pipeline, recorded honestly.

| Date | What | Why | What we'd change |
|---|---|---|---|
| 2026-12-20 | Doc stages took ~1h35 instead of 75 min | Every doc PR needed two review rounds (real findings each time) | Write rule edges into the spec before the first review |
| 2026-12-20 | Some tickets bundle related parts (T-01, T-05, T-08, T-09) | 4-hour exam; each PR cycle costs ~8-10 min | In a real project split them |
| 2026-12-20 | No GitHub Projects board | Needs `gh auth refresh -s project` run by Oz | Do it in setup next time |
| 2026-12-20 | Ran past the 4-hour box | Two review rounds on every PR, real findings each time | Oz chose to finish; next time cut the admin screen polish before cutting review |
| 2026-12-20 | Next-ticket code drafted in the scratchpad while the previous PR was in review, committed only after the merge | Use review wait time | Fine, but the drafts still went through their own review - keep that |
| 2026-12-20 | Reviews kept finding PR bodies that claimed more than the tests proved (#26, #27) | Wrote the body from intent, not from the test list | Write the PR body from `grep "^test(" ` output |
| 2026-12-20 | Real-model eval found two things unit tests could not: a missed phrasing ("ילדתי") and a leaked reasoning note; later the model refusing the trainee's own name | Filter and prompt only meet reality in the eval | Run the eval before opening the PR, not after |
| 2026-12-20 | The security audit found the docs' own guessing math wrong (~720/day vs 2,160) and a notice promising deletion the code never did | Docs written before code, not re-checked | Re-read the threat model numbers in the audit stage (done) |
