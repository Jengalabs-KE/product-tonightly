Round: 2
Findings: 4
Blockers: 0
Majors: 1

Reviewed (draft, in progress): `git diff 250383ac..54417f2` on `oracle/plg3k`, read against `loop.ts`, `cant.ts`,
`card.ts`, `votes/routes.ts`, `pitches/routes.ts`, `guests/routes.ts` and the v2 engine (`decide.ts applyStep1`,
`withCants`, `plan.ts confirmLeader`).

Round 1 majors:
- Major 1 (removed place still listed and votable): fixed for the HTTP routes. listPitches, planTotals and the guest
  card drop it; member votes (404) and guest votes (400) are refused before anything is written. But see finding 1:
  which place is "removed" can flip after a later tap, so a place people were told is off the list comes back.
- Major 2 (Keep on a guest-only Can't put no line): fixed. `overridden` now counts guests on Keep; the line reaches
  the decided card through `confirmLeader` (keeps `decision.why`) and `lockLoop` (stores `cantsOverridden`). No Keep:
  no line. The change touches only `overridden`, which only `withCants` reads, so no other decide result changes.

1. [major] packages/huddle-engine/src/v2/decide.ts:157-162 (exposed by apps/api/test/contract/plans-cant.test.ts:268-286)
   Removals are ordered by the first Can't of ANY kind on a place, guest flags included, so a later member Can't (or
   the organiser's Remove) on a place a guest flagged early jumps the queue and un-removes a place already taken off.
   The fix's own floor test is exactly this case: guest flags C, b's Can't on A is kept, c's Can't removes B ("Done.
   This place is off the list."), then the organiser's Can't on C. The engine now removes C and puts B back (checked
   here with `applyStep1` on the same inputs: before `[b]`, after `[c]`, list `[a, b]`), so `recordCant` answers
   `removed: true` and the test's `removed: false` and `[A, C]` fail. Now that removed places vanish for everyone,
   this shows as B coming back and C vanishing, against "Removals in the order the first Can't arrived, so the floor
   is fair to time". Fix: order removals by the first member Can't (or the time of the organiser's Remove) on the
   place, not the first guest flag; keep the test's expectation and add an engine test for this order.
2. [minor] apps/api/src/modules/votes/routes.ts:133-141 (with supabase `private.plan_totals_payload`)
   The realtime `totals` broadcast still carries removed places and their counts, and `voters` still counts people who
   voted only on a removed place (it gates the "3 or more voters" totals rule). Both clients key totals by the
   listed pitches (web `Pitches.tsx:28`, mobile `Vote.tsx:46`), so no removed row shows; only the voter count can be
   off. Fix: filter in the SQL payload (a new migration) or have clients ignore unknown pitch ids and recount voters.
3. [minor] apps/api/src/modules/plans/card.ts:170-180
   `yourSay` ("Your say counted: 3 places") still counts the caller's votes on a removed place, so the number is
   higher than the places they can see. Fix: leave out `cantRemovedIds` in that count.
4. [minor] apps/api/src/modules/plans/loop.ts:222-231
   Once the plan is locked the set is empty, so a removed place reappears in listPitches, the guest card and totals
   after the lock, beside the winner. No vote can land (votes are refused after the lock), but the list changes shape
   for everyone at the lock. Fix: keep the removed ids for a locked plan in the lists and exclude only the winner.

Tests: in progress
Verdict: fix needed
