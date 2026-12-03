# plg3v2, review round 1

Reviewed: `git diff origin/main...origin/oracle/plg3v2`, tip `01aeb58b` (main at `0d35a481`). Reviewer ran as opus,
high, on a Mac seat; a fresh session that did not write the code. Report only.

```
Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/plans/card.ts:161 "Waiting for N more replies, then {organiser} locks the plan." In Simple mode the plan usually locks by itself (`early_agree`, `deadline`, `default_pick`), not by the organiser, so the line tells friends the wrong thing in the common case. Same for "Waiting on {organiser} to lock the plan." (line 162) when the deadline will lock it. Fix: "then the plan locks" (or name the deadline time) unless the mode or step really waits on the organiser.
2. [minor] apps/api/src/modules/plans/read.ts:77 (unchanged, pre-existing) The same Plan view that carries the card returns `members[]` with each member's `first_name` to every member, including one in state `invited`. So the card's rule "a person who has not joined sees no first names" (plan/12 1.10) holds for the card lines but not for the view the card is in; the test "a person not yet in the Plan" checks only `loop.card`. Not caused by this part. Fix: a follow-up part that hides other members' names in `readPlanView` for a caller who is not `in` (counts only), with a test over the whole view.
3. [minor] apps/api/src/modules/plans/card.ts:161 With one reply pending, "Waiting for 1 more reply" tells anyone who knows the invite list who has not answered (the builder flags it). Fix: founder call; if wanted, show the count only from 2 up, or say "a few more replies".
4. [low] apps/api/src/modules/plans/card.ts:13 plan/12 says a named guest shows as "+1 guest" until the organiser ticks "they know"; the card never names a named guest, even after "they know". Safer than the spec, but a mismatch. Fix: record the choice in plan/12 or the hand-over as the founder's, or name the guest after "they know" in a later part.
Tests: pass
Verdict: minors only
```

## Round 1 earned (decision 144 (6))

Yes. The parts plan section "plg3v2" has a test per rule; the build hand-over pastes typecheck, lint and the targeted
test runs (43 of 43 in the four files, 13 in `plans-card.test.ts`), the wider run with 3 failures in
`linkouts.test.ts` shown to fail the same way at the base, a self-check per rule and known limits (a stand-in
Postgres, not the project's test database).

## What was checked

- Goal met: `loopView` returns `card` with `whatChanged`, `waiting`, `yourSay` and `headCount`; the contract adds
  `PlanCard` as an optional field of `PlanLoop`. Nothing extra beyond the one `lockLoop` change below.
- Every caller passes the right user: `loopView` has one caller, `readPlanView` (`read.ts:115`), which passes the
  `userId` that every route hands it (`plans/routes.ts`, `votes/routes.ts`); `readPlanView` refuses anyone who is not a
  `plan_members` row (`notFound`). Guests' views do not call `loopView`.
- Row security does not apply (service key), so the rules are in code: names come only from the organiser and the
  adders of named guests, and only for a caller who is `in` and approved, and only when that person is `in` too.
  Light and named guests are never named. No query reads Can't reasons, budgets or vote values of others.
- "What changed": the latest `plan_changes` row by `created_at desc, id desc`. Every writer's summary is fixed text or a
  place name (`loop.ts:255`, `loop.ts:345`, `routes.ts:181`, `routes.ts:561`); none names a person, and `by_user` is
  not returned. The `clock_timestamp()` on the lock row keeps shape D's "lock" after its "mode" row; no writer adds a
  row with `now()` after a lock in the same transaction today.
- Head count: members `in` and approved, light and named guests `in` and approved, apart; a hand-set head count is the
  total and says "(set by hand)"; "Booked for" only when `status = 'booked'`.
- "Your say counted": only the caller's own `votes` rows on active pitches; counts, no place names or IDs.
- Shape D and a Plan with no changes, guests or votes: tested; the code has no path that throws on empty rows.
- Rules: no secrets, personal data or hard-coded paths (test names are fixtures); no workflow files; nothing on `main`.
  The branch's merge commit names the cloud session's assigned branch; not a finding against this part.

## Tests

See `.handover/plg3v2-rev1.md` for the count lines.
