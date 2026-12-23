# pxlooks-rev hand-over

Status: finished

Kind: review, round 1 of PXLOOKS (dates, scores and looks). Model: as named in the brief. Effort: high.

## Result

0 blockers, 1 major, 4 minors. Tests: pass. The report is `.review/pxlooks-r1.md`. One more fix round is needed, for the major.

- **Major:** the new offline words on the web ("Your vote didn't save") show only when a plan has not loaded, so no vote can have been cast there. They are untrue every time. Suggested words: "We can't reach the internet. Try again." The build followed its brief's wording, so please confirm the new words.
- **Decide before landing:** the pf20m branch removes the match percentage; this one corrects it. They conflict in four files. The choice is Nilay's.

## What changed

Only two files on this branch: the report and this hand-over. No product code. The local merge was not pushed.

## Tests run

On `fd8467cae` merged locally with `origin/main` at `108d11856`:

- apps/web, all: `Test Files  138 passed (138)` `Tests  2189 passed (2189)` (second full run; see Known limits)
- packages/ui-web, all: `Test Files  19 passed (19)` `Tests  1357 passed (1357)`
- apps/mobile, Today and Explore hub: `Test Files  5 passed (5)` `Tests  94 passed (94)`
- Date tests with the computer set to Los Angeles, then Tokyo (same counts): contracts `Tests  346 passed (346)`, web `Tests  402 passed (402)`, mobile `Tests  457 passed | 2 skipped (459)`
- Type checks clean in ui-web, web and mobile. Lint clean on the changed files.
- `First screens: 62 measured, 0 over 300.0 KB; biggest /me at 297.5 KB.`

## Done when

- Read the pxlooks hand-over and the task it names: hand-over read. The walk itself is not in the repository (see Known limits).
- Review the branch merged locally with main, merge not pushed: done. It was not built on pf20.
- Dates and times right in Nairobi time on web and phone: right on the web in the built app. On the phone, checked by tests only. One older gap: phone event cards on Today do not show the day (finding 5).
- Diff tests, type checks and the web first-screen check: done, all pass.
- Report in `.review/pxlooks-r1.md` with counts and "Tests: pass/fail" at the top: done.

## Known limits

- The whole-app walk is not in the repository, so findings 7 to 10 were not checked against their own words. The branch changes no date code, although its name says date formatting.
- One web test (`ask-signed-in`, "renews an old sign-in first") failed once in the first full run, then passed in the second full run and three times alone. This branch does not touch that code.
- The phone app was not run on a device or simulator.
- `STATUS.md` was not edited: this task is report only.

## What is left

- Fix finding 1, and findings 3 and 4 in the same round.
- Nilay's choice on the match percentage.
- Check with whoever holds the walk whether it lists a date fault that this branch missed.
