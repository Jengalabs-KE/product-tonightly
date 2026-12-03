Round: 1
Findings: 10
Blockers: 0
Majors: 1

Part: plg3r, cancel and re-open on the group loop. Diff `ad6fffae...96ca10c2` (oracle/plg3r against main), judged against the
plg3r section of `plan/G3-PARTS.md` on oracle/g3split, `plan/12-group-loop-build-out.md` (1.3 T10 and T12, 2.5, 2.7) and
`.handover/plg3r-build.md`.

Earned check (decision 144 (6)): the hand-over has a self-check with a test named for each rule, the targeted tests and
lint and typecheck pasted with their count lines, and the known older failures named. One test in the part's definition
of done is missing: "re-open from a `booked` self-route plan returns the cancel text first and then opens the vote". The
builder's self-check restates that rule as "re-open from booked refuses". That is finding 1 (major).

What is right: cancel from open, `locked`, `booking` and `booked` ends `cancelled`, stops every pending timer of the plan
and its bookings, logs one `cancel` change, ends a self booking with its log row and returns the text, gives none for a
walk-in, sends nothing to a venue, and refuses an agent booking with "goes through the booking sheet" without changing
anything. Re-open from `locked` clears the lock reason and decided place, sets a future cutoff and new K1 and K2, keeps the
votes (D4 is the one line `KEEP_VOTES_ON_REOPEN`), and logs it. Shape D refuses. Older plans are unchanged. Notifications
use only `plan_cancelled` and `plan_reopened`, both already in the catalogue. No personal data, secrets, workflow changes
or vendor names in the diff.

1. [major] apps/api/src/modules/plans/close.ts:107 Re-open refuses from `booked`. The part says re-open (T10) "works from
   `locked` and from `booked`: from a `booked` self-route plan it first gives the organiser the cancel text for the table
   (2.5); with an agent booking it refuses until G8", and plan/12 T10 says "A confirmed table is cancelled first by the
   rule in 2.5". The build throws 409 "Cancel the booking first" for `booked`, and the test "refuses from booking and
   booked, and after cancelling the booking it works" (apps/api/test/contract/plans-cancel.test.ts:330) asserts the
   opposite of the part's fourth test, which is missing. The mobile booking screens that call `reopenPlan` on a booked
   group-loop plan now get a 409 (the builder names this). Fix: for `booked` with a self-route table, end it the way
   `closePlan` does (`changeBooking` to `cancelled_by_user`), return its `toSend` on the re-open response
   (`packages/contracts` reopen response gains `toSend`, as cancel did), then open the vote; keep the refusal from
   `booking` and the "booking sheet" refusal for an agent booking. Replace the test with the part's own: re-open from
   `booked` (self) returns the text and the plan is `voting`; with an agent booking it refuses and nothing changes.

2. [minor] apps/api/src/modules/plans/close.ts:150 "Keep or cancel?" is only a system line in the plan chat that every
   member reads. The part's notification table gives plg3r the in-app type `plan_keep_or_cancel` for the organiser. The
   orchestrator's message said to leave a new type out and write a TODO naming the part that adds it; there is no TODO,
   so nothing records that the organiser's Activity item is still owed. Fix: add a TODO at `askKeepOrCancel` naming
   plg3n1 (the type) and the part that writes it, or write `plan_keep_or_cancel` to the organiser once plg3n1 merges.

3. [minor] apps/api/src/modules/plans/close.ts:165 "Asked once" is keyed to the newest join time, so the question is
   never raised again when a friend comes back in and later goes out again (the situation is new, the question is not).
   A guest saying out (`guests/routes.ts`) and a member leaving (`removeMember`) never raise it either. The builder names
   all three. Fix: key the repeat on "someone was in since the last question" rather than on join time, and call
   `askKeepOrCancel` from the guest answer and leave paths (the guest file belongs to another part; hand it over).

