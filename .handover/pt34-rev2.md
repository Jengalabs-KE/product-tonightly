# pt34 rev2: hand-over

Status: finished
Model and effort: Opus 5.5, effort high
Branch: claude/pt34-rev2-a1-d9707p (from origin/oracle/pt34 at 9c24f2bb)
Report: `.review/pt34-r2.md` (8 findings: 0 blockers, 1 major, 7 minors; Verdict: fix needed; Tests: pass)

## Round 1 majors

1. Invited friends never reminded on the group loop: **fixed.** `v2.voterStatuses(input, invited)` takes approved members whose row is `invited`. `out` is not passed; removed members have no row; members waiting for approval are not loaded (`join_approved`); notify drops `out` and removed people and lets `invited` through. The "Nudge N people" count, the hand nudge and the timers all go through the same `reach()`, so they pick the same people. One thing is worse because of this fix: invited friends now read "1 of 1 voted" (finding 7).
2. No per-plan limit on `plan_nudge`: **still open (finding 1).** There is now a limit: 2 for a friend, 5 for the organiser, and 1 hand nudge per person per plan. But it sits beside the 1.7 cap, not inside it, which the fix brief said needs Nilay's decision. Worst case for a friend on one plan: 5 pushes (It's on + one reminder + a change, then 2 vote reminders), against "2, or 3 with a change" and the ceiling of 4. The organiser can get 10. The count query copies `countPlanCap`: it counts pushed and WhatsApp rows that are sent, delivered, opened, whatsapp_queued, or in flight within the lease. It does not count queued, deferred or suppressed rows. It covers the whole life of the plan, so an extension or re-open does not start it again. Notify takes a lock per user (`pg_advisory_xact_lock`), so two sends at once, a retry or a deferred row that comes back are counted one after another. The columns match the real `notifications` table that `countPlanCap` already uses, but this was read, not run. Two taps at once cannot get round the one-hand-nudge rule: the Plan row is locked `for update`, and `handNudged` reads after the first tap commits. The organiser is still told "nudged N" when people are already at the limit (finding 5).
3. No `expiresAt`: **fixed.** `payload.expiresAt = closesAt`, and notify drops a held reminder that would go out after that time. Quiet hours that end exactly at the close: the reminder is deferred to the close and then dropped if it is handled even 1 ms later (`now > expires`), so in practice it never goes out late. What remains: a moved cutoff is not seen (finding 6). This covers the older flow too, and its extension only makes the old time drop earlier.
4. The older flow lost its time and pitch nudges: **fixed in the code.** `olderFlowReminders` sends the vote reminder first, else the time answer, else a pitch, with one message per person per timer. A person who has done everything is left alone, and a locked or expired plan is stopped by the caller and by notify's live states. Two problems remain. The new contract case expects "pitch" where the code correctly says "answer_time" (finding 4). And the hand nudge now also messages people who only owe a pitch (finding 8).

## Contract cases read against the code (database; not run here)

- The new case "invited friend ... reminded" expects 2. The code gives 3, because the organiser has not voted either (finding 3).
- The new older-flow case expects `["pitch"]`. The code gives `["answer_time"]`, because create and join write no time answer (finding 4).
- The older case "Two hours later it is allowed again, nudged 2" now gets 409 because of the one-hand-nudge rule (finding 2).
- The new expiresAt case and the one-hand-nudge case match the code. The worker case at test/worker/worker.test.ts:122 still matches: a answered, pitched and voted; b owes the vote.
- So 3 database cases are sure to fail at the server gate unless they are fixed first.

## Tests run (targeted, each under `timeout 900`)

- `pnpm install --frozen-lockfile`: linked, exit 1 on ignored build scripts (esbuild, sharp), as expected.
- `pnpm --filter @tonightly/huddle-engine exec vitest run`: `Test Files  15 passed (15)` / `Tests  193 passed (193)`
- `pnpm --filter @tonightly/notify exec vitest run`: `Test Files  12 passed (12)` / `Tests  238 passed (238)`
- build of geo, huddle-engine, contracts: done
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/plans-nudges-pure.test.ts test/coverage.test.ts test/route-table.test.ts`: `Test Files  3 passed (3)` / `Tests  16 passed (16)`
- Throw-away attacks (deleted afterwards, not committed). Engine: `Tests  4 passed (4)`. Notify: `Tests  4 passed (4)`. Each test asserted the behaviour I found:
  - an invited friend is reminded and an out friend is not;
  - an organiser who has not voted is reminded too;
  - an older-flow plan with no places and no time answers gives `answer_time`;
  - a member who has voted but not pitched is in the older-flow hand-nudge list;
  - a friend who already had 3 capped messages still gets 2 reminder pushes;
  - notify lets an `invited` member through;
  - quiet hours that end exactly at the close: deferred, then dropped 1 s later;
  - a cutoff moved earlier is not seen, so the reminder still sends.

Not run: the database tests (contract and worker cases, and the notify SQL tests for `countPlanNudges`). They need Docker and Postgres on the server and do not count as run.

## Founder said

Nothing.
