Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), medium

What I did: The group-loop API on huddle engine v2 and the G2 schema: create a plan in Simple mode by preset (with options, slots, head count; shape D locks at share), add options, pick in Simple mode, open the vote (picks become In votes, one row per person per place), vote In / Maybe / Pass, lock on the leader, "Just pick", "We decided in the chat", the K1/K2/K4 timers, and re-pick (swap to the runner-up or pick another).
The core is one new file, `apps/api/src/modules/plans/loop.ts`; the existing routes branch to it for group-loop Plans. One new contract test file has 16 tests.

Files changed:
- apps/api/src/modules/plans/loop.ts (new): load a Plan for engine v2; lock, re-pick, open the vote; K timers; the worker's K1/K2 step
- apps/api/src/modules/plans/routes.ts: createPlan (group loop), updatePlan (mode, slots, head count, lock, repick), join a locked group-loop Plan, preview
- apps/api/src/modules/plans/engine.ts: G2 columns on the plan row, `isLoop`, `zoneOffset` exported
- apps/api/src/modules/plans/lock.ts: timers and the worker's deadline step go to the v2 rules on group-loop Plans
- apps/api/src/modules/plans/read.ts: the `loop` block in the Plan view
- apps/api/src/modules/votes/routes.ts: picks and votes, lock on the leader, swap, result with lock reason, why line and counts
- apps/api/src/modules/pitches/routes.ts: `addLoopPitch` (who may add, list sizes 3 / 6 / 1)
- packages/contracts/src/plans.ts: PlanMode, PlanShape, PlanPreset, LockReason, PlanLoop; new body fields; wider result enums
- apps/api/test/contract/plans-lifecycle.test.ts (new)
- .handover/p12life-g3a.md

How the routes map (no new routes, see Known limits):
| Step | Route |
| --- | --- |
| Create, Simple preset default | `POST /plans` with `preset: "simple"` (or `mode`, `shape`, `options`, `slots`, `headCount`) |
| Add an option | `POST /plans/:id/pitches` |
| Set slots, head count | `PATCH /plans/:id` `{ slots }`, `{ headCount }` |
| Pick / vote | `PUT /plans/:id/pitches/:pitchId/vote` (Simple: `in` is the pick; open: in / maybe / pass) |
| Open the vote ("More options") | `PATCH /plans/:id` `{ mode: "open" }` |
| Lock on the leader ("Lock on X?" Yes) | `POST /plans/:id/lock` |
| Just pick / decided in the chat | `PATCH /plans/:id` `{ lock: { pitchId, how: "pick" or "outside" } }` |
| Re-pick: swap to the runner-up | `POST /plans/:id/result/pick-other` |
| Re-pick: pick another | `PATCH /plans/:id` `{ repick: { pitchId } }` |
| K1 prompt, K2 lock | `plan_deadline` and `plan_lock_confirm` timers; the existing worker's `plan.deadline` runs the v2 step |

Tests run and result (all on an integration copy: this branch + the G2 migrations from `origin/oracle/p11schema` + `packages/huddle-engine` from `origin/oracle/p9huddle`, nothing merged into this branch; own database `tonightly_p12life` built by `TEST_DB_NAME=tonightly_p12life bash apps/api/scripts/test-db.sh`: "Built tonightly_p12life from 42 migrations."; every heavy command through the heavy gate):
- `pnpm install --frozen-lockfile`: pass.
- API typecheck, `pnpm exec tsc --noEmit` in apps/api: pass (`TSC_OK`, no errors).
- Everything that depends on contracts, `pnpm turbo run typecheck --filter='...@tonightly/contracts'`: pass, `Tasks: 11 successful, 11 total`.
- Full API tests, `pnpm exec vitest run` in apps/api: pass.
  ```
  Test Files  15 passed (15)
       Tests  164 passed (164)
  ```
  (148 before plus my 16.)
- After the last two small fixes (joining a locked group-loop Plan; the pitch allowance), again tsc plus `vitest run test/contract/plans-lifecycle.test.ts test/contract/plans.test.ts`: pass, `Test Files 2 passed (2)`, `Tests 26 passed (26)`.
- eslint on the changed folders and the new test file: no findings.
- No CI run (rule 11).

