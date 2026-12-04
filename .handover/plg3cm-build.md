# plg3cm-build hand-over

Status: finished

Model: sonnet, effort: high. Task plg3cm, part build, attempt 1. Branch `claude/plg3cm-build-a1-se2p9b`.

## What I did

The crew link from `oracle/plg3c` (tip `b7f709c`) is now on this branch, on top of today's `main` (`801de84`).

- I did not copy five of the files whole. Main and `oracle/plg3c` both changed them, so a straight checkout would have wiped main's work. I took the plg3c change (its diff from the shared base `12413b1`) and applied it with a three-way merge. Three conflicts, all fixed by keeping both sides:
  - `apps/api/src/modules/crews/routes.ts`: kept main's `scheduleWeeklyPrompt` import and plg3c's `link` import.
  - `apps/api/src/modules/plans/routes.ts`: kept main's new imports (`loop`, `fork`, `close`, `guests-admin`, `isLoop`) and plg3c's `crewPlanInvitees`.
  - `supabase/tests/001_coverage_test.sql`: main had added `linkout_daily`, `linkout_seen`; plg3c added `crew_invite_links`, `crew_removals`. All are in the list now.
- Renamed the two migrations: `20261207150000_crewlink_01_invite_link.sql` and `20261207150100_crewlink_02_join_source.sql`. Both numbers were free on main (newest there: `20261207121200_pladm2_01_claim_audit_read.sql`).
- Closed the major in `.review/plg3c-c1.md`: `createLoopPlan` (`apps/api/src/modules/plans/routes.ts`) now uses `crewPlanInvitees`, the same as `createPlan`. A person who joined by link gets 403 "Ask the Crew's owner to start a Plan for everyone, or pick people yourself." A full member or the owner makes the plan; link joiners in the Crew are invited; blocked or inactive members are left out and the plan is still made; picked people keep the full invite check.
- Added three tests on the group-loop path to `crews-link.test.ts` (whole crew with link joiners is made; blocked pair skipped; link joiner refused with 403, outsider 404, owner allowed).

## Decisions applied (defaults, Nilay can still change them)

- **D1 (whole-crew plans by link joiners): No.** A person who joined by link cannot start a plan for the whole Crew, on both the plain path and the group-loop path.
- **D2 (which crew link to keep): plg3c's table `crew_invite_links`.** G2's columns `crews.link_code` and `crews.link_reset_at` (in `20261204130000_g2_01_group_loop.sql`) are left alone.

## Files changed

- apps/api/src/modules/crews/link.ts (new)
- apps/api/src/modules/crews/routes.ts
- apps/api/src/modules/plans/routes.ts
- apps/api/test/contract/crews-link.test.ts (new)
- packages/contracts/src/crews.ts
- packages/contracts/src/routes.ts
- supabase/tests/001_coverage_test.sql
- supabase/tests/crewlink_01_test.sql (new)
- supabase/tests/crewlink_02_test.sql (new)
- supabase/migrations/20261207150000_crewlink_01_invite_link.sql (new)
- supabase/migrations/20261207150100_crewlink_02_join_source.sql (new)
- .handover/plg3cm-build.md

Nothing outside the allowed list was touched.

## Test lines

- `pnpm --filter @tonightly/contracts typecheck`: clean. `lint`: clean.
- `pnpm --filter @tonightly/api typecheck`: clean (after building the `huddle-engine` and `geo` workspace packages, which a fresh checkout needs). `lint`: clean.
- Migration stamps shared by two files: `ls supabase/migrations | cut -c1-14 | sort | uniq -d` printed nothing.
- `apps/api/test/contract/crews-link.test.ts`: **not run, needs the database** (this session has no Docker daemon and no Postgres). It type-checks and lints.
- `supabase/tests/crewlink_01_test.sql`, `crewlink_02_test.sql`, `001_coverage_test.sql`: **not run, needs the database.**
- `pnpm install --frozen-lockfile` installed everything, then exited 1 on "ignored build scripts" (esbuild, sharp). That is a pnpm setting, not a lockfile problem. I did not approve builds.

## Self-check against "Done when"

- Group-loop plan for a whole crew with a link joiner is made: test written (`a group-loop Plan for the whole Crew includes people who joined by link`), not run.
- `001_coverage_test.sql` keeps all four table names (`plan_night`, `upload_links`, `crew_invite_links`, `crew_removals`): yes, by reading it.
- Link joiner cannot start a group-loop or a plain plan for the whole Crew; a full member can: code and tests on both paths, not run.
- Migration numbers sort after main's newest and none is shared: yes, pasted above.
- pgTAP files: named "not run, needs the database".
- D1 and D2 named above.

## Known limits

- None of the database-backed tests ran. The first real run is on a machine with Docker (`pnpm --filter @tonightly/api test:db`, plus the pgTAP files). The reviewer or Mac seat should run them.
- The contract tests assume `preset: "simple"` with no options is a valid group-loop body, which `plans-lifecycle.test.ts` and `plans-guests.test.ts` suggest. If it is not, those three tests fail on setup, not on the rule.

## What is left or risky

- **G2 follow-up (D2):** drop the two unused G2 columns `crews.link_code` and `crews.link_reset_at` (from `20261204130000_g2_01_group_loop.sql`, section 2). Today nothing reads them. `crew_invite_links` is the one home of the link.
- The two minors from `.review/plg3c-c1.md` are not fixed here (they are outside this part's file list or not in plg3c): the owner hand-over can pass to a link joiner; `getCrew` does not say how the caller joined. Name them for a later part.
- plg3j (the Crew link page) is unblocked once this merges. plg3d, plg3m3 and plg3j must not run beside this part.

## Founder said

(nothing said in this session)
