# pf25-fix1: booking hand-offs, fix round 1

Status: finished

Model: sonnet. Effort: medium.

Branch: `claude/pf25-fix1-8utb4s` (the one this session was assigned). It starts from `origin/claude/tonightly-booking-migrations-s9ctvc` (381da4b6) and holds `origin/main` at 37f86d51. No merge conflicts.

The branch name does not follow the `cloud/tonightly-<task>` rule in CLAUDE.md. Please rename it when you merge.

Review answered: `.review/pf25-r1.md` (copied in).

## What changed

**Major 1, the venue's reply.** The desk page shows the last three replies on each booking and how each was read. A reply kept for the desk now writes one log row (`venue_reply_kept`). At the hard stop, if the last clear reply was a yes, the organiser reads "replied yes, but our desk did not confirm it in time" and not "didn't confirm".

**Major 2, put back.** A new column, `booking_handoffs.with_desk`, stays set after "Put back". The agent, the organiser's buttons and the screen all check it. It is cleared when the booking ends or is confirmed. The desk page says the booking stays with the desk.

**Major 3, voting again or another day.** Confirm and "Ask the organiser" work only while the plan is `locked` or `booking`, and only while the booking's time is still on the plan's date or inside its window. "Venue said no" still works.

**Major 4, failed to send.** Take-over is refused after the hard stop. Taking over a `send_failed` booking gives it a hard stop timer. That timer ends it, tells the organiser, and leaves the plan alone if a newer request is live.

**Major 5, old name.** After a change of organiser, agent bookings in `no_reply` and `send_failed` are flagged too.

**Minors taken.**
- 6: a request waiting for 9am goes under the new name, with nothing to tell the venue.
- 7: "Call them" is offered again while the desk has a question, and the desk can ask a new one. No yes or no answer: that is Nilay's decision.
- 8: a counter-offer the desk holds is sent to screens as `human_review`.
- 9: a venue's STOP while the desk holds the booking tells the organiser.
- 11: the order to deploy is **migration first, then API, then console**. Do not use "Take over" until the new API is live. Without the migration, the new API fails on booking reads.

**Migration.** Changed in place and renamed to `supabase/migrations/20261222210000_pf25_01_booking_handoffs.sql` (main's latest is 20261222190000). It has not been applied to any deployed database. A local database that ran the old file must be reset: the new column is not added to an existing table.

## Tests run

Only the files changed and those beside them, on a local database, with made-up data.

Failing before the fix: 15 new API tests (`Tests  15 failed | 15 passed (30)`; two of them then failed first on a test helper, and were rerun failing for the right reason: `Tests  2 failed | 28 skipped (30)`). The two desk page tests failed on the old page (`Tests  2 failed (2)`). The newer-request test failed with its guard taken out (`Tests  1 failed | 30 skipped (31)`).

API, the pf25, pb5, ps34-booking-trust, pt37, plans-handover, plans-move, plans-fork and two bookings-self files (before the last merge of main and before the one test added after):

```
Test Files  9 passed (9)
Tests  160 passed (160)
```

API after the last merge of main (pf25, pb5, plans-handover):

```
Test Files  3 passed (3)
Tests  65 passed (65)
```

Admin database tests (actions, rights):

```
Test Files  2 passed (2)
Tests  69 passed (69)
```

Admin unit and screen tests (all, with the new `bookings-desk.test.tsx`):

```
Test Files  11 passed (11)
Tests  97 passed (97)
```

Notify (templates, config-catalogue, plan-cap, api-written-types):

```
Test Files  4 passed (4)
Tests  88 passed (88)
```

Lint and type checks pass for `apps/api`, `apps/admin` and `services/notify`. The API type check was run again after the last merge. `turbo` could not start the package scripts in this container, so each package was run on its own.

Not run: the full suite, phone and web tests (no phone, web or contract file changed in this round), the admin browser tests, and no check of the desk page by eye.

## Done when

| Line | Met | Where |
| --- | --- | --- |
| Major 1 has a failing-then-passing test | Yes | `pf25-booking-handoffs.test.ts` "pf25 fix 1", `bookings-desk.test.tsx` |
| Major 2 | Yes | "pf25 fix 2", the three triggers |
| Major 3 | Yes | "pf25 fix 3" |
| Major 4 | Yes | "pf25 fix 4" |
| Major 5 | Yes | "pf25 fix 5" |
| Branch contains origin/main and merges cleanly | Yes | main at 37f86d51 |

## Known limits

- "A reply that reads as yes" means the last reply read as yes, probably yes or no. A reply read as unclear or another time does not count.
- The web still has no screen for the agent's request. The phone already shows "Call them" while it waits.
- A venue's words are dropped after 90 days; the desk page says so.

## What is left

- A second review round, on the fixes only.
- Merge, then deploy in the order above.
- Minors not fixed, for STATUS.md (not edited here):

> PF25 open minors: (10) a second request can start while the desk holds a failed one, and "Ask the organiser" on the old one then shows a raw database error; (12) a suspended or blocked member can be made the new organiser; (13) friends can read the desk's question in `booking_events.detail`. Waiting on Nilay: a yes or no answer to the desk's question (7).

- Line for STATUS.md:

> PF25 done: booking hand-offs, with fix round 1. Migration 20261222210000. Deploy: migration, then API, then console.
