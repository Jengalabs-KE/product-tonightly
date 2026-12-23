# pxsplit2-fix1: fixes from the first check of pxsplit2

Status: finished
Model: opus, effort medium
Branch: `claude/pxsplit2-fix1-evnx9n`, made from `oracle/pxsplit2` (acee9e1e7) with `main` (dfcf13d55) merged in. Round 1 of 2: needs its second check.

## Founder said

Nothing from Nilay in this session.

## What changed, by finding

1. **A guest is told the truth about the organiser, and never the name.** When the person who paid is gone, the guest's Square up answer now says yes or no: does the plan still have an organiser (`hasOrganiser`). Both guest pages use that, not the missing name. With an organiser whose name is kept off the link, the guest reads "ask the organiser to start a new one". This also closes the case of an organiser with no first name. The answer holds no name and no ID, and it is sent only when the payer is gone.
2. **The test that failed with main merged in.** It now expects the deleted person's part to stay in the bill, with no name and not under their old ID. Only the test changed.
3. **One clash no longer stops the whole night's deletions.** If the step that locks every due account meets a deadlock, it gives its locks back, waits 0.2 seconds and tries again, three times in all. Then it goes on one account at a time. The short wait is needed: without it the run could take the same lock back at once and use up its tries on one clash.
   - Someone who takes the deletion request back at the last moment still keeps their account, on the one-at-a-time path too. With that check taken out, its test fails.
4. **The head count notice follows who is picked for the split.** Night page, phone and calculator. The plan's own count (not set by hand) works as before.
5. **The merge conflict** in `squareup/routes.ts`: main's two lines kept.

No sum was changed.

## Tests

Failed first, on the old code:
- API: 5 (the hidden organiser, no organiser left, the one from finding 2, the two deadlock tests). A sixth failed only because it ran while the deadlock tests' leftovers were still there.
- Web: 4 (guest panel 2, night page 1, calculator 1). Phone: 1. Contracts: 1.
- The calculator and contracts tests were checked against the old code after the fix was written, by putting the old code back for one run.

Now:
- API (`pxbill-square-up`, `ps34-bill-split`, `pxleftshare`, `wiring2`, `route-table`), four runs in a row: `Test Files  5 passed (5)` `Tests  67 passed (67)`
- API (`pxbill-square-up` alone, for the timing), six runs in a row: `Tests  11 passed (11)`
- Web (`(guest)/_tests`, `night/_tests`, `square-up-guests`, `leave-bill`): `Test Files  40 passed (40)` `Tests  500 passed (500)`
- Phone (`features/night`), two runs in a row: `Test Files  9 passed (9)` `Tests  225 passed (225)`
- Contracts, all: `Test Files  27 passed (27)` `Tests  362 passed (362)`
- Database (001, 006, 012, pf37a, pt3a, pxleftshare), with the new migration: `Files=6, Tests=2111` `Result: PASS`
- Type check of contracts, api, web and mobile: exit 0. Lint of the changed files: exit 0.

Seen on the way:
- Two phone tests outside this change failed once each and passed in every other run: "a 90 minute trip says Leave now" and "the morning-after stars".
- Two photo tests in `wiring2` failed once, on a test database used for many runs. They passed in the seven runs after that. The likely cause is a full queue of photos to delete, not proved.

## Done when

- Finding 1, never "no organiser" when there is one, and the name stays hidden: yes, tested on the database with an "I decide" plan and on the guest panel.
- Finding 2: yes.
- Findings 3 to 5: yes.
- `origin/main` merged in: yes. Main had not moved when this finished.
- A failing test for each finding: yes. For the calculator and contracts tests this was checked afterwards, as said above.

Existing tests changed: finding 2's expected lines; the "no organiser" test also checks `hasOrganiser: false`; the guest panel tests no longer pass `hasOrganiser` as a separate setting.

## For the landing

- The migration `20261224020700_pxsplit2_01_deletion_lock_order.sql` was changed in place, as it has not landed. **Its number is given at landing.** A database that already ran the earlier version (a test one) needs a rebuild.
- Put the API out before the web. Until the API is out, a guest on a plan with no organiser is still told to ask the organiser, as on main today.
- Line for `STATUS.md`: "pxsplit2: the bill split notice counts guests a member can't see, says when a head count was set by hand or an amount may be too high, and says so when a plan has no organiser left (never when the organiser only keeps their name off the link); the nightly deletion, reminders and new bills lock in one order, and one clash no longer stops the night's deletions. New migration, number given at landing."

## Known limits

- On the one-at-a-time path, an account that meets yet another clash stays for the next night and is logged, as before this branch.
- With a head count set by hand, taking a person out of the split adds them to the number missing, and the page also names them as not in the split.
- A head count set by hand that is lower than the people really coming still hides a missing guest.
- Not run: the full suites, the web build, a real browser, a real phone.

## What is left

- The second check. Nilay's two choices in `.handover/pxsplit2-p1.md` are still open.
