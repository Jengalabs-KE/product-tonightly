# Hand-over: p2stfx rev1 (review round 1)

Status: finished
Model: opus, effort: high
Branch: claude/p2stfx-rev1-a1-1y4rmb
Reviewed: `git diff 2de7710a..origin/oracle/p2stfx` (head 8378b2cd). The local `oracle/p2stfx` ref in this checkout was stale (at 2de7710a); I reviewed `origin/oracle/p2stfx`, which is the same commit as this branch's base.

Report: `.review/p2stfx-r1.md`
Findings: 8 (blockers 0, majors 1, minors 5, lows 2)
Tests: pass (the three brief tests). Not run: `test-staging.sh --build` (real image build, not in this round's list).
Verdict: fix needed

## What the fix round must do

1. Major (`deploy.sh:151-167`): take `:previous` from the image the api and web containers really run, not from the `:current` tag, and skip the tag when the new build is the same image. Today a failed backup or migration followed by a re-run, or a same-commit re-deploy (the runbook's way to switch `STAGING_SEED_SIGNIN`), loses the last good rollback target. Add two stand-in tests for those cases.
2. Minors: a plain message when `compose up --wait` fails (deploy and rollback); check the compose version supports `--wait-timeout` before any build; check for a backup before moving tags in `rollback --restore-db`; fix the step 5 list in `STAGING.md`; fix the "set but ignored" log sentence in `STAGING.md`.
3. Lows: say the per-IP count is shared behind the front door; add an F1 test for a restore failure with no `pg_restore: error:` line.

## Round earned

Yes. The builder's hand-over has a definition of done mapped to tests, the test results with key lines, and known limits.

## Still open outside this review

- The real `bash infra/staging/test-staging.sh --build` on the server. The builder's image proof was a scratch copy of main at 599bc093 (FROM line and proxy CA changed). Main is 15 commits further on (09eab08); I found no new by-path workspace import, but that is reasoning, not a build.
- The seeded sign-in has not been run against staging.

## What I changed because of the founder

Nothing: the founder did not write in this session.

## Founder said

(nothing)
