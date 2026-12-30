# pxparty2-chk3: short check of the one extra repair of the party page

Status: finished

Ran as: the model and effort the brief names (effort high). The model's name is not written here, because the repository names no tool. No helpers were started.

Reviewed: 8e26fb788 against 757c25bb0 and main (d9959bbac). **May it land: yes.** Blockers 0, majors 0 from this repair, minors 2. The report is `.review/pxparty2-r3.md`.

## What changed

Only two files: `.review/pxparty2-r3.md` and this one. No code.

## For the landing

- The branch does not join main today without a conflict: one test in `apps/web/test/ask-signed-in.test.tsx`, which main repaired in another way. Keep main's form of that one test, and keep `until` and its two other uses from the branch. Tried: 176 of 176, types and lint green.
- One new row for `docs/OPEN-ITEMS.md` is ready in the report.

## Tests run

At 8e26fb788, each once. No workflow was run.

- Whole web app: `Test Files  234 passed (234)` / `Tests  3218 passed (3218)`
- Party files and sign-in file: `Test Files  7 passed (7)` / `Tests  176 passed (176)`
- The table: `Tests  6 passed (6)`; `States crossed: 36864. The server can give: 9872.`
- `types exit 0`, `lint exit 0`, `First screens: 67 measured, 0 over 300.0 KB`, `size exit 0`
- Joined with main today, the conflict settled: `Test Files  7 passed (7)` / `Tests  176 passed (176)`, `types exit 0`
- Things taken out one at a time: each turned its test red. The list is in the report.
- Database tests: none, the repair does not touch the server.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes.

## Known limits

- No real browser, and not the real API or database.
- The whole web app was not run on the joined tree, only the files named above.

## Left

- Land the branch, with the conflict settled as above.
- Finding 2 of round 2 (older, main too) must be fixed before parties are switched on. Its row is in the branch.
