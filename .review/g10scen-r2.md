Round: 2
Findings: 5
Blockers: 0
Majors: 1
1. [major] packages/fixtures/vitest.config.ts:8 Round 1's major is not fixed: the usual checks still go green when a change breaks a scenario row. (a) The lean merge check never picks the fixtures package for the changes that matter. `turbo run test --filter='...[HEAD]' --dry` with a one-line change to packages/huddle-engine/src/v2/index.ts selects only api, huddle-engine and mobile. With a change to tests/scenarios/sc-01-10.test.ts it selects only @tonightly/tests, whose vitest runs `unit/**` alone. (b) Turbo caches fixtures#test on the fixtures folder only. Its hash (b13854f8e57982a7) stays the same after an engine edit or a scenario edit. I added `it("probe", () => expect(1).toBe(2))` to sc-01-10 and ran `turbo run test --filter=@tonightly/fixtures`: it reported "cache hit, replaying logs ... 203 passed". So even a full `pnpm test` on a machine with a turbo cache (the server) replays an old pass. Fix: make the tests package own the run. Add "scenarios/**/*.test.ts" to tests/vitest.config.ts `include` and "scenarios" to tests/tsconfig.json `include`. Add `@tonightly/huddle-engine` and `@tonightly/fixtures` as `workspace:*` devDependencies of @tonightly/tests, so an engine or fixtures change selects the tests package and enters its cache hash. Then drop the fixtures include. Widen the fix part's file list to these files.
2. [minor] tests/scenarios/README.md:13 The text says the lean check runs the scenarios "whenever the fixtures package or anything that depends on it changes". That is wrong. `...[origin/main]` adds the dependents of what changed, not what it depends on, so a change to apps/web, ranking or notify does not select fixtures. A cached pass can also be replayed (finding 1). Fix: rewrite the paragraph after the wiring in finding 1.
3. [minor] tests/scenarios/harness/walk.ts:163 The walk releases a hold only on T23 and T12. plan/12 releases it on more steps: T10 ("A hold is released first"), 2.3 ("The plan locks elsewhere, is cancelled or is moved: released at once") and 2.5 ("A hold, any case (cancel, move, lock elsewhere, re-pick) ... After a move, a new hold can be asked"). Probes: T1, T22, T13, T22 throws "One hold per plan". T1, T22, T2, T10 to open, T22 also throws. T1, T22, T2, T20, then T23 to booked is accepted, so a stale hold confirms after a swap. The fix's new "T23 needs a hold" check and the HoldRegister make this matter more. Fix: call releaseHold() on T10, T13, T20 and T21 too (and on a lock elsewhere, if the walk models it). Add catalogue tests for move-then-hold, reopen-then-hold, and swap-then-T23 refused.
4. [minor] tests/scenarios/sc-01-10.test.ts:368 The new early-confirm walk arms K14 at 17:00, moves the clock to 18:30, then cancels K14 as if it never fired. shape-d.test.ts:20 does the same. In the real flow K14 fires at 17:00. `PlanWalk.to()` (walk.ts:119) lets the clock pass a pending timer silently, so round 1's finding 5 (timers not checked) still holds for these new scripts. Fix: make `to()` refuse to pass a pending timer (fire or cancel it first). Then fire K14 at 17:00 ("Still on" tap) before the 18:30 cancel.
5. [low] tests/scenarios/shape-d.test.ts:32 `expect(w.pendingTimers()).toEqual([])` cannot fail: nothing was armed. The same check is at sc-21-30.test.ts:296. It says nothing about K12. The real check is the time-distance assertion (sc-21-30) or the k13WalkInAt call (shape D). Fix: drop the line, or note that the K12 rule itself waits for G4.
Tests: pass
Verdict: fix needed

Notes (not findings)
- Round 1 findings 2 to 10 are fixed, each with a test. I ran the four new `it.fails` tests (rows 6, 19 and 20) as plain `it`. Each fails on its own assertion, not on a crash, so each `it.fails` is real.
- Checks run on the branch as it is (34b1db4):
  - `pnpm vitest run tests/scenarios`: 6 files passed; 166 passed, 4 expected fail, 48 todo.
  - `pnpm test` in packages/fixtures: 8 files passed; 203 passed, 4 expected fail, 48 todo.
  - `tsc --noEmit -p tests/scenarios/tsconfig.json`: clean.
  - `eslint scenarios` in tests: clean.
  - `turbo run lint typecheck --filter='...[59b2c2153]'`: 20 of 20 tasks passed.
  - Full `turbo run test`: 25 of 28 tasks passed.
- The three failures in the full run are outside this branch:
  - @tonightly/analytics: "missing buzz_label_shown" from docs/product/18. This branch changes no analytics or docs file, so main fails the same way.
  - @tonightly/api and @tonightly/warehouse need a database or Docker, which this cloud box does not have. @tonightly/ingest needs Docker too, so I left it out of the run.
- No product code changed: the branch touches only tests/scenarios, packages/fixtures (scenario fixtures and the test config), .handover and .review.
