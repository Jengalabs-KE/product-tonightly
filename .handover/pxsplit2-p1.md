# pxsplit2-p1: the bill split notice counts guests a member cannot see

Status: finished
Model: opus (Opus 5.6), effort medium
Branch: `oracle/pxsplit2-p1-a1`. Not reviewed yet.

## Founder said

Nothing from Nilay. The orchestrator wrote once: commit now, commit after every item, landings go first. Done.

## What changed, by item

None of the items was already right on main.

1. **Guests a member cannot see by name are counted, never named** (night Square up, web and phone). "Guests Akinyi, Baraka and 1 more person aren't in this split." A member who said maybe sees no names, and now reads "2 more people aren't in this split."
2. **A head count set by hand.** A member's calculator now says "8 more people aren't in this split. The head count was set to 12 by hand. The shares here may be too high until their part is off the bill." The night page and the phone say the first two sentences too.
3. **The organiser paid.** The notice adds "The amount here may be too high until then", after "ask Wanjiru to share the split".
4. **The organiser who paid deleted the account.** Members (web and phone), guests and the calculator now read "This plan has no organiser any more, so we can't name who to settle with." With a guest on the bill, members also read that guests can't be added to a new one and to settle with them directly. Nobody is sent to an organiser who is gone.
5. **One lock order.** The nightly deletion now locks every due account first, by ID. A reminder locks the person's account before the bill. Starting a bill already did it in this order. Tested with both at once, and in 12 rounds of the deletion, two reminders and a new bill together: every account went and nothing answered "Busy".
   - The same step closes one more fault: someone who took the deletion request back while the run was waiting for their account was still deleted. Now they keep it.

The words are in one new file, `packages/contracts/src/split-words.ts`, used by web and phone. The two copies of the notice are gone. The sums did not change, so amounts stay in whole cents as before.

## Tests

Failed first, on the old code: API 4, web 9, phone 6.

Now:
- API (`pxbill-square-up`, `ps34-bill-split`, `wiring2`, `consent-save-race`): `Test Files  4 passed (4)` `Tests  60 passed (60)`
- Web (`night`, `(guest)`, `consumer/plan`): `Test Files  63 passed (63)` `Tests  1130 passed (1130)`
- Phone (`features/night`): `Test Files  9 passed (9)` `Tests  221 passed (221)`
- Contracts, all: `Test Files  26 passed (26)` `Tests  357 passed (357)`
- Database (001, 006, 012, pf37a, pt3a), with the new migration: `Files=5, Tests=2086` `Result: PASS`
- Type check and lint of contracts, api, web and mobile: `Tasks: 10 successful, 10 total` each

## Done when

- Each item has a test that failed first and passes now: yes, all five.
- No existing test was weakened: yes. The changed ones are listed next.
- What was not reached and Nilay's choices are listed: yes, below.

Changes to existing tests: two exact sentences are longer (item 3, web and phone). In "never sends the reader to an organiser who is gone" the made-up count went from 5 to 4, because the organiser had been taken out but was still counted; what it checks is the same. The guest panel's helper passes the new `hasOrganiser`.

## For the landing

- New migration `20261224020700_pxsplit2_01_deletion_lock_order.sql`. **Its number is given at landing.** It replaces `private.delete_due_accounts` only; no table changes. No test names the file; a comment in `squareup/routes.ts` says `pxsplit2_01`.
- Database and API can go out in either order. Both are needed for the full fix.
- Line for `STATUS.md`: "pxsplit2: the bill split notice counts guests a member can't see, says when a head count was set by hand or an amount may be too high, and says so when a plan has no organiser left; the nightly deletion, reminders and new bills lock in one order. New migration, number given at landing. Not reviewed yet."

## Nilay's choices, not built

- May a member who paid add guests to the split? That is the full fix for items 1 and 3.
- On a closed bill with no organiser, may any member put the guests who are on it in a new one? The server already allows it; no screen offers it.

## Not reached, and known limits

- A head count set by hand that is lower than the people really coming hides a missing guest: the count is all a member's page has.
- The organiser gets no head count notice in their own calculator. They set the count and have the guest list.
- If the organiser has an account but no first name, a guest on a closed bill reads that there is no organiser.
- `infra/monitoring/deletion-list.sh` deletes several accounts in one go after a restore. It was not changed.
- Not run: the full suites, the web build and its first-screen size check, a real browser, a real phone.
- `fastsetup db create` refuses this project, so the test database was made with `apps/api/scripts/test-db.sh`, under this run's own name.
