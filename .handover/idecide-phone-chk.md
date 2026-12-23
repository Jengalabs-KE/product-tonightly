# idecide-phone-chk: hand-over

Status: finished

Task: one check of `idecide-phone-redaction-hw1s13` (`f8d886409`), finding 6 in `.review/idecide-suggest-c2.md`. 23 Dec 2026.
Ran as: the model the brief set, effort high.

## Result

0 blockers, 0 majors, 3 minors. Tests: pass. Report: `.review/idecide-phone-r1.md`. Database step: `20261224000300`.

## What changed

Only the report and this file. No code. The merge with `origin/main` (`90af6932a`) was local and was not pushed.

## Tests run

- Type checks, admin and api: clean. Lint, admin whole and the changed api file: clean.
- Admin, unit: `Test Files  16 passed (16)`, `Tests  129 passed (129)`.
- Admin, database: `Test Files  8 passed (8)`, `Tests  156 passed (156)`.
- API, whole package in 3 parts: `Tests  569 passed | 1 expected fail (570)`, `Tests  555 passed | 9 expected fail (564)`, `Tests  665 passed (665)`.
- Database, all 70 files: 5662 ok, none failed.
- Own checks, not kept: `Tests  1 passed (1)`, twice.

## Done when

The brief has no "done when" list. Its lines:

| Line | Result |
| --- | --- |
| Only its own commits checked, on a local merge with main | Done |
| Blanked when a report is closed for that reason | Yes |
| Staff can remove it from a closed report | Yes in the database and the console; not on a server until the API serves the action |
| No other copy keeps it | Yes. Minor 1: the reason check misses some numbers |
| Only staff can do it | Yes: moderator and founder |
| Tests of each changed package, database tests, type checks | Done, all pass |
| Database step number | `20261224000300` |
| Report only | Done |

## Known limits

- The Moderation page was not walked in a browser. Its list query was run on a real data API.
- Web, contracts and phone app tests were not run. The branch does not change them.

## Left

- **For the orchestrator, at landing:** the source-quality branch (`product-tonightly-review-fixes-4yfwxr`, step `20261224010000`) replaces the same function and undoes this change. Whichever lands second must hold both sets of lines. Then run `idecide_phone_redaction_test.sql`.
- Land the guest suggestions work first.
- The API must serve `report.decide` and `report.removeWords` before `I_DECIDE_WORDS` is switched on.
- The three minors.
