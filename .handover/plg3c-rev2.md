Status: finished
Model and effort I ran as: fable, high

What I did: review round 2 of plg3c (Crew link), the fix diff `4799ef35..7a9915fd`. Report: `.review/plg3c-r2.md`.

Result: 9 findings, 1 blocker, 0 majors, 5 minors, 3 low. Tests: pass (typecheck and lint only; the database tests were not run here). Verdict: fix needed.

FOR NILAY (round 2 is the last full round, and it found a blocker):
- With this fix alone, nobody can start a Plan for a whole Crew once one person joined that Crew by link. The call gets 400 "You can invite only people you know on Tonightly." It worked before the fix. The fix hand-over's warning is right. I confirmed it by reading the code and by a small probe of the `canInvite` query.
- The cure is a small change in `apps/api/src/modules/plans/routes.ts` (finding 1 gives the exact steps). `origin/main` now has a second path with the same break, `createLoopPlan`, so the cure must be built on top of main and cover both.
- One decision is yours: **may a person who joined by link start a Plan for the whole Crew?** "No" keeps a stranger with a forwarded link from pulling the Crew into their own Plan (my suggestion; it keeps round 1's major 1 fully closed). "Yes" is the fix hand-over's wording; it is simpler for friends who joined by link, but it reopens the Plan half of major 1 through `crewId`, and leaves the owner to remove a stranger afterwards.
- Do not ship the Crew link before this is fixed.

Round 1's majors:
- Major 1 (a link joiner became "someone you know"): fixed in `canInvite` for new Crews, Crew adds and Plan invites, in both directions. I found no way round it. The fix itself causes the blocker above.
- Major 2 (a removed person walked back in): fixed. The record is written with the removal, survives a link reset and an owner change, and leaving writes none. I found no race that gets round it.
- Minors 3 and 4: fixed. Minor 5 (preview route): not done, as the fix brief said.

The other findings, in short:
- 2 (minor): the organiser cannot add a link-joined Crew member to a Crew Plan that already started.
- 3 (minor): an owner cannot undo a removal unless the removed person follows them, and nothing tells either of them.
- 4 (minor): when the owner leaves, a person who joined by link can become owner.
- 5 (minor): `plannedWith` lists people it then refuses to add.
- 6 (minor): the earlier migration `20261204130000_crewlink_01_invite_link.sql` now has the same number as main's `20261204130000_g2_01_group_loop.sql`. Rename it before the merge. The fix's own migration number is fine.
- 7 (low): `crew_removals` and `crew_invite_links` leave `truncate`, `trigger` and `references` with the service role.
- 8 (low): `001_coverage_test.sql` test 11 will conflict with main at the merge; keep all four table names.
- 9 (low): main's Seen feed also counts a Crew shared by link; decide whether it should.

Tests I ran (cloud session, no Docker):
- `pnpm --filter @tonightly/api typecheck`: pass (`tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/api lint`: pass (`eslint .`, no problems).
- A throwaway SQL probe of the `canInvite` query on the session's own Postgres, outside the repo: owner, hand-added member and link joiner all fail the whole-Crew check; only the owner passes once the joiner follows them.

Not run, and why: the two vitest files (`crews-link.test.ts`, `crews.test.ts`) and the four pgTAP files (`crewlink_01`, `crewlink_02`, `001_coverage`, `006_data_rights_retention`). They need the database `apps/api/scripts/test-db.sh` builds, and no Docker service runs here. I judged them from the code and from the counts in the fix hand-over (17/17 API tests; pgTAP `Files=4, Tests=1519, PASS`). The server should run both sets once after the next fix.

Clean-up: the probe database is dropped and the local Postgres I started is stopped. Only `.review/plg3c-r2.md` and this file changed. I fixed nothing.

## Founder said
nothing
