Round: 2
Findings: 3
Blockers: 0
Majors: 1
1. [major] apps/api/src/modules/plans/timers.ts:57 K3 ("friends stop suggesting") still counts from `created_at`: `clockPlan` builds the cutoff from `row.createdAt` and `suggestionsCloseAt` passes `row.createdAt` to `k3SuggestionsClose`, and `pitches/routes.ts:123` refuses a friend's suggestion with 409 "Suggestions are closed" once that time has passed. So the round 1 case ("Saturday is off, let's do tonight": an open Plan made on an earlier day, moved in the afternoon to this evening) still gets a past K3 (11:30 today in Nairobi, from the "made a day ahead" 12:00 rule). The card now shows a cutoff hours ahead, yet every friend who tries to add a place is told suggestions are closed. Hits open-vote Plans and Simple Plans with "Suggest another" on. The fix hand-over lists this as a known limit ("nothing is scheduled from K3"), but K3 is not a timer: it gates a live route. Suggested fix: one helper for "when the loop started" (`max(created_at, settings.moved_at)`), used by `loadLoop` and by `clockPlan`/`suggestionsCloseAt` in `timers.ts`; add a test that moves an open-vote Plan made yesterday to this evening and expects a friend's `createPitch` to succeed.
2. [low] apps/api/src/modules/plans/loop.ts:144 The comment says only the cutoff reads the new `createdAt`. The engine's K4 (`k4RsvpBy`, shape D "RSVP by") reads it too, so a move also resets K4 from `moved_at`. That is the right result (a shape D Plan moved to tonight now gets a future RSVP-by, as K4 falls back to K1 inside 2 days), but the comment and the fix hand-over say otherwise. Suggested fix: say "K1, and K4 for shape D" in the comment.
3. [low] apps/api/src/modules/plans/move.ts:68 A table booked before the window's start (negative offset), or one whose offset does not fit the new window, jumps to the new window's start rather than keeping its place or the nearest time that fits. The venue text shows the new time, so nothing moves silently. Suggested fix: none needed now; if wanted, clamp to the last quarter hour inside the new window instead of its start.
Tests: (running)
Verdict: fix needed

## Round 1 major (finding 1): fixed for K1 and K2
- `move.ts:174-180` stores `settings.moved_at` as an ISO time in UTC (`Z`), from the database clock (the same `now()` the timers use). `jsonb_set` on `settings - 'custom_deadline'` keeps every other key; the column is `not null` and the `plans_settings_shape` check does not limit extra keys.
- `loop.ts:47-50` reads it defensively: a missing, non-string or unparseable value gives 0, so `max(created_at, 0)` is the old behaviour. A client cannot write `moved_at`: `settingsIn` (`read.ts:28`) copies only the contract's keys, and `settingsOut` never returns it.
- Later writers keep it: `updatePlan` merges with `settingsIn`, the vote extension uses `settings || '{"custom_deadline": true}'`, and `privateVotingForBigGroups` uses `||`. A fork does not copy it (`fork.ts:80`).
- A second move overwrites `moved_at` with the later time: K1 counts from the latest move. Right.
- `custom_deadline`: the move drops it, so K1 is worked out afresh; an organiser's cutoff set after the move is used as before (`cutoffOverride`).
- Locked and shape D Plans: `settleLoop` writes `deadline` (unused once locked) and `rsvp_by` (shape D, now from `moved_at`; see finding 2). K13 and K22 follow the table time, not `created_at`.
- Attacks re-run by reading the engine (`ktable.ts:150`): made 3 days ago and moved at 15:39 to 18:39 the same day gives `made.day == table.day`, so the cutoff is `min(table - 2h30, moved + 2h)` floored at `moved + 20 min`, in the future. Moved late at night to just after midnight: the "made a day ahead" rule gives a past time, but the `moved + 20 min` floor keeps it in the future. Moved to a later day: the same as a Plan made on the day of the move.
- Scope: in `loop.ts` only the K1 input changed (`createdAt`), plus the reader. `sharedAt` (K5 early agreement) is left on `created_at`, which fits: the votes stay across a move.

## Minor 3 (table keeps its offset): fixed
- `newSlot` (`move.ts:64`) keeps `old slot - old window start` when it is positive and fits before the new end; otherwise the new start. The same `slot` is used in the text (`move.ts:157`) and in `changeBooking` (`move.ts:166-168`), so the venue is asked for exactly the time that is written. Tested with a table one hour after the start and with an offset that does not fit.
- A window over midnight works: the sum is in milliseconds, and the slot is always inside `[start, end)`, so plan and booking stay on the same night.

## Minor 7 (slot limits): fixed
- The limits match `recordSelfBooking` (2 hours ago to 90 days ahead) and are checked before any write on all three calls (no `venueSaid`, "yes" and "no"); the test snapshots the whole Plan before and after. Nothing changes without `venueSaid: "yes"`.

## Rules
- No secrets, personal data, hard-coded paths, workflow files or `main` changes in the fix diff.