Self-check against the brief:
- Each lifecycle route has a contract test. In `plans-lifecycle.test.ts`: create, Simple preset default, K1 and K2 timers, refused set-ups, shape D ("create: Simple mode by preset", 3 tests); add options in Simple mode and the open vote, slots ("options and slots", 3); pick, pick is "I'm in", open the vote ("picks and votes", 3); lock on the leader, ties, Just pick, decided in the chat, the K2 timer lock ("lock", 6); swap and pick another ("re-pick", 1).
- Opening the vote turns picks into In votes, nobody counted twice. Test "opening the vote turns picks into In votes; nobody is counted twice": 3 picks on B become 3 In of kind `vote`. A B picker who also votes In on C holds one In on each. A B picker who votes In on B again still leaves B at 3, with one row for that person on B (checked in the database). A Pass on B replaces that In. The lock result's counts agree.
- Everyone passing gives no winner. Test "everyone passing on everything gives no winner…": the lock is refused (409), there is no result (404), and past K2 the timer asks the organiser (`plan_lock_prompt`) and the Plan stays open.
- A vote after lock is refused. Test "a vote after the lock is refused…": votes from two friends get 409 `plan_closed`, and so do a second lock and a new option. The re-pick test also checks a vote after the swap, and the shape D test checks a vote on an RSVP plan.
- Ties (spec edge case): Simple mode, a tie goes to the organiser's pick (`tie_organiser_pick`, "A tie, 1 each…"). Open vote, a tie on In goes to fewest Pass (`fewest_pass`).
- The hand-over says `Status: finished` and is committed. This server session commits and does not push.

Known limits:
- **This branch alone does not typecheck or pass its tests.** It imports `v2` from `@tonightly/huddle-engine`, which `main` does not have yet (still v1). As the brief says, I wrote against v2's exported names, copying nothing. It also needs the G2 columns from `oracle/p11schema`. Merge order: p9huddle and p11schema first, then this.
- **No new routes.** New routes need `packages/contracts/src/routes.ts`, which is outside this part's files. So lock-on-a-place, re-pick, open-the-vote and slots ride on `PATCH /plans/:id`, and swap rides on `pick-other`. A later part can give them their own paths with a one-line spread in routes.ts. The handlers already sit in loop.ts.
- **Simple is the default for group-loop Plans only.** A `POST /plans` body with none of the new fields still makes a B09 Plan, because today's web and mobile apps (and about 12 other test files I may not edit) send that body and expect friends to pitch. Making the bare body Simple is a one-line change in createPlan once G6 moves the apps over. A group-loop Plan is marked `settings.loop = "v2"`.
- **"Three presets":** the spec names three presets but never defines them. Only `simple` exists (Simple mode, shape A, K1 cutoff). The other two are left for whoever defines them.
- The fit score comes from the v1 scorer with `V2_FIT_CONFIG` and no votes. It orders options and breaks the last ties only.
- Not in this part (later G3 parts, G4, G5): slot answers, Can't, guests' votes through the token page, the quick re-pick vote (T21, K18), re-pick asks (T18/T19), co-organiser hand-over (K9), the worker handlers for `plan_lock_confirm` and `plan_rsvp_by` (the timers are written; today's worker fires only `plan_deadline`, which already runs the v2 step), the T3 prompt after a vote (a vote never locks; the prompt is sent at K1/K2), the message cap, and re-pick while `booking`/`booked` (refused, because bookings follow plan/12 2.5).
- `reopenPlan` and `confirmResult` keep their B09 behaviour on group-loop Plans.
- `MemberRole` and `joinedVia` in contracts now include the G2 values (`co_organiser`, `crew_link`, `added_by_organiser`, `name_chip`), so responses match the schema. Web and mobile still typecheck.

What is left or risky:
- Merge order (above). Whoever merges should re-run the API suite on main + p11schema + p9huddle + this branch.
- A reviewer should look at: `lockOnLeader`'s choice of reason (`early_agree` on the T3 prompt, `deadline` after K1, else `organiser_pick`); and joining a locked group-loop Plan (allowed, as the late-joiner and shape D rules need; the vote stays closed).

## Founder said
nothing
