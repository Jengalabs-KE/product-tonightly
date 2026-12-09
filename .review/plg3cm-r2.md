# plg3cm review, round 2

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [minor] apps/api/test/contract/crews-link.test.ts:526 The new test "a link joiner repeats a Crew Plan and gets a Plan without the Crew, not a 403" fails on a real database: the follow is set the wrong way round. `canInvite` (crews/routes.ts:44) wants the invitee to follow the inviter (`follower_id = invitee`, `followed_id = inviter`), but the test inserts `(follower_id = joiner, followed_id = handAdded)`, so `draft.memberIds` is `[]` and the assertion at line 530 fails. The product code is right; swapping the two ids in that insert makes all 27 tests pass (probe only, reverted, not committed). Fix: insert `(${handAdded.userId}, ${joiner.userId})`.

Tests: fail
Verdict: minors only

(Tests is `fail` only because the one committed test above fails as written; the code it checks works. Per decision 144 the round ends on the next green run of this file after the one-line test fix.)

## Round 1 majors

1. Major 1, "Same as last time" gave a link joiner 403: **fixed.**
   - Code: `plans/repeat.ts:160-166`. `keptCrew` now keeps the Crew only when `joined_via is distinct from 'link' or role = 'owner'`. For a link joiner `crewId` is null, so `buildRepeatDraft` (`repeat.ts:181-186`) falls back to the old Plan's approved members, each through `canInvite`, capped at 39.
   - Proof: with the follow direction corrected (probe), `crews-link.test.ts` "a link joiner repeats a Crew Plan..." passes: draft `crewId` null, the person they may invite is listed, `createPlan` with `repeatOfPlanId` makes a Plan with `crew_id` null and the joiner as organiser. "The owner and a hand-added member still keep the Crew on repeat" passes as committed. `plans-repeat.test.ts` passes.
2. Major 2, a link joiner became owner over hand-added friends: **fixed.**
   - Code: `crews/routes.ts:160-162`, `order by (joined_via is not distinct from 'link'), joined_at, user_id`. Hand-added members sort first; link joiners only when none are left.
   - Proof: `crews-link.test.ts` "a hand-added member becomes owner even if a link joiner joined first" and "a link joiner takes over only when no hand-added member is left, the earliest first" pass as committed. The existing "when the owner leaves, the next owner controls the link" also passes.

The fix changes nothing extra: the diff is the three source hunks plus tests and hand-over. No `main`, workflow or secret changes. No hard-coded paths.

## Attacks re-run

| Attack | Result |
|---|---|
| Link joiner repeats a Crew Plan (draft `GET /plans/:planId/repeat`, then create) | No 403. Draft has no Crew; people come only through `canInvite` (`repeat.ts:185`). Create via `applyRepeat` sets no `crewId` (`repeat.ts:240`). Passes with the probe fix. |
| Link joiner sends `crewId` by hand | Still refused: test "a link joiner cannot start a whole-Crew Plan" and "...group-loop Plan..." (crews-link.test.ts:334, 383) pass. |
| Link joiner sends `memberIds` by hand | Each id still goes through `canInvite`: "memberIds keep the full invite check" (line 398) passes. |
| Owner leaves, link joiner older than a hand-added member | Hand-added member becomes owner. Test line 469 passes. |
| Owner leaves, only link joiners left | Earliest link joiner becomes owner (line 487 test, and line 158 test). They then can plan for the Crew (the owner exception in `crewPlanInvitees`, `crews/routes.ts:67`). This is the stated rule ("only when no hand-added member is left"); noted, not a finding. |
| Link joiner removed, then re-added | Removal blocks the same link (line 420 test passes). A hand re-add inserts `joined_via` null, so they count as a full member again (line 446 test passes). |
| `getCrewLink` read for a non-owner | Still 404 outside the Crew and 403 for a member: line 133 test passes. The lock-free `checkOwner` (`link.ts:24-33`) keeps the same checks, only `for update of c` is dropped for the read. |
| New fallback in `repeat.ts` names someone the joiner may not invite | No. The only source of `memberIds` is the `canInvite` loop; a block, a lost follow or a link-only Crew link is refused there. |

## Tests run

Set-up outside the repo: local Postgres 16 on port 54422 (no Docker daemon here), PostGIS 3.4 from apt, pgvector 0.8.0 from source, stand-ins for auth, realtime, vault and roles, all 63 migrations applied, then `TEST_DB_REUSE=1`. (Storage stand-in skipped: the migrations guard it with `to_regclass`.)

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass (`Done in 6.5s`).
- `tsc -p tsconfig.build.json` for `@tonightly/huddle-engine` and `@tonightly/geo`: pass, no output.
- `crews-link.test.ts` as committed: `Tests  1 failed | 26 passed (27)`. The failure is finding 1.
- `crews-link.test.ts` with the follow ids swapped (probe, reverted): `Tests  27 passed (27)`.
- `crews.test.ts`, `plans-repeat.test.ts`, `plans-lifecycle.test.ts`: `Test Files  3 passed (3)`, `Tests  39 passed (39)`.
- `pnpm --filter @tonightly/api typecheck`: pass (`$ tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/api lint`: pass (`$ eslint .`, no problems).

Not run: the full suite (by order) and `supabase/tests/*.sql` (out of this brief).
