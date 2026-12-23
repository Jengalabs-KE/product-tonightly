# PXRULES-CHK hand-over

Status: finished

Ran as: the model the brief names, effort high as briefed. (No model name here: the brief and CLAUDE.md rule 8 forbid naming a vendor or tool.)
Branch: `claude/pxrules-chk-review-6cehvn`, the one this session was given. Its name does not follow CLAUDE.md, so rename it when landing.

## Founder said

Nothing typed in this session.

## Result

0 blockers, 1 major, 5 minors. **Not ready to land yet: one small fix first.** The full report is `.review/pxrules-chk.md`.

The major: when guests make a group too big for a place, the winner rule leaves the place out, but the list gives no warning and the page says nobody picked it. The size warning in `apps/api/src/modules/pitches/routes.ts:110` still counts members only. The fix is about two lines plus a test.

## What changed

Only two files, both new: `.review/pxrules-chk.md` and this one. No code, and `STATUS.md` was left alone. The merge was local and was not pushed.

## Tests run

On `bd30f3ca1` merged with `origin/main` at `1a34c5bd438a3c882160a0659b633ad677c3f336`:

- Huddle engine: `Test Files  20 passed (20)`, `Tests  272 passed (272)`
- API plans, three parts: `Tests  183 passed (183)`, `Tests  1 failed | 196 passed (197)`, `Tests  127 passed (127)`
- API guests: `Test Files  10 passed (10)`, `Tests  152 passed (152)`
- API scenarios and integration: `Test Files  17 passed (17)`, `Tests  170 passed | 9 expected fail (179)`
- The rest of the API suite, two parts: `Tests  465 passed (465)`, `Tests  598 passed (598)`
- API modules, each with its own settings: whatsapp `Tests  82 passed (82)`, whatsapp offline `Tests  29 passed (29)`, takes `Tests  143 passed (143)`, ask `Tests  118 passed (118)`, seen `Tests  20 passed (20)`, advisory `Tests  39 passed (39)`, consents `Tests  31 passed (31)`, editorial `Tests  6 passed (6)`, freshness `Tests  20 passed (20)`
- Type checks: API and huddle engine clean. Lint of the changed code files: clean.

The one failure is in `plans-late-close.test.ts`. It fails the same on `main`: `Tests  1 failed | 32 passed (33)` on both. It is the evening problem already in `docs/OPEN-ITEMS.md`.

## Done when, line by line

- Branch merged locally with `origin/main`, merge not pushed: **done**. One conflict, in `STATUS.md`.
- The shorter-trip tie-break runs through the server: **yes**.
- The winner rule's size check uses the plan's one head count: **yes**. The warning on the list of places does not (the major).
- No other rule changed: **yes**.
- Huddle engine, API plans, guest and scenario tests, all API module tests, type checks: **run**. All pass but the one old failure above.
- The sha of `main`: **said**, above and in the report.
- Report in `.review/pxrules-chk.md`, with the counts and the "Tests:" line at the top: **done**.

## Known limits

- The web and phone screens were not opened. What they show is read from their code and the server's answers.
- Older plans that are not group-loop plans were not checked.

## What is left

- Fix finding 1, then a second look at that fix.
- Nilay's choice on finding 6: the trip line in a group of 2.
- Findings 2 to 5 can be their own small jobs.
