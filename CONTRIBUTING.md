# Contributing

Every rule has the command that shows it was kept.

## Branches and PRs
| Rule | Check |
|---|---|
| Never push to `main`; every change is a PR | branch protection: `gh api repos/ozt5002-stack/neshima-studio/branches/main/protection --jq .required_pull_request_reviews.url` is not empty |
| Branch name `<type>/<short-name>` (feat, fix, chore, test, docs) | `git branch -r` |
| One ticket = one PR, and the PR closes its issue | `gh pr view <n> --json closingIssuesReferences` not empty |
| A branch starts from up-to-date `main` after the previous PR merged | `git rev-list --count HEAD..origin/main` is 0 at merge |

## Merge gates (all green, checked by command)
| Gate | Check |
|---|---|
| everything committed | `git status --porcelain` is empty |
| pushed | `git status -sb` shows no "ahead" |
| up to date with main | `git rev-list --count HEAD..origin/main` = 0 |
| CI green on last commit | `gh pr checks <n>` all pass |
| independent review after the last push | review comment time > last commit time: `gh pr view <n> --json commits,comments` |
| no conflicts | `gh pr view <n> --json mergeable` = MERGEABLE |
| code PRs: Oz approved the merge | his words quoted in a PR comment |

## Definition of Done
A ticket is done when:
- every "done when" passes, checked by someone other than the builder (reviewer agent / QA / Oz);
- a test (or eval, for assistant behaviour) would fail if it broke again;
- `npm test` passes in CI;
- no business rule in `qa/business-rules.md` was bent;
- the diff is small enough to read;
- refusals and errors show a clear Hebrew sentence;
- the PR says how it was proved;
- it is merged, and the issue is closed by the merge (`Closes #n`), not by an agent.

## Who may do what
Agents may write code on a branch and open PRs. Agents may NOT merge code PRs without Oz's words, close issues by hand, or change `qa/business-rules.md` (check: `git log --format=%an%x09%s -- qa/business-rules.md` shows only doc PRs).

## Secrets
| Rule | Check |
|---|---|
| `.env` and `*.db` never committed | `git ls-files | grep -E '(^|/)\.env$|\.db$'` prints nothing |
| No API key in the repo | CI step `npm run scan-secrets` (looks for the `sk-ant-` key pattern followed by 20+ key characters, which this file does not contain) |

## Tests and evals
- `npm test` - deterministic tests (`node --test`). Every business rule has both sides of its limit tested.
- `npm run eval` - assistant evals (needs `ANTHROPIC_API_KEY`); cases in `evals/cases.json`, `must_pass` cases fail the run.
