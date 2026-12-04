Status: finished
Model and effort I ran as: sonnet, medium
What I did: Major 1: `keptCrew` (plans/repeat.ts) keeps the Crew only for a hand-added member or the owner, so a link joiner's repeat falls back to the old Plan's people through `canInvite`. Major 2: the next owner (crews/routes.ts) is picked with link joiners last. Low 6: the link GET uses a lock-free owner check (crews/link.ts). Tests added.
Files changed: apps/api/src/modules/plans/repeat.ts, apps/api/src/modules/crews/routes.ts, apps/api/src/modules/crews/link.ts, apps/api/test/contract/crews-link.test.ts, .handover/plg3cm-fix1.md
Wiring files touched: none
Tests run and result:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass (`Done in 6.8s`).
- `tsc -p tsconfig.build.json` for `@tonightly/huddle-engine` and `@tonightly/geo`: pass, no output.
- `pnpm --filter @tonightly/api typecheck`: pass (`$ tsc --noEmit`, no errors; covers the tests).
- `pnpm --filter @tonightly/api lint`: pass (`$ eslint .`, no problems).
- `crews-link.test.ts`, `crews.test.ts`, `plans-repeat.test.ts`, `plans-lifecycle.test.ts`: not run, needs the database (no Docker here). The new cases are type-checked only.
Self-check against the brief:
- Link joiner repeats a Crew Plan, gets a Plan without the Crew, draft hides the Crew: met in code. Test "a link joiner repeats a Crew Plan and gets a Plan without the Crew, not a 403" in crews-link.test.ts, not run.
- Full member and owner keep the Crew on repeat: met in code. New test "the owner and a hand-added member still keep the Crew on repeat", and the existing plans-repeat.test.ts cases (hand-added friends keep the Crew). Not run.
- Owner leaves: a hand-added member becomes owner even if a link joiner joined first; a link joiner takes over only when no hand-added member is left: met in code. Two new tests in crews-link.test.ts, not run. The existing test "when the owner leaves, the next owner controls the link" still holds as it is (the only member left is a link joiner), so I did not change it.
- Hand-over `Status: finished`, names tests run and not run, pushed: met.
Known limits: no database here, so no new or old database test ran. `joined_via` on `crew_members` only ever holds null or 'link' (migration 20261207150100), so the order key is safe. In the repeat test, who `canInvite` lets through for the link joiner relies on a follow I set up in the test; if the server run shows another rule, adjust that test only.
What is left or risky:
- Minor 3 not done on purpose: an owner cannot make a link joiner a full member (`addCrewMember` is `on conflict do nothing`, so `joined_via` stays 'link'). Fix needs `crews/routes.ts` (`on conflict (crew_id, user_id) do update set joined_via = null`) and a `canInvite` pass for someone already in the Crew. It changes `canInvite`, so it is its own part.
- Server run still owed (finding 5): `bash apps/api/scripts/test-db.sh`, then the four test files above, plus `supabase/tests/001_coverage_test.sql`, `crewlink_01_test.sql`, `crewlink_02_test.sql`.
- plg3c round 2 follow-ups, carried onto main and still open: (2) `addPlanMembers` refuses a link joiner of the Plan's own Crew; (3) an owner cannot undo a removal without a follow; (5) `plannedWith` lists people shared only by link (`crews/routes.ts` ~188-193); (7) the two Crew link tables keep `truncate`, `trigger`, `references` for `service_role`; (9) the Seen feed counts a Crew shared only by link (`seen/feed.ts` ~33-37). Suggest a small Crew link fix part, or plg3j.

## Founder said
nothing
