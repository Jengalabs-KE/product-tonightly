# stack-1224b-test

Status: finished

Model: sonnet. Effort: medium.

## What changed

Two files only: this hand-over and `.review/stack-1224b.md`. No code, workflow file or setting changed.

Commit tested: `d081db35e7`. Verdict: **green**. The one failing test (`visible-name`) fails the same way on
`91a1692cc6` and on plain `main`.

## Tests run

The count lines are in `.review/stack-1224b.md`. In short: API `155 passed` files, `2164 passed | 10 expected fail`;
web `2580 passed`; phone `2165 passed | 2 skipped`; admin database `242 passed`; pgTAP `5798`, `PASS`; repo checks
`1 failed | 393 passed`; first screens `0 over 300.0 KB`; late-close `34 passed` at 11:00, 18:00 and 23:30 Nairobi.

The API's whole own suite and several neighbouring suites were run. That is wider than the changed files, because
the diff touches shared API files and the brief names database, web, phone and service tests. The whole repo's
suite was not run.

## Done when, line by line

| Line of the brief | Done |
| --- | --- |
| Fetch the stack and check out `d081db35e7` exactly | yes |
| Changed and added test files and their neighbours, in parallel parts, each with its own database | yes; the pgTAP run used the stack's own database |
| Database tests, including admin `test:db` | yes |
| Type checks of touched packages and those that depend on them | yes |
| Web and phone tests | yes |
| Tests of each service the diff touches | yes: notify, WhatsApp, Nairobi listings |
| `infra/staging/test-staging.sh` | yes, static checks (no `--build`) |
| Web first-screen check | yes |
| `plans-late-close` in the day and between 16:00 and midnight | yes: 11:00, 18:00, 23:30 |
| Check every failure on `91a1692cc6` and on plain `main` | yes |
| Write `.review/stack-1224b.md` | yes |
| If red, name the one commit | not needed: green |

## Changes to the test machine only (not in git)

- The clock of this throwaway machine was moved for the late-close runs and then put back.
- pnpm's downloaded copy was missing its program file. It was linked into place.
- The local database network was made by hand, as `scripts/db-start.sh` could not.

## Known limits

- Postgres 17 from the local stack, not the server's database.
- The merge with `main` was not tested. It conflicts in `docs/OPEN-ITEMS.md`.

## What is left

Land the stack and settle the `docs/OPEN-ITEMS.md` conflict. The old `visible-name` failure still needs its own task.

The repo's rule asks for branch names without an AI vendor's name. The branch this session was given has one. It was
used because the brief says to push only there. Bring over the two files, not the branch name.

## Founder said

Nothing typed in this session beyond the brief.
