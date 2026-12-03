Round: 1
Findings: 11
Blockers: 0
Majors: 0

Part: plg3t, timers that close or flag a plan (K3, K4, K13, K22). Diff `ad6fffae...95a8dc10` on `oracle/plg3t`.
Judged against `plan/G3-PARTS.md` section 2 on `oracle/g3split`, `plan/12-group-loop-build-out.md` 1.6 and T17, and `.handover/plg3t-build.md`.

## Was round 1 earned (decision 144 (6))

Yes. The hand-over has a definition of done mapped to a named test for each edge case (K13 not on an open plan, 6pm for an 8pm table, locked inside 2 hours, K22 after the version was bumped, the unanswered self booking, K4 once and no state change, K3 friend refused and organiser accepted, re-pick and time change, nothing left pending). It pastes the count lines of the targeted run (4 files, 73 tests) and of the whole API suite (342 passed, 4 failed, with the reason for each), and says lint and typecheck passed. It names what did not run (the turbo command) and why. It has a self-check against the brief.

## What the change does

It does what the part's goal says: K4, K13 and K22 have worker handlers, every loop timer kind has a handler, K13 and K22 are set at the lock and on every settle, K3 refuses a friend's suggestion after the close time and lets the organiser and co-organiser add. Nothing extra, apart from finding 3.

## Findings

1. [minor] `apps/api/src/modules/plans/timers.ts:182` K22 expires only self bookings with `awaiting_approval is null`. A self booking that is still waiting for the organiser's OK (state `handed_off`, `awaiting_approval` set, outside the standing approval) stays live on an expired plan for ever: it keeps the label "Waiting for your OK" and holds the plan's one live attempt. plan/12 T17 says an unanswered self-route attempt becomes `expired`. Suggested fix: expire these too (clear `awaiting_approval` and `approval_reasons` in the same `changeBooking` call, stop any self checks), and add a test with a booking outside the standing approval.

2. [minor] `apps/api/src/modules/plans/timers.ts:186` (through `apps/api/src/modules/bookings/self/routes.ts:143`) The booking-log row for the K22 expiry is written with `cause = 'user'`, but a timer did it. `booking_events` is the append-only audit trail and its check allows `'timer'`. Anyone reading the log sees the organiser expiring their own booking. The builder named this. Suggested fix: let `changeBooking` take the cause (G4's file, with its owner's or the integrator's OK, decision D7) and pass `'timer'` here; assert `cause = 'timer'` in the K22 test.

3. [minor] `apps/api/src/modules/bookings/self/routes.ts:166` The part's file list says `bookings/self/routes.ts` "is not edited"; the build exports `stopSelfChecks` from it. The change is one word and safe, but it touches G4's file and sits beside plg3i's change to the same file. Suggested fix: record the D7 agreement for the export, or inline the one `update public.job_timers ... kind = 'booking_selfcheck'` statement in `timers.ts` and leave G4's file alone.

4. [minor] `apps/api/src/modules/plans/timers.ts:84-99` A plan that falls back from `booked` to `locked` after the K13 time gets no walk-in offer. Example: a confirmed table for 8pm; at 6pm K13 fires and does nothing (`booked`); at 7pm the organiser cancels the table (`bookings/self/routes.ts:337` moves the plan to `locked`). Nothing re-arms K13, so the group gets no walk-in places with an hour to go (plan/12 section 4 row 21, "No table when the time is near"). The comment at `timers.ts:85-87` covers only a fall-back before K13 is due. The builder named this as a known limit. plg3x2 covers T25 (venue loses the table) but not the organiser's own cancel. Suggested fix: when a plan moves back to `locked` inside 2 hours of the table, arm K13 at once (call `scheduleNightTimers` from that path, with D7 agreement, or from plg3r or plg3x2's shared close code), and add a test.

