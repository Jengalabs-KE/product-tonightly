# pt5-chk1: check of PT5 fix round 1

Status: finished

Ran as: opus, effort high, as the brief asked. No helpers or sub-sessions.

## Result

**One more small fix is needed.** 0 blockers, 1 major, 0 minors, 3 lows. The report is `.review/pt5-c1.md`.

- The major is closed on every web screen and on every phone screen but one. The phone's event page has a "Takes" tab that shows people's first names and that they went, and a picture can still be added there.
- Smallest fix: take `event` out of `FEEDBACK_PICTURE_SCREENS` in `packages/contracts/src/feedback.ts`, then update three tests and row 44 of `docs/legal/19-tester-privacy-check.md`.
- The three minors and three lows from round 1 are done. The fix broke nothing.

## What changed

Only `.review/pt5-c1.md` and this file. No code. The local merges were not pushed.

## Tests run

On `claude/pt5-fix1-privacy-zy7ksm` (`ee31c10b6`) merged with `main` at `6db548251`:

- Contracts: `Tests 355 passed (355)`
- API, three parts: `Tests 614 passed, 1 expected fail (615)`; `Tests 10 failed, 604 passed, 9 expected fail (623)`; `Tests 1 failed, 671 passed (672)`
- API modules (seven): 377 passed
- API, WhatsApp: `Tests 2 failed, 80 passed (82)`
- Database, 70 files: 5,662 checks, 5,660 ok, 2 not ok
- Admin: unit `Tests 131 passed (131)`, database `Tests 156 passed (156)`
- Web: `Tests 2 failed, 2480 passed (2482)`
- Phone: `Tests 1 failed, 2102 passed, 2 skipped (2105)`
- Type checks and lint, five packages: no errors
- Web first-screen check: `63 measured, 0 over 300.0 KB; biggest /me at 300.0 KB`

Then on the newer `main` at `40d5c1d1a`:

- WhatsApp `Tests 82 passed (82)`; contracts `Tests 357 passed (357)`; feedback and the API tests near it `Tests 277 passed (277)`; type checks, no errors

No failure comes from pt5. The report explains each one.

## Done when

1. Major closed on every screen, web and phone: **no**. The phone's event page is left.
2. Minors done: **yes**, all three.
3. The fix broke nothing: **yes**.
4. Database step is `20261224020300`: **yes**, and no other branch uses the number.
5. Tests of each changed package, WhatsApp, type checks and the first-screen check: **run**.
6. Report in `.review/pt5-c1.md` with the counts and "Tests:" at the top: **yes**.

## Known limits

- Not checked: a real phone, or a signed-in visit in a browser.
- The full runs were not repeated on the newer `main`. Its one new commit shares no file with pt5.
- This branch's name was given by the brief. CLAUDE.md rule 8 asks for names without a vendor, so rename it when it lands.

## What is left

- pt5: the one-line fix above, then a short check of it.
- `main`, not pt5:
  - Deleting a plan with a guest's pitch can fail, depending on the database. It needs its own fix.
  - 10 tests in `plans-late-close.test.ts` fail in the evening run, and the phone's "Ask (answer)" picture test fails.
- Nilay and the advocate: the tester notice words. The Kiswahili needs a fluent reader.

## Founder said

Nothing.
