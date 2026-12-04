Check: 1
Fixed: 3
Still open: 0
1. [major] fixed services/notify/test/db/plan-cap.test.ts:34-47, :103, :112, :120, :127, :133. `earlier()` now gives a `suppressed` row a reason the table allows (`:44`, check `notifications_suppressed_has_reason`), and puts each earlier row on its own earlier day (`:42`, DAYS), so no day holds three. Each held case asserts the cap's text: friend "already 2/3 messages about this plan" (`:70`, `:78`, `:99`), organiser "already 5 messages about this plan for the organiser" (`:109`, `:117`, `:124`). The organiser's fifth goes out and the sixth is held (`:103`). The first reply is the fifth (`:120`), and without it a slot is still free (`:127`), so the reply is what fills it. The lifecycle check that could not fail is gone, and its comment no longer claims a drain (apps/api/test/contract/plans-lifecycle.test.ts:333-343); the type check (U2 guard) stays.
2. [major] fixed services/notify/src/producers.ts:85, :90, :102-110. A plan no longer gets "2 hours before": that reminder is for parties only (`:85`). Leave-now is queued only for a person with no live day-before row (not `suppressed`/`failed`) for the same plan and start time; the real key and its "dry:" copy are both checked (`:104-108`). Parties are unchanged (day before, 3 hours before). Tests: test/db/dry-run-api.test.ts:37-44 (the week sends 3: opening soon, the day-before reminder, the review nudge) and :50 (same-day plan: only "Time to go"); test/db/producers.test.ts:64 (made ahead: day-before only) and :97 (same-day plan gets leave-now; a person with a day-before row does not; a person who joined after it does; a Maybe gets none).
3. [major] fixed services/notify/src/policy.ts:137, :253. `NEVER_HELD_BY_DAY` holds exactly `plan_table_lost`, `plan_helper_request`, `plan_repick_answer` and `plan_checkin`. It is read in one place: the 3-a-day plan limit. The cap, quiet hours, the per-type limit and type switches are unchanged. Tests: test/plan-cap.test.ts:166 (todayCapped 3: the four go out for a friend and the organiser; a place change and a counter-offer are still held, "already 3 plan messages today"); test/db/plan-cap.test.ts:133 (three sent today: the lost table goes out to both; the next place change is held, "already 4 plan messages today"); test/policy.test.ts:423 (property: only the four may pass 3 a day outside today's Plan).
Tests: pending (see "What ran")

## Checked and fine

- No person goes without a reminder, and nobody gets two, for one start time:
  - same-day plan: no day-before row exists, so leave-now is queued;
  - joined after the day-before reminder: no row for them, so leave-now (producers.test.ts:97, Grace);
  - day-before row `suppressed` (quiet hours, stale, cap) or `failed`: leave-now is queued;
  - a person with a sent day-before reminder gets no leave-now.
- Dry runs: the "dry:" key exists only inside the rolled-back dry-run transaction (src/dry-run.ts:60-77), so a dry row can never block a real leave-now.
- Plan time moved: the key carries the start time, so after a move a person may get leave-now for the new time on top of the day-before reminder for the old time. That reminder carries the right time, and the cap still applies to it. Not a defect.
- Cap cases are decided by the cap. If the exemption were removed, `:133` would fail. If the organiser's cap were 6, `:103` would fail. If the first reply did not count, `:120` would fail.
- Tests changed beyond the majors: the removed "not failed" lifecycle check (asked for); the dry-run counts 5 to 3 (asked for); producers.test.ts "a Plan that moves" (`:70`) and the booking-slot case (`:85`) move from "soon" to leave-now times, and still prove the stale old row and the new start. The old "first reply counts" case was replaced by two stronger ones (`:120`, `:127`). Nothing else was loosened.

## Note (not counted, minor)

- apps/mobile/src/features/night/logic/reminders.ts:8-12, :20. The Reminders view says it copies notify's rules, and it still lists "2 hours before" and "leave now" for every plan. After fix1b, notify sends a plan made ahead only the day-before reminder. The screen can show reminders that never come. Fix later: mirror the one-reminder rule there.

## What ran

(to be filled in after the test run)