5. [minor] `apps/api/src/modules/ask/suggest.ts:118` (outside this part's files) K3 can be got round. Any member can tap Tilly's picks or "More ideas" (`tillyPicks` in `ask/routes.ts`) after K3, and up to 3 new places join the list, also in Simple mode where friends cannot suggest. `savePicks` checks only that the plan is open. Suggested fix: for a caller who is not the organiser or co-organiser, refuse after `suggestionsCloseAt(row)` in `savePicks`; or record a decision that the concierge is exempt from K3. Send this to the orchestrator: the file is not plg3t's.

6. [minor] `apps/api/src/modules/plans/timers.ts:117-121` `alreadySent` reads `public.notifications` by `type` and `payload ->> 'planId'`. No index covers it, so every K4 and K13 firing scans the whole notifications table, which grows with every user. Suggested fix: write a `dedupe_key` (for example `plan_walk_in:<planId>`) and `on conflict do nothing`; the unique index `notifications_dedupe_idx (user_id, dedupe_key)` already exists. The plan row lock already prevents a race, so this is about cost.

7. [minor] Cross-part, for plg3n1 (`services/notify/src/catalogue.ts:107` on `oracle/plg3n1`): the catalogue gives `plan_rsvp_prompt` live states `["locked"]` only. A shape D plan with a hold or a table at K4 (status `booking` or `booked`, as in plan/12's worked example 2, "Amina taps hold at once") gets its K4 row written by this part, then notify drops it as stale. That is the main case for "Give the place the final number". G3-PARTS's type table says `DECIDED`. Nothing to change in plg3t; fix the live states in plg3n1.

8. [low] `apps/api/src/modules/plans/loop.ts:253` The part spec says `lockLoop` calls `scheduleLoopTimers`; it calls `scheduleNightTimers`. The effect is the same today. Note for plg3s1: this call reads the table time from the row loaded before the lock. When plg3s1 makes `lockLoop` store the winning slot as the agreed window, it must do that before this line (or pass the slot time), or K13 and K22 will follow the old window start.

9. [low] `plan/G3-PARTS.md` (on `oracle/g3split`), section 2 "Notifications" and plg3n1's type table, names `plan_walkin_offer`. The code and plg3n1's catalogue both use `plan_walk_in`. The code is right; fix the plan's table.

10. [low] `apps/api/test/worker/worker.test.ts:106` The new test asserts `TIMER_JOBS.booking_selfcheck` is undefined. That pins a known gap (G4's self check has no handler, so it stays pending) as expected behaviour, and the test will fail when G4 adds the handler. Suggested fix: drop that line, or turn it into a TODO that names G4.

11. [low] Process, from the build hand-over: the build ran on Sonnet, but `CLAUDE.md` rule 4 says Opus for feature builds. One file edit used a `python3 -` shell heredoc against the brief (the builder said so). The lean turbo command could not start on the server ("Exec format error"); lint, typecheck and vitest ran directly in `apps/api` instead. No change to the code is needed.

## Checked and fine

- K13 is due at 6:00pm for an 8:00pm table, does nothing on an open, `booked`, `happened` or `cancelled` plan, fires from `locked` and `booking`, and fires at the lock when the lock comes inside 2 hours (due now, not skipped).
- K22 ignores `expected_version` on purpose and reads the plan again, so booking steps that bumped `state_version` do not make it stale. It moves `locked`, `booking` and `booked` to `expired` with the version bumped once, stops every loop timer, stops the self checks and writes one booking-log row per expired booking.
- A timer that fires too early (table moved later) re-arms the right one instead of acting.
- K3 uses the engine's `k3SuggestionsClose` with the same clock fields as `loadLoop`; the organiser and co-organiser are exempt; a shape D plan (no cutoff) has no K3.
- No personal data: notification payloads carry only `planId`; fixtures use made-up names from `signIn` and `seedPlaces`.
- No secrets, no hard-coded paths, no workflow files, no vendor name in code or comments.

## Tests run in this review

Local PostgreSQL 16 in this session, PostGIS 3.4 (Ubuntu), pgvector 0.8.7 (PGDG package files), stand-ins for `auth`, `realtime` and `vault`, all 48 migrations applied. Kept outside the repo. Run from `apps/api` with `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/tonightly_api_test TEST_DB_REUSE=1`, each wrapped in `timeout 900`:

- `pnpm exec vitest run test/contract/plans-timers.test.ts`: "Test Files  1 passed (1)", "Tests  18 passed (18)".
- `pnpm exec vitest run test/contract/plans-lifecycle.test.ts`: "Test Files  1 passed (1)", "Tests  17 passed (17)".
- `pnpm exec vitest run test/worker/worker.test.ts`: "Test Files  1 passed (1)", "Tests  16 passed (16)".
- Also run, because K22 uses G4's booking code: `pnpm exec vitest run test/contract/bookings-self.test.ts`: "Test Files  1 passed (1)", "Tests  22 passed (22)".
- `pnpm --filter @tonightly/api typecheck` (after building `@tonightly/huddle-engine` and `@tonightly/geo`): pass, no errors.
- `pnpm run lint` in `apps/api`: pass, no output.

Not run: the full suite (the brief says never), and any CI.

Tests: pass
Verdict: minors only
