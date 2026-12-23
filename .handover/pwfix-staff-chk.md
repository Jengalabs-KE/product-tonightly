# pwfix-staff-chk hand-over

Status: finished

Task: first review of `origin/claude/api-console-actions-n97k8w` (`dac814c17`), merged locally with `origin/main` at `dfcf13d558949c4a5bbc53c42624fea6856f4dc2`. The merge was not pushed. 23 Dec 2026.
Ran as: opus, effort high, as the brief asks.
Report: `.review/pwfix-staff-r1.md`.

## Result

Blockers 0, majors 0, minors 4. No security fault found, nothing held back. The change can land on this round.

One API test is red, and it is red the same way on main without this change: `test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". It is about group plans.

## Founder said

Nothing typed in this session.

## What changed

Only two files on this branch: the report and this hand-over. No code.

## Tests run

- API, main suite in three parts: `Tests  703 passed | 1 expected fail (704)`, `Tests  1 failed | 649 passed | 9 expected fail (659)`, `Tests  692 passed (692)`.
- API modules with their own settings: advisory 39, ask 124, consents 31, editorial 6, freshness 20, seen 20, takes 143, whatsapp 82, whatsapp offline 29. All passed.
- Console: unit `Tests  159 passed (159)`, database `Tests  242 passed (242)`, claims `Tests  42 passed (42)`, collections `Tests  95 passed (95)`.
- Database SQL tests: 72 files, 5,718 checks, 0 failed.
- My own refusal checks, not in the branch: `Tests  156 passed (156)`.
- Type checks and builds of API and console: clean. Lint of the console and the changed API folders: clean.

## Done when

| Line | Result |
| --- | --- |
| Every console action works on the API | Yes, 53 of 53 known; the 41 new ones and "Run now" each run on a real database |
| Wrong role, non-staff and suspended staff refused for each | Yes, 53 of 53 |
| Each keeps its audit record | Yes. "Run now" has none, as before (minor 1) |
| No other route became looser | Yes |
| Tests of each changed package, all API module tests, database tests, type checks | Run. One red, also red on main |
| The sha of main | `dfcf13d558949c4a5bbc53c42624fea6856f4dc2` |
| Report only, counts and tests at the top | Done |

## Known limits

- No browser walk with the API on.
- The main API suite ran in three parts on three copies of the database, not in one run.
- I did not look for the cause of the red test on main.

## Left

- Orchestrator: land the branch, with the API and the console going live together.
- Someone: the red plan test on main.
- Later: the four minors.
