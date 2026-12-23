# pwfix-phonebooking

Status: finished
Model and effort: opus, medium
Branch: claude/pwfix-phonebooking-i6bvkl, from origin/oracle/stack-1224d with origin/claude/pwfix-phoneoffline-n84jbx merged in first

## What changed (apps/mobile only, no server or database change)

The phone now uses the booking routes the web uses (`features/plan/data/serverBookings.ts`), in every build.

- M2: a table booked on the web shows on the phone, to the organiser and to friends: place, booked time, head
  count and who booked it. A table asked for on the web shows "Did they say yes?" to the organiser. A table
  outside the organiser's limits shows an OK button. If the plan has a table and the phone can't read it, the
  phone says so and never offers a second booking.
- M3: "They said yes" and "They said no" are saved on the server. The plan becomes "Booked" for everyone.
  The words "only on this phone" are gone. Cancelling shows the words to send the venue.
- M4: when the runner-up says yes, the phone moves the plan to that place first (the server's "Pick another",
  which tells the friends), then saves the table. Asking the runner-up, or a no from them, moves nothing.
  If the server would refuse the table, the plan does not move.
- Also changed: in a plan, the first time offered is now the plan's own start (walk minor 23). Before it was
  8:00pm. Now that bookings reach the server, a wrong default would tell friends that the time changed.
- The runner-up is not offered on plans made before the group vote: the server can't change their place.
  A quick re-vote still works there.

## Tests

New file `features/plan/__tests__/bookingServer.test.tsx`. Before the fix: `Tests  12 failed (12)`. Now all pass.
One old test was removed: it checked the "only on this phone" words. One old test now expects 7:30pm, not 8:00pm.

After the fix, in apps/mobile:

    features/plan                          Test Files  13 passed (13)   Tests  185 passed | 2 skipped (187)
    features/night                         Test Files  9 passed (9)     Tests  224 passed (224)
    shell (3 files named, see below)       Test Files  3 passed (3)     Tests  27 passed (27)
    ask, thing, afterSaveMount (5 files)   Test Files  5 passed (5)     Tests  68 passed (68)

The shell files are made-up-gate, rootStack and shell-walk. The last line is the other files that use the plan test helper.
Type checks (`tsc --noEmit`, `tsc -p tsconfig.node.json`): no errors. `eslint src/features/plan`: no errors.
Not run: the full suite, API and database tests, CI, a browser walk, a real phone.

## Done when

- Fix M2, M3 and M4, the phone reads and writes bookings on the server: done.
- Place, booked time, head count, who booked: done (see the first limit).
- A yes stays and everyone sees it: done.
- Booking the runner-up changes the place for everyone and friends are told: done. The telling is the server's
  own; the tests here use a made-up server that follows its rules, not the real API.
- A test that failed first for each: done.
- Tests of changed files and neighbours, type checks: done.

## Known limits

- "Booked by" names the plan's organiser. The server does not send who recorded the table, so after the plan is
  handed over it names the new organiser. Fixing it needs a small API change.
- Notes typed for the venue go in the message, but the server does not keep them.
- "Another time" from a venue still has no button on the phone (yes, no and cancel only), as before.
- If the phone loses its connection halfway through saving a runner-up's no, the table stays "asked". A later
  yes on it saves the table but does not move the plan's place.
- Friends with the page open see a change within 15 seconds.

## What is left

- Walk pages 3, 7 and 8 again with the real API.
- M1 and M5 to M10 of the walk are not part of this task.
