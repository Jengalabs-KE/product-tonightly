Status: finished
Model and effort I ran as: sonnet, medium
What I did: In `movedPlan`, the plan's places now move into the new city, so the engine has places that pass and K2 can lock. The "no hold, or a released one" test now checks for no `cutoff` prompt, because a lone organiser who has voted rightly gets an `everyone_voted` prompt. I did not merge, rebase or pull main.
Files changed: apps/api/test/contract/plans-booking-side.test.ts, .handover/plg3x-fix1d.md
Wiring files touched: none
Tests run and result:
- `pnpm install --frozen-lockfile`: it printed "Ignored build scripts: esbuild, sharp" and exited with an error line. Typecheck and lint still ran fine afterwards.
- build of `@tonightly/contracts`, `@tonightly/geo`, `@tonightly/huddle-engine`: pass
- `pnpm --filter @tonightly/api typecheck`: pass (last line `$ tsc --noEmit`, no errors)
- `pnpm --filter @tonightly/api lint`: pass (last line `$ eslint .`, no errors)
Database tests owed:
- on your own test database: `pnpm --filter @tonightly/api exec vitest run test/contract/plans-booking-side.test.ts test/contract/plans-lifecycle.test.ts test/contract/bookings-self.test.ts test/contract/plans.test.ts` (must all pass; the check had 76 of 78, the two failures being the K8 tests named in item 3)
Self-check against the brief:
- `movedPlan` moves the plan's places into the new city: yes, one `update public.places set city_id` line after the plan update (see the diff). The run is owed.
- The "no hold, or a released one" test still proves there is no `cutoff` prompt: yes, it reads each prompt's `prompt` field and expects none to be "cutoff". `loop.ts:288` confirms "cutoff" is the real prompt value. The run is owed.
- Typecheck and lint of the API are clean: yes, see above.
- Only the test file and the hand-over changed, with no merge commit: yes, I made no merge.
- The owed database tests are listed above, and nothing says they passed: yes.
Known limits: I did not run any database test, as the brief says. The two hunks fit the unmerged tree as written, so nothing was changed from fix1c's version.
What is left or risky: The branch still conflicts with main in `apps/api/src/modules/plans/loop.ts`, `routes.ts`, `packages/contracts/src/plans.ts` and `routes.ts`. That is not part of this fix.

## Founder said
nothing
