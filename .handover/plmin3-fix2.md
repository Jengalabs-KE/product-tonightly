Status: finished
Model and effort I ran as: sonnet, medium
What I did: Put the Now label back to the city day (windows.ts equals main's) and replaced fix1's test with one case pinning the spec. Built the workspace packages, then ran web typecheck, web lint and tests typecheck: all pass.
Files changed: apps/web/src/consumer/lib/windows.ts, apps/web/src/consumer/test/windows.test.ts, .handover/plmin3-fix2.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter "@tonightly/web^..." run build`: pass (last lines: "packages/ui-web build: Done", "packages/fixtures build: Done").
- `pnpm --filter @tonightly/web typecheck`: pass, ran `tsc --noEmit`, no errors printed.
- `pnpm --filter @tonightly/web lint`: pass, ran `eslint .`, no errors printed.
- `pnpm --filter @tonightly/tests typecheck`: pass, ran `tsc --noEmit`, no errors printed.
- `apps/web: npx vitest run src/consumer/test/windows.test.ts`: pass, Tests 18 passed (18).
- `tests: npx vitest run unit/plmin3-fix1.test.ts`: pass, Tests 2 passed (2).
- No database tests apply to this diff; not run.
Self-check against the brief:
- Now label at 02:00 Sunday names Sat 5 Dec: new case `windowLabel("now", at(6, 2))` gives "Now, Sat 5 Dec, 02:00 to 04:00" and passes. `git diff origin/main -- apps/web/src/consumer/lib/windows.ts` is empty.
- Web typecheck, web lint, tests typecheck pass: see above.
- fix1 checks for the invite card title and the get-the-app heading pass: `unit/plmin3-fix1.test.ts` 2 of 2.
- Findings 8, 9, 11 recorded below; this file is pushed.
Record corrected (review findings 2, 3, 4):
- Original finding 9 is "not a defect": see spec `docs/product/20-explore-and-things-to-do.md:143` and `packages/ranking/test/explore.test.ts:243`.
- Original finding 8 is "already fixed, with its test": `apps/web/src/consumer/test/tilly-shortcut.test.ts:72-80`.
- Original finding 11's next step is a line in `docs/OPEN-ITEMS.md`. That file is off this part's list, so I left it; someone with access must add the line.
- Finding 5 (merge commit subject) is the orchestrator's; I did nothing.
Known limits: I did not check whether typecheck and lint also pass on origin/main, because they pass on this branch.
What is left or risky: A line in `docs/OPEN-ITEMS.md` for original finding 11 (see above). If Nilay wants Now to name the calendar day, that is his decision and would change the Explore reply in `packages/ranking/src/explore.ts:520` too.

## Founder said
nothing
