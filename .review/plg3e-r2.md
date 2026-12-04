Round: 2
Findings: 2
Blockers: 0
Majors: 0

Reviewer: a fresh session (part rev3, attempt 1), opus, effort high. It did not write this code.
Scope: the fix1a diff only, `git diff beee6025..8d5cdd06` (commits f950d8c7 and ae8b447b):
`apps/api/test/scenarios/shapes-bc.test.ts` and `.handover/plg3e-fix1a.md`. Other files opened only to follow
what the diff calls: `packages/huddle-engine/src/v2/plan.ts`, `apps/api/src/modules/plans/loop.ts`,
`apps/api/test/scenarios/driver.ts`, plan/12 section 4.

(Draft: written before the test run. The test section and the verdict follow.)

## Round 1's two majors

**Major 1 (rows 1 and 6 on shape B cast a place vote): fixed, by reading.**

- Row 1 on C is now its own plain test (`shapes-bc.test.ts:28-48`): 3 of 5 In on one place and a slot, then the
  organiser's `lockPlan` must give `early_agree`. It goes red if the rule breaks: with no K5 and no "everyone
  voted", `lockStep` returns `none` and `lockOnLeader` gives `organiser_pick` (`loop.ts:274-276`).
- Row 1 on B is an `it.fails` (`:50-69`) that makes no place vote; everyone in answers slot 2 only.
- Row 6 on B (`:97-111`) makes no place vote (`if (shape === "pick_both")`), the organiser answers slot 3, and the
  walk still ends in `w.bookAndGo()`. Row 6's "Just pick" test was already vote-free.
- No shape B or C walk lost an assertion. The diff only changes the voters and splits row 1 by shape.
- The product gap is true in the code. On B, `decidePlan` returns the fixed place with `ranking: []`
  (`plan.ts:201-217, 234-235`), so K5 is skipped (`plan.ts:308`). `everyoneVoted` (`plan.ts:326-338`) wants a
  vote from every voter on every place that passes, and the API refuses every place vote on B with 409. Slot
  answers are not read there. So `lockStep` gives `none`, and `lockOnLeader` locks as `organiser_pick`.

**Major 2 (fix1's tests never run; wrong expected count): fixed, on a stand-in database.**

fix1a ran `vitest run test/scenarios` twice and pasted `7 passed (7)`, `26 passed | 16 expected fail (42)`. The
count matches the files: shapes-bc has 16 tests (1 + 1 + 2 x 4 + 1 + 1 + 2 x 1 + 2), 4 of them `it.fails`; the
other six files have 26 tests, 12 of them `it.fails`. 26 plain + 16 `it.fails` = 42. vitest marks an `it.fails`
that passes as a failure, so a green run means no `it.fails` passes.

What the stand-in run proves, and what it does not: it proves the walks pass against the real migrations (all 48
applied), the real API code and the real worker. It does not prove anything that rests on what the stubs replace:
`realtime.send` does nothing, `vault` does no encryption, and `auth` is a hand-made stub, not the copy of the
Supabase schema that `test-db.sh` makes. No scenario row asserts on realtime, vault or auth internals, so for these
rows the stand-in is a fair check. It also used pgvector 0.8.0 and an apt PostGIS, which may not match the
Supabase image. One run on the real Docker stack is still owed (fix1a says so too).

## Round 1 attacks, re-run (by reading)

- Row 1 on B, a place vote: gone. Row 6 on B, a place vote: gone.
- "A slot answer counts as a reply, so K2's reason is `deadline`" (row 5 with one slot answer, `:86-95`): unchanged.
- Row 6 with only the organiser's slot answer gives `default_pick`, because `lockStep`'s `replied` set drops the
  organiser (`plan.ts:299-304`): consistent with row 5's rule.
- The two recorded gaps (winning slot never applied, `:172-192`; B locks without a limit check, `:226-234`):
  unchanged by fix1a.

## Findings

1. [minor] `apps/api/test/scenarios/shapes-bc.test.ts:54-68`: the row 1 on B `it.fails` wraps the whole walk, so
   any earlier throw (crew set-up, `works`, `tick`, `w.check()`, a 409 from `lockPlan`) keeps it green just as
   well as the stated reason (`organiser_pick`, not `early_agree`). fix1a showed the reason once by hand; the test
   does not hold it. The same file already uses the narrower pattern for the slot gap (set-up in `beforeAll`, only
   the assertion in `it.fails`, `:172-192`). Fix: move the walk up to `lockPlan` into a `beforeAll`, keep only the
   `early_agree` expectation in the `it.fails`, and add a plain check that today's reason is `organiser_pick`.
2. [minor] `apps/api/test/scenarios/shapes-bc.test.ts:1-10`: the file header still says "Rules only these shapes
   have: ... a slot tie goes to the earlier slot (row 4)" as if tested, and does not mention that row 1 on B is now
   a recorded gap. Fix: list the three recorded gaps in the header (row 1 on B, winning slot never applied, B locks
   without a limit check).
