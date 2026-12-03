# Hand-over: pui04 review, round 1

Status: finished

Model: fable, effort: high.

Started 3 Dec 2026, 15:38 UTC. Finished 15:45 UTC.

## What I did

- Reviewed `oracle/pui04` (db9943b) against `main` (task start 761daea), to the build's definition of done.
- Wrote the report: `.review/pui04-r1.md`. Report only; I fixed nothing.
- Result: 10 findings, 0 blockers, 0 majors, 7 minors, 3 lows. Tests pass. Verdict: minors only.

## Files changed

- `.review/pui04-r1.md` (new)
- `.handover/pui04-rev1.md` (new)

## Tests run and result

- `timeout 900 pnpm --filter @tonightly/ui-web exec vitest run test/goodFor.test.tsx test/buzzV2.test.tsx`: pass.
  `Test Files  2 passed (2)`, `Tests  107 passed (107)`, `Duration  2.04s`.
- `timeout 900 pnpm --filter @tonightly/ui-native exec vitest run test/goodFor.test.tsx test/buzzV2.test.tsx`: pass.
  `Test Files  2 passed (2)`, `Tests  107 passed (107)`, `Duration  14.50s`.
- Install: `pnpm install --frozen-lockfile --config.strict-dep-builds=false` passed (the plain frozen install is the one the builder reports as failing in a cloud container; I used the form that passes). `pnpm ... exec` started as written.
- No existing snapshot changed: the build only adds four new snapshot files, and the working tree was clean after both runs.
- One throwaway probe test in the web kit (odd links, odd group sizes, changes while the sheet is open, contrast sums). It passed, I deleted it, and it is not committed.
- Not run, as the brief says: the full suite, lint, typecheck, the old buzz tests, CI, any `gh workflow` command.

## The findings in short

1. minor: the stepper has no 3:1 control edge (1.13:1 light, 1.19:1 dark); the tests check the glyph instead. Needs a decision.
2. minor: the on-photo pill is 2.9:1 on a white photo. It is the kit's glass tag, and the kit puts photo tags where there is no scrim. A kit task before a screen uses it.
3. minor: "Done" and part of the footer are below the fold in the hot and rising buzz sheets on a phone; no way to ask for the tall sheet.
4. minor: a `groupSize` outside 2 to 20 or not whole is changed for display only, so the chip can show a number the screen does not hold.
5. minor: a control character from U+0080 to U+009F gets past the link check and draws a link that cannot open. No link with a scheme other than `http` or `https` could be drawn in about 50 tries.
6. minor: the phone stepper's 44 by 44 tap area was measured in a desktop browser, not on a phone, and part of it lies outside its parent's box.
7. minor: tests are missing for the cases in 4 and 5 and for `value` changing while the sheet is open.
8. low: a tap on Groups while its sheet is open resets the count.
9. low: two links from one source have the same spoken name.
10. low: the merge commit on `oracle/pui04` names a branch that starts with the AI vendor's name (repo rule 8). This is the collect step, not the builder.

## Known limits of this review

- I judged the on-photo contrast as minor, not major. My reasons are in finding 2. If Nilay reads "text 4.5:1" as a rule this part must meet on any photo, it is a major and the fix is in the kit's glass tag, outside this part's files.
- I did not run the phone kit on a device or simulator, so finding 6 is a doubt, not a proven fault.
- I looked at two of the twelve screenshots (web, 390 wide, light).
- I did not rerun the old `src/buzz/` tests; I checked that no file under `src/buzz/` or either `gallery/` changed.

## Founder said

Nothing. Nilay typed nothing in this session.