4. [minor] apps/api/src/modules/plans/close.ts:91 Cancel leaves the plan's open `booking_desk_requests` rows (hold or
   change asks) as `open`. The desk queue G8 reads could still ask a venue to hold a table for a cancelled plan. The same
   is true after re-open. Fix: in `closePlan` (and `reopenLoop`) set the plan's `open` desk rows to `dropped`, with a
   test.

5. [minor] apps/api/src/modules/plans/close.ts:127 Re-open stops every pending timer of the plan, of any kind, as
   `replaced`, but `settleLoop` re-creates only K1 and K2 (and K4 on shape D). Timers other parts put on an open plan,
   such as K3 `plan_suggestions_close` (plg3t, set in `addLoopPitch`) and K9 `organiser_silent` (plg3h), would be dropped
   for good on re-open. Fix: on re-open stop only the lock-phase and booking timers, or have `scheduleLoopTimers` own
   every loop timer kind (as plg3t plans) and add a test that a K3 timer survives a re-open.

6. [minor] apps/api/src/modules/plans/close.ts:122 A re-open cutoff is capped at the table time, not before it. An asked
   deadline after the table, or the one-hour fallback close to the table, sets the cutoff at the table time, so K2 (the
   lock) falls after the night has started. The builder names this. Fix: cap the cutoff at the table time less the K2
   gap, and refuse when there is no room.

7. [minor] apps/api/src/modules/plans/close.ts:85 The cancel text is returned once, in the cancel response only, and the
   booking is already `cancelled_by_user`. No app screen shows `toSend` yet, and a lost response loses it, so the venue
   may never be told (a no-show risk, plan/12 2.7). This matches G4's own `cancelSelfBooking` on main. Fix: let the
   booking read (`planBooking`) give the text again for the last self booking a cancel ended, and hand the screen work to
   the app parts as the builder lists.

8. [minor] apps/api/src/modules/plans/routes.ts:368 "Cancel works the same from every live state" has one gap left:
   when the organiser leaves and nobody is left, `removeMember` still cancels a group-loop plan without ending a live
   self booking, logging a `cancel` change or giving the text. Pre-existing and outside the named handler; the builder
   names it. Fix: call `closePlan`'s group-loop path from there, or refuse the leave while a booking is live.

9. [low] apps/api/src/modules/bookings/self/routes.ts:34 Two files outside the part's file list: `export` added to
   `isSelfRoute` and `COLUMNS` in G4's file, and the `cancelPlan` response wired in `packages/contracts/src/routes.ts`.
   Both are small and named in the hand-over; G4's owner or the integrator still has to agree (D7).

10. [low] apps/api/src/modules/plans/close.ts:137 Re-open is logged as `plan_changes.what = 'lock'` because the check
    has no `reopen` value, so a reader filtering lock rows sees re-opens as locks. Fix: add `reopen` to the check in a
    later migration, or note the summary text as the way to tell them apart.

Tests: not run (database test); typecheck pass
Verdict: fix needed

## Test runs (this session)

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done. Then `pnpm --filter @tonightly/geo
  --filter @tonightly/huddle-engine build` (turbo could not start its child processes in this container).
- `timeout 900 pnpm --filter @tonightly/contracts --filter @tonightly/api typecheck`: pass (both `tsc --noEmit`
  finished with no error).
- `apps/api/test/contract/plans-cancel.test.ts`: **not run to a result.** A local database was started (the repo's own
  database-only start, every migration applied, `tonightly_api_test` built from it). Every test then stopped in the
  shared `signIn` helper (`otpStart` answered 400 "That value is not allowed.") before any plan code ran:
  `Test Files  1 failed (1)` / `Tests  17 failed (17)`. Main's own `test/auth/sign-in.test.ts` fails the same way here,
  so the cause is this container's database setup, not the change. The 15-minute test budget ran out before it was
  found. This is neither a pass nor a fail of the change.
- The builder ran this file on the server: `Test Files  8 passed (8)` / `Tests  115 passed (115)` for the brief's list,
  this file included (hand-over). I read all 17 tests closely instead. They test the real routes and check the database
  directly. None is weakened. The one wrong test is the re-open from `booked` one (finding 1).
- GitHub Actions: none run, none changed.
