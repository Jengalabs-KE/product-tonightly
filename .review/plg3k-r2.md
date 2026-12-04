Round: 2
Findings: 6
Blockers: 0
Majors: 1

Reviewed: the fix diff `git diff 250383ac..54417f2` on `oracle/plg3k` and `.handover/plg3k-fix1.md`, read against
`loop.ts` (`loadLoop`, `cantRemovedIds`, `lockOnLeader`, `lockLoop`, `repickLoop`), `cant.ts` (`recordCant`),
`card.ts`, `votes/routes.ts`, `pitches/routes.ts`, `guests/routes.ts` (`buildCard`, guest vote) and the v2 engine
(`decide.ts applyStep1` and `withCants`, `plan.ts confirmLeader`). Clients read only to judge the totals limit
(web `Pitches.tsx`, mobile `Vote.tsx`).

Round 1 majors:
- Major 1 (a place a member's Can't removed stayed listed and took votes): fixed on every HTTP route that lists
  places or takes a vote. listPitches (member and organiser), planTotals and the guest card drop it; castVote and
  picks (404) and the guest vote (400) refuse it before anything is written; a kept place, a guest-only flag and a
  place held by the floor stay listed and votable (the helper takes only `reason: "cant"`); the organiser's Remove
  hides it and Keep after Remove brings it back (the set is worked out fresh from `plan_cants` on each call); after
  the lock votes are refused anyway and the winner never vanishes. Still open as major: finding 1, which place is
  "removed" can flip after a later tap, so a place everyone was told is off comes back and another vanishes.
  Left as minors: the realtime totals (2), own-vote counts (3), the list after the lock (4).
- Major 2 (Keep on a guest-only Can't put no line on the decided card): fixed. `overridden` now counts guests on
  Keep; the line reaches the decided card through `confirmLeader` (keeps `decision.why`) and `lockLoop` (stores
  `cantsOverridden`). Guest-only Keep: "kept this place although 1 person said they can't"; mixed: the count is
  members plus guests; no Keep: no line. `overridden` is read only by `withCants`, so no ranking, removal or other
  decide result changes. Engine test run here and passing.

1. [major] packages/huddle-engine/src/v2/decide.ts:157-162 (shown by apps/api/test/contract/plans-cant.test.ts:266-286, line 281)
   Removals are ordered by the first Can't of ANY kind on a place, guest flags included. A later member Can't (or
   the organiser's Remove) on a place a guest flagged early jumps the queue and puts back a place already removed.
   The fix's own floor test is this case: a guest flags C; b's Can't on A is kept; c's Can't removes B ("Done. This
   place is off the list."); then the organiser's Can't on C. Run here through `applyStep1` with the same inputs:
   removed before `[b]`, after `[c]`, list `[a, b]`. So `recordCant` answers `removed: true`, and the test's
   `removed: false` and `[A, C]` fail. Now that removed places vanish for everyone, the group sees B come back and C
   vanish, against the rule "Removals in the order the first Can't arrived, so the floor is fair to time".
   Fix: order removals by the first member Can't on the place (or the time of the organiser's Remove), not the first
   guest flag; keep the test's expectation and add an engine test for this order.
2. [minor] apps/api/src/modules/votes/routes.ts:133-141 (with `private.plan_totals_payload`)
   The realtime `totals` event and `openVotes` still carry removed places, and `voters` still counts people whose
   only vote is on a removed place; `voters` gates the "3 or more voters" totals rule. Both clients key totals by
   the listed pitches (web `Pitches.tsx:28`, mobile `Vote.tsx:46`), so no removed row shows; only the count can be
   off. Fix: filter in the SQL payload (a new migration) or recount voters over listed places.
3. [minor] apps/api/src/modules/plans/card.ts:170-180 (and guests/routes.ts:159)
   Own votes on a removed place still count: `yourSay` says "Your say counted: 3 places" when 2 are listed, and a
   guest whose only vote was on a removed place still passes `hasVoted` and sees the totals before voting on any
   listed place. Fix: leave out `cantRemovedIds` in both counts.
4. [minor] apps/api/src/modules/plans/loop.ts:227
   At the lock the set goes empty, so removed places come back into listPitches, the guest card and the totals
   beside the winner. No vote can land (votes are refused after the lock), but the list changes for everyone at
   the moment of the lock. Fix: for a decided plan, keep hiding the removed ids except the winner.
5. [low] apps/api/src/modules/plans/loop.ts:228-230
   Each listPitches, planTotals and guest card call on a plan with a Can't loads the whole loop and runs the scorer;
   the web polls totals every 15 s per open tab. Fix: compute only `applyStep1` inputs (pitches, limit flags,
   `plan_cants`, who is in), or cache per `state_version`.
6. [low] apps/api/test/contract/plans-cant.test.ts:207
   `const s =await openPlan(...)`: stray spacing added by the fix. Fix: `const s = await`.

Answers to "Look for":
1. Major 1 attacks: covered above. Another member and a guest no longer see a removed place on listPitches,
   planTotals or the guest card; castVote, picks and the guest vote refuse it with nothing written; clearVote and
   myVotes still work on it (harmless). Kept, guest-only and floor-held places stay listed and votable. Remove then
   Keep works. After the decision: finding 4. Gap: finding 1.
2. Major 2 attacks: guest-only Keep, mixed Keep and no Keep all give the right line and count. No other decide
   result changes.
3. Privacy: nothing new shows who tapped Can't or why. The refusals ("No such place in this Plan.", "That option
   is not on this plan.") and the filtered lists carry no person; the place vanishing is the spec's own outcome.
4. Nothing in the diff goes beyond the fix. New issues: findings 1 (now visible), 5, 6.
5. Tests: below.
6. Rules: no secrets, client data, hard-coded paths or `main` change; fixtures use made-up names; no AI mention in
   code or comments.

Checks run here (each under `timeout 900`, after `pnpm install --frozen-lockfile --ignore-scripts`):
- `packages/huddle-engine`: `npx vitest run test/v2/open.test.ts`: 1 file, 25 passed.
- `packages/contracts`: `npx vitest run test/cant.test.ts`: 1 file, 8 passed.
- `apps/api/test/contract/plans-cant.test.ts`: not run. It needs the local Supabase stack (`scripts/test-db.sh`
  runs it in Docker, with auth, realtime and vault schemas); there is no Docker daemon here. Read against the code:
  the guest-only Keep case and the first and third "removed place" cases match the code; the floor case
  ("a kept place, a guest-only flag and the floor of 2") fails against the engine, as shown in finding 1.
- A throwaway engine probe (not committed) reproduced finding 1.

Tests: fail
Verdict: fix needed
