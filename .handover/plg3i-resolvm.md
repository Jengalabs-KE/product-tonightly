Status: finished
Model and effort I ran as: sonnet, medium
What I did: Resolved the one marker in the imports of guests/routes.ts by keeping both lines (happened helpers and slot helpers).
Read the whole file for unmarked meeting points: a happened plan still refuses votes, slot answers, joins, claims, answers and renames (`over()`); "We're here" keeps `nightHasOpened` and `markHappened`; slots keep `hasSlots`, `answerSlots` and `clearSlotAnswers`.
Files changed: apps/api/src/modules/guests/routes.ts, .handover/plg3i-resolvm.md
Wiring files touched: none
Tests run and result:
- `git grep -nE "^(<<<<<<< |=======$|>>>>>>> |\|\|\|\|\|\|\| )"`: pass (prints nothing)
- `pnpm install --frozen-lockfile`: packages installed; pnpm then stopped with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts not approved). No lockfile change.
- `pnpm turbo run typecheck lint --filter=@tonightly/api`: turbo itself failed here ("Exec format error" spawning @tonightly/geo build), so I ran the same steps by hand: `pnpm --filter @tonightly/geo run build`, `pnpm --filter @tonightly/huddle-engine run build`, `pnpm --filter @tonightly/api run typecheck` (pass, no errors), `pnpm --filter @tonightly/api run lint` (pass, no errors).
- vitest files (guest-routes, guest-rules, window, plans-guests, plans-happened, plans-slots): not run: no database (Docker installed, but no daemon: /var/run/docker.sock missing).
Self-check against the brief:
- Marker grep prints nothing: ran it.
- Both helper sets imported and used: typecheck passes (unused or missing imports would fail it or lint).
- Lint passes: ran it.
- "We're here" kept: code read (hereGuestPlan unchanged); plans-happened and guest-routes tests not run: no database.
- Time-slot behaviour kept: code read (buildCard, slotsOf, answerGuestSlots, answerGuestPlan); plans-slots and plans-guests tests not run: no database.
Known limits: Database tests not run. The `turbo` command fails on this machine; the same checks pass run by hand.
What is left or risky: The targeted check should run the six vitest files where Docker works. Nothing else found broken by the merge.

## Founder said
nothing
