Round: 1
Findings: 8
Blockers: 0
Majors: 1

Scope: `git diff b9018383...4fc15def` (oracle/plg3e against main): `apps/api/test/scenarios/` (driver, sc-01, sc-04,
sc-05, sc-06, sc-19, shipped-app) and `.handover/plg3e-build.md`. Goal: end-to-end API tests for plan/12 section 4
rows 1, 4, 5, 6 and 19. Spec read: plan/12 sections 1.0 to 1.9, 4 and 7.2 (G10).

## Was round 1 earned (decision 144 (6))

Yes. The build hand-over has a self-check against the brief, one `it.fails` per recorded gap (12 tests, 12 findings,
counted), the scenario run's count lines, the full API run and the lean turbo run (lint and typecheck passed; the two
red test tasks are in files this part did not touch), and two "goes red if the rule breaks" checks. It says plainly
that the checks are not all green and why.

## Builder's findings checked against the code

- Finding 1 is real: `mountSelfBookings` is defined in `apps/api/src/modules/bookings/self/index.ts:16` and called
  nowhere in `apps/api/src`.
- Findings 4 and 5 are real: `evaluateLoop` returns at once on `trigger: "vote"` (`apps/api/src/modules/plans/loop.ts`,
  "A vote never locks a Plan"), so the engine's `early_agree` and `everyone_voted` prompts (`lockStep`) are only ever
  reached by the K1 and K2 timers, after the cutoff.
- The rest were read, not re-run (no database here).

## Findings

1. [major] `apps/api/test/scenarios/sc-01.test.ts`, `sc-04.test.ts`, `sc-05.test.ts`, `sc-06.test.ts`,
   `sc-19.test.ts` (all `crew()` calls; `driver.ts:100`): every walk is shape A (`pick_place`). plan/12 7.2 sets G10's
   bar as "one end-to-end test per row of section 4 on each shape it applies to". Rows 1, 4, 5, 6 and 19 also apply to
   shapes B (`pick_time`) and C (`pick_both`) under "More options", and the API serves both (slots in `updatePlan`,
   `setSlots`; slot answers in the engine). Rules that only those shapes have are untested: a slot tie goes to the
   earlier slot (1.5, row 4); a slot answer counts as a reply, so K2's reason is `deadline`, not `default_pick`
   (`lockStep`'s `replied` set, rows 5 and 6). Fix: add the B and C walks for each row, or have the build brief (or
   Nilay) confirm this part is shape A only; then this drops to minor and B and C are recorded as open work in
   the hand-over.
2. [minor] `apps/api/test/scenarios/sc-04.test.ts:26-98`: row 4 is "steps 3 to 6 of 1.9" and the catalogue line
   (`tests/scenarios/harness/rows.ts:49`) adds the guard. Not walked on the API: open-vote step 5 (fit decides after
   equal In and Pass, with step 4 skipped); the guard (more than half of those who voted on a place passed); the
   "organiser picks" half of step 6; and a Simple-mode tie with a silent organiser and equal fit (does a winner still
   exist?). The two Simple tests force a fit gap with different booking methods. Fix: one test each.
3. [minor] `apps/api/test/scenarios/sc-19.test.ts:87-92, 158-163`: row 19 is about a shared setting ("says which
   shared setting to loosen"; "the organiser changes it"). The API has no shared setting to loosen (`PlanSettings` in
   `packages/contracts/src/plans.ts` has no area or shared budget line, though 1.1 and docs/product/04 list them), so
   the test uses one friend's private budget cap (closer to row 26) and the organiser swaps a place instead. That
   missing setting is not recorded as a finding. Also, finding 11's check matches `/loosen|budget|area|the time/i`
   over the group chat as well as the organiser's prompt: a "fix" that wrote "budget" into the chat would turn it
   green while breaking the privacy rule the end-to-end test guards at line 126. Fix: check only the organiser's
   own prompt and the refusal; add a finding that the shared area and budget settings do not exist.
4. [minor] `apps/api/test/scenarios/sc-05.test.ts:258-262` (build finding 9, graded major): "an invited friend who
   never answered is told at the lock" is the builder's own reading. Row 5 says "Organiser, then all" and 1.7 says
   "reachable friends"; neither says a person who never said "in" gets "It's on". As an `it.fails` it records an
   unconfirmed rule as a known bug. Fix: list it in the hand-over as a question for Nilay, not a major.
5. [minor] `apps/api/test/scenarios/shipped-app.test.ts:139-141, 161-163`: the "no booking routes" gap is an
   `it.fails` on `toBe(201)`, with a body (`saidYes: true`) the driver never sends. If the routes get mounted but
   refuse that body with any 4xx, the test stays green and the gap looks still open. Fix: record the gap as a plain
   `expect(bookingStatus).toBe(404)`, or send the same body as `ApiWalk.book()`.
6. [minor] `apps/api/test/scenarios/driver.ts:23`: the driver imports `tests/scenarios/harness/walk.ts` from
   outside the API package. A change to `walk.ts` alone selects no package in the lean run
   (`--filter='...[origin/main]'`) and does not bust turbo's cache for `@tonightly/api#test`, so these tests can be
   skipped or served from cache after the walk changes (the builder noted the cache half). Fix: add the path to the
   API test task's turbo inputs, or move the walk into a workspace package.
7. [low] `apps/api/test/scenarios/driver.ts:239-261` (`advanceTo`): it shifts plans, timers, votes, pitches,
   members and booking slots, but not notifications, plan messages, plan results or booking times such as when a
   booking was confirmed. It also sets `custom_deadline` on every move, so the API treats K1 as set by the organiser
   for the rest of the walk. Harmless for these five rows. But a later rule that reads an unshifted time (K14, "confirmed by
   their own tap in the last 3 hours") would see a 3-day-old tap as just now. Fix: list the unshifted tables in
   the driver's header, so the next row's author knows.
8. [low] `.handover/plg3e-build.md:2`: the build ran on Sonnet. CLAUDE.md rule 4 puts feature builds on Opus, and
   plan/12 7.1 gives G10 "Opus; Sonnet checkers". This is the orchestrator's choice, not the builder's. Flagged
   for the record.

Not checked here: the six red tests outside this part (`test/contract/linkouts.test.ts`, the mobile party screens).
The builder blames fixed dates that are now past. That is plausible but not verified (no database), and it is
outside this part's files. They will fail on every branch until someone fixes them.

## Tests run (this session, branch at 4fc15def)

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done (exit 0).
- Built `@tonightly/geo` and `@tonightly/huddle-engine` (`pnpm --filter ... build`; `pnpm turbo` would not start
  here: "Exec format error").
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no errors).
- `pnpm exec eslint test/scenarios` in `apps/api`: pass (no output, exit 0).
- `timeout 900 pnpm exec vitest run test/scenarios` in `apps/api`: NOT RUN. The global setup needs the Supabase
  Postgres container ("Container supabase_db_tonightly is not running"); this session has no Docker daemon and
  no PostGIS. Result: `Test Files  no tests` / `Errors  1 error`. So no scenario test (`driver.ts`, `sc-01`, `sc-04`,
  `sc-05`, `sc-06`, `sc-19`, `shipped-app`) is counted as passed here. The builder's run on the server reported
  `Test Files  6 passed (6)` / `Tests  14 passed | 12 expected fail (26)`.

Tests: not run (no database); typecheck and lint pass
Verdict: fix needed
