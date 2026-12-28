# pxvenue2-chk2: hand-over

Status: finished

Kind: review, round 2 of the venue pages on a shared computer. Report only.
Model and effort I ran as: the model the brief names, effort high. No helpers.

## What changed

- `.review/pxvenue2-r2.md`: the report. Verdict: may it land: **yes**. No blocker, no major, 3 minor and 4 low.
- This hand-over. No code was changed.

## Tests run

On `844c9ea6f`, which already holds today's `origin/main` (`38d5ae279`):

- The whole web run, once: `Test Files  228 passed (228)`, `Tests  2997 passed (2997)`.
- The first-screen check: `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.3 KB.`
- Type check and lint of all of `apps/web`: clean.
- My own cases, not kept in the repository: `Tests  10 failed | 15 passed (25)` on the repair, where the ten are the report's minors 1 to 6. The first 23 on the code before it: `Tests  16 failed | 7 passed (23)`.
- Each repair taken out in turn: every new test goes red. Three lines have no test in the repository (minor 7); my own cases show that they work.

## Done when

- The report is pushed: **yes**.
- No test runs any more: **yes**, checked.
- Findings 1 to 5, each with the case tried: **yes**. All closed for what is sent. The word to the person is half (minor 2).
- Each new test red without its repair: **yes**.
- The whole web run once, types and lint, with count lines: **yes**.

## Known limits

- Component cases only. No real browser, phone or real API.
- One test of the main app's sign-out failed once with other runs beside it, then passed ten times. Its cause was not looked for.

## What is left

- The rows at the end of the report go into `docs/OPEN-ITEMS.md` with the landing.
- Minors 1 and 2 are to be closed before the venue terms are made final.
