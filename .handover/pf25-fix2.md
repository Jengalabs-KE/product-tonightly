# pf25-fix2: booking hand-offs, second fix

Status: finished

Model: sonnet. Effort: medium.

Branch: `claude/booking-confirmation-validation-zi5gg5` (the one this session was assigned). It starts from `origin/claude/pf25-fix1-8utb4s` and holds the current `origin/main`. No merge conflicts. The branch name does not follow the `cloud/tonightly-<task>` rule in CLAUDE.md: please rename it when you merge.

Review answered: `.review/pf25-c1.md` (copied in).

## What changed

**Major 1, asking the organiser first.** "Ask the organiser" now adds the hard stop too. A booking gets one only if it has none.

**Major 2, the plan moved.** A new column, `bookings.plan_asked`, keeps the plan's decided pitch, day and time window. It is written when the booking is made, and again when a draft is sent (the organiser's tap). Confirm and "Ask the organiser" are refused if the plan now says something else. The booking's venue is not compared. "Venue said no" still works.

**Minor 3.** Closed by major 2: a request for a day other than the plan's can be confirmed while the plan stays put.

**Minor 4.** A request that failed to send (no message counted) now goes under the new organiser's name, with no flag and no plan line, unless the desk has it.

**Minor 5.** A request the desk has is never treated as unsent: it keeps the old name and is flagged. The desk page shows the name the table is under.

**Minor 6.** A venue reply kept for the desk raises the booking's version, so an open desk page asks for a reload.

**Tests changed.** The old "moved to another day" test expects the new message. The old "send failed: the same" name-change test now has the desk take the booking before the organiser leaves; without the desk the request is now renamed (minor 4).

**Migration.** `20261222210000_pf25_01_booking_handoffs.sql`, edited in place; it is not on main and its number is unique. A local database that ran the old file should be reset.

**STATUS.md.** Entry added, with the deploy order: migration, then API, then console.

## Tests run

Only the files changed and those beside them, on a local database, with made-up data.

Failing before the fix (new tests, old code and old migration):

```
API pf25:      Test Files  1 failed (1)   Tests  8 failed | 30 passed (38)
admin screen:  Test Files  1 failed (1)   Tests  1 failed | 2 passed (3)
```

After, API (pf25, pb5, ps34-booking-trust, pt37, plans-handover, plans-move, plans-fork, two bookings-self files):

```
Test Files  9 passed (9)
Tests  168 passed (168)
```

Admin unit and screens:

```
Test Files  11 passed (11)
Tests  98 passed (98)
```

Admin database:

```
Test Files  8 passed (8)
Tests  152 passed (152)
```

Type checks pass for `apps/api` and `apps/admin`. Lint passes for the changed API and admin files.

Not run: the full suite; web, phone, notify and contracts tests (none of their files changed); admin browser tests; no screen checked by eye.

## Done when

| Line | Met | Where |
| --- | --- | --- |
| Major 1 fixed, with a test that failed before | Yes | "pf25 check 1" |
| Major 2 fixed, with a test that failed before | Yes | "pf25 check 2" (another place, another time the same day) |
| Minors 3 to 6 | Yes | "pf25 check 2", "pf25 check, small fixes", `bookings-desk.test.tsx` |
| Migration edited in place, number unique | Yes | see above |
| Deploy-order line in STATUS.md | Yes | top entry |

## Known limits

- A booking made before the migration records what its plan says when the migration runs. A move made before that is not seen.
- Any change to the plan's pick, day or window blocks the desk, even a small one. "Venue said no" then closes the booking.
- The guard is on the desk's actions only. The booking agent's own path when a venue says yes was not changed or checked.
- The desk page does not say in advance that the plan changed; the desk learns it when the button is refused.
- "Failed to send" counts as unsent only when no message is counted on the booking.

## What is left

- A check of these changes only.
- Merge, then deploy: migration, API, console.
- Open minors from earlier rounds: 10, 12, 13. Waiting on Nilay: 7 (yes or no answer to the desk's question).
