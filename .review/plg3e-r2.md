Round: 2
Findings: 2
Blockers: 0
Majors: 0

Reviewer: a fresh session (part rev3, attempt 1), opus, effort high. It did not write this code.
Scope: the fix1a diff only, `git diff beee6025..8d5cdd06` (commits f950d8c7 and ae8b447b):
`apps/api/test/scenarios/shapes-bc.test.ts` and `.handover/plg3e-fix1a.md`. Other files opened only to follow
what the diff calls: `packages/huddle-engine/src/v2/plan.ts`, `apps/api/src/modules/plans/loop.ts`,
`apps/api/test/scenarios/driver.ts`, plan/12 section 4.

## Round 1's two majors

**Major 1 (rows 1 and 6 on shape B cast a place vote): fixed. Checked by reading and by running.**

- Row 1 on C is now its own plain test (`shapes-bc.test.ts:28-48`): 3 of 5 In on one place and a slot, then the
  organiser's `lockPlan` must give `early_agree`. It goes red if the rule breaks. Shown by a scratch mutation
  (reverted): with K5 switched off for shape C, the test failed with `lockReason: "organiser_pick"` where
  `early_agree` was expected, at line 42.
- Row 1 on B is an `it.fails` (`:50-69`) that makes no place vote; everyone in answers slot 2 only. It fails for
  the stated reason and not for an earlier throw. Shown by a second scratch mutation (reverted): when the engine
  was made to count "everyone in answered a slot" as "everyone voted" on shape B, the whole walk passed (lock as
  `early_agree`, T3, everyone told, booked), and vitest reported "Expect test to fail". So today the only thing
  that stops the walk is the lock reason.
- Row 6 on B (`:97-111`) makes no place vote (`if (shape === "pick_both")`), the organiser answers slot 3, and the
  walk still ends in `w.bookAndGo()`: walked to booked, and it passes. Row 6's "Just pick" test was already
  vote-free and passes on B.
- No shape B or C walk lost an assertion. The diff only changes who votes and splits row 1 by shape.
- The product gap is true in the code. On B, `decidePlan` returns the fixed place with `ranking: []`
  (`plan.ts:201-217, 234-235`), so K5 is skipped (`plan.ts:308`). `everyoneVoted` (`plan.ts:326-338`) wants a
  vote from every voter on every place that passes, and the API refuses every place vote on B with 409. Slot
  answers are not read there. So `lockStep` gives `none`, and `lockOnLeader` locks as `organiser_pick`
  (`loop.ts:274-276`). plan/12 section 4 row 1 says "K5, or everyone in has voted" gives the early lock, so on a
  shape with no place vote the gap is real.

**Major 2 (fix1's tests never run; wrong expected count): fixed.**

fix1a ran `vitest run test/scenarios` twice and pasted `7 passed (7)` and `26 passed | 16 expected fail (42)`. I
got the same count on my own stand-in (below). The count also matches the files: shapes-bc has 16 tests, 4 of them
`it.fails`; the other six files have 26 tests, 12 of them `it.fails`. vitest marks an `it.fails` that passes as a
failure, so a green run means no `it.fails` passes; none needed flipping.

What the stand-in run proves, and what it does not. It proves the walks pass against the real migrations (all 48
applied), the real API code and the real worker, on Postgres 16 with PostGIS and pgvector 0.8.0. It does not prove
anything that rests on what the stubs replace: `realtime.send` does nothing, `vault` does no encryption, and `auth`
is a hand-made stub, not the copy of the Supabase schema that `test-db.sh` makes. No scenario row asserts on
realtime, vault or auth internals, so for these five rows it is a fair check. The extension versions may not match
the Supabase image. One run on the real Docker stack is still owed (fix1a says so too). It is not a blocker for
this task, whose code is tests only.

## Round 1 attacks, re-run

- Row 1 on B and row 6 on B, a place vote: gone; both walks run (above).
- "A slot answer counts as a reply, so K2's reason is `deadline`" (row 5 with one slot answer, `:86-95`):
  unchanged, passes on B and C.
- Row 6 with only the organiser's slot answer gives `default_pick`, because `lockStep`'s `replied` set drops the
  organiser (`plan.ts:299-304`): consistent with row 5's rule; passes on B and C.
- The two recorded gaps (winning slot never applied, `:172-192`; B locks without a limit check, `:226-234`):
  unchanged by fix1a, still expected fails.
- Rules: fix1a's commits are by "Jenga Labs", carry its part token, name no AI tool; no workflow, `main`, secret or
  personal-data change. The stand-in path in the hand-over is on the server, not in the repo.

## Findings

1. [low] `apps/api/test/scenarios/shapes-bc.test.ts:54-68`: the row 1 on B `it.fails` wraps the whole walk. It
   fails for the stated reason today (shown above), but a later, unrelated break earlier in the walk (set-up,
   `works`, `tick`, `w.check()`, a 409 from `lockPlan`) would keep it green without anyone noticing. The same file
   already uses the narrower pattern for the slot gap (`:172-192`). Fix: move the walk up to `lockPlan` into a
   `beforeAll`, keep only the `early_agree` expectation in the `it.fails`, and add a plain check that today's
   reason is `organiser_pick`.
2. [low] `apps/api/test/scenarios/shapes-bc.test.ts:1-10`: the file header lists "a slot tie goes to the earlier
   slot (row 4)" among the rules tested, and does not say that row 1 on B is now a recorded gap. Fix: list the
   three recorded gaps in the header (row 1 on B, winning slot never applied, B locks without a limit check).

## Tests

Run in this session on the branch as it is (8d5cdd06), each under `timeout 900`:

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `pnpm --filter @tonightly/geo build`, `pnpm --filter @tonightly/huddle-engine build`: pass (`tsc`, no errors).
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, exit 0).
- `pnpm --filter @tonightly/api exec eslint test/scenarios`: pass (no output).
- `TEST_DB_REUSE=1 TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5481/tonightly_api_test pnpm --filter
  @tonightly/api exec vitest run test/scenarios`, run twice (before and after the mutation checks):
  ```
   Test Files  7 passed (7)
        Tests  26 passed | 16 expected fail (42)
  ```
- Mutation checks on `shapes-bc.test.ts` only (engine edits in the working tree, reverted with `git checkout`,
  never committed): K5 off for shape C gives `1 failed | 11 passed | 4 expected fail (16)` (row 1 on C red);
  slot answers counted on shape B gives `1 failed | 12 passed | 3 expected fail (16)` (row 1 on B "Expect test
  to fail").

The database was a stand-in, not the Supabase Docker stack (this session has no Docker daemon): Postgres 16 from
Ubuntu packages in its own cluster at port 5481 outside the repo, PostGIS 3.4 from apt, pgvector 0.8.0 built from
source, stub `auth`, `realtime`, `vault` schemas and the Supabase roles and default grants. All 48 migrations
applied with no error. Nothing of it is in the repo.

Tests: pass

Verdict: minors only
