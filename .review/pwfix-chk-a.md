# pwfix-chk-a: one check of two fixes (money)

| Fix | Blockers | Majors | Minors | Verdict |
| --- | --- | --- | --- | --- |
| pwfix-squareup (`98b1dfe`) | 0 | 0 | 2 | Ready to land |
| pwfix-history (`2d19649`) | 0 | 0 | 3 | Ready to land |

Tests: pass

Both were merged on this machine with `origin/main` at `d08d160`. No conflicts. The merge was not pushed. Nothing was fixed here.

## pwfix-squareup

Blockers: 0, Majors: 0, Minors: 2

### Are the majors closed?

**M1, "Your share is ready" opened the wrong page: closed.**
- The notice and its reminder now open the page that reads the shared split. A friend sees "You pay Wanjiru", their own KSh 2,501 of a KSh 10,003 bill, Wanjiru's number and "I've paid". Wanjiru paid the bill; the organiser is not named as the person to pay.
- An organiser who did not pay the bill sees the same as any other friend.
- The old calculator is gone and nothing links to it. On the built web app an old link goes on to the right page (307, then 200). A wrong plan id ends at "not found" (404).
- **One thing to know:** the big box shows only the reader's own part and who to pay. Lower down, "Who pays what" still lists every person and amount. That was there before, and the screen list asks for "each share" (`docs/product/11`, screen 34). It is not counted as a fault. If Nilay wants other people's amounts hidden, that is a new decision.

**M3, a wrong custom amount removed the boxes: closed, on web and phone.**
- The message shows, every box stays with what was typed, and the person can go on typing. No shares show and the split cannot be shared until the sums are right. The same holds for 12.5, for letters and for an emptied bill.

### Minors

1. `apps/web/app/(consumer)/night/_night/NightView.tsx:218`. **Old, not from this fix.** The night page's Square up card still says "Everyone pays <organiser>", also when another friend paid the bill. One tap later the right name shows. Fix: "Everyone pays the person who paid the bill".
2. `apps/web/package.json:22`, `apps/web/next.config.ts:40`. The web app no longer uses `@tonightly/payments`, but still lists it. No effect on people. Take it out the next time the lock file changes.

## pwfix-history

Blockers: 0, Majors: 0, Minors: 3

### Are the majors closed?

**M3, a place's history did not say who or why: closed.** Walked in the real console in a browser, as a curator with made-up places:

| Done | First line of History after it |
| --- | --- |
| Hidden, "Closed for works" | Hidden: Closed for works, Rehema, with the time |
| Shown again, "Open again" | Shown again: Open again, Rehema |
| Removed, "Not a real venue" | Removed: Not a real venue, Rehema. The earlier lines are still there. |

- Reports, appeals, takedowns, merges and splits are listed too (database tests).
- Only curator, ops and founder can read it. Members, moderators and suspended staff get nothing, signed-out people have no access, and the second step is asked for when it is switched on.
- It stays quick: 128 ms with 200,000 made-up lines in the activity log, some with odd ids.

**M4, a moved event looked finished: closed.** In the same console an event of 17 Dec, 20:00 to 02:00, got only a new start, 23 Jan 20:00. The end moved to 24 Jan 02:00. The public page says "finished" only when the end has passed, so it no longer does. An end before the start is refused in plain words and nothing changes. Events over several days, and a move across a clock change, keep their length.

The event edit function was compared line by line with the one it replaces. Only the new end lines differ.

### Minors

1. `supabase/migrations/20261224050000_pwfix_history_01_event_end_and_place_trail.sql`, the takedown part. A place added to a takedown request that is already hidden is hidden at once. Its history says "Hidden (takedown request): no reason given", although the request has a reason. Who and when are right. Fix: use the request's own reason when the line has none.
2. Same file, the end check. An end equal to the start is accepted, so the event reads as finished the moment it starts. Fix: refuse it too, or save no end.
3. `supabase/migrations/20261212380000_pdven_hours_publish.sql:86`. **Old, not from this fix.** Approving an event from the queue does not compare its end with its start. A curator who changes only the start there can still publish an event that looks finished. Read in the code, not tried.

Known and not counted: an "update" line still sits beside each hide (N16 of the walk). Events saved the wrong way round before this fix stay wrong until someone gives a new end.

## Tests

All on the merge of both fixes with main.

- Web (night, plan, activity, feedback, guest pages, `pf27`, `next-config`, `budget`, `lazy-client`): `Test Files  72 passed (72)` `Tests  1255 passed (1255)`
- Phone (night, activity, `phone-links`): `Test Files  11 passed (11)` `Tests  237 passed (237)`
- Console pages (`place-history`, `venue-tag`, `contract`, `lib`): `Test Files  4 passed (4)` `Tests  36 passed (36)`
- Console on the database (`pwfix-history`, `actions`, `review-fixes`, `queue`, `rights`): `Test Files  5 passed (5)` `Tests  128 passed (128)`
- Rights on every table and view (`001_coverage_test.sql`), after all 149 database steps ran from zero: `Files=1, Tests=1913` `Result: PASS`
- Bill split on the API (`pxbill-square-up`, `ps34-bill-split`, `pxleftshare`): `Test Files  3 passed (3)` `Tests  21 passed (21)`
- Own database checks (removed again): `Tests  6 passed (6)`
- Type checks, web, phone and console: 0 errors. Lint of the changed folders: clean.
- First screens: `First screens: 62 measured, 0 over 300.0 KB`. The `/me` page that failed in the fix's own hand-over passes on main now.

**The new Square up tests catch the fault.** With the old code put back: web `Tests  7 failed | 24 passed (31)`, phone `Tests  1 failed | 99 passed (100)`. This was not repeated for the history tests.

## Not checked

- The Square up page in a real browser with a signed-in person. The tests drive the real page against a stand-in for the API.
- A real phone.
- The public event page in a browser after a move. Its rule was read and the saved times checked.
- The console with the API on. The walk's B1 (most staff actions answer "Unknown action.") is still open there.
- The full test suites.

## For the orchestrator

- The new database step must be applied wherever the console runs, **before** the new console code. Without it every place page in the console fails to open (`apps/admin/src/server/data.ts:22`).
