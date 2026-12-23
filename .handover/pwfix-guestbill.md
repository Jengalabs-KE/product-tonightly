# pwfix-guestbill: "I've paid" counts only for the bill you saw

Status: finished
Model and effort: as the brief set them, medium effort. The model is not named here, because the brief also says not to name any AI tool.
Branch: `claude/pwfix-guestbill-5fjk1c`, from `origin/oracle/stack-1224d`. Not merged, no pull request.
Note for the merge: the branch name breaks decision 146. This session was assigned it and may push nowhere else; rename it on landing.

## What changed for people

**M1**

- A guest or a member taps "I've paid KSh 2,751" and the bill becomes KSh 5,000 before they answer. Nothing is saved. They read: "The bill changed. Your part is now KSh 5,000. Have a look, then answer." Then they answer for the new amount.
- The same for "I paid in cash", and for a new bill with the same amount ("Your part is still ...").
- If the page's own 15-second check sees the change first, the question closes with the same words. A tap can't land on a new amount.
- If the bill was taken back, or the new one leaves them out: "That bill was taken back, so nothing is saved. Ask the person who paid it what you owe now."
- Works on the plan link, the member's web page and the phone.

**M2**

- "What Plansy keeps about you" now says "KSh 2,751, cancelled, nothing to pay". Only the bill that stands says "not paid yet".
- The old lines stay on the list because we still keep them. The review allowed this.
- "If you still owe it, settle it" shows only when a bill that stands is unpaid.
- A bill whose payer left still counts as owed until a new one replaces it, as on the plan page.

## How

- "I've paid" can carry `seen`: the bill's ID and the amount on the screen. The API compares it with the open bill, with the bill's row locked, and answers 409 if either differs.
- `seen` is optional in the API, so older phone builds work as before.
- The guest page's own address requires it. A guest page left open from before this change saves nothing and is told: "This page is out of date. Reload it, then answer."
- My-data bills have a new optional `cancelled`.
- No database change.

Files: `packages/contracts/src/night.ts` and `guest-data.ts`; `apps/api/src/modules/squareup/routes.ts` and `guests/my-data.ts`; web `(guest)` (`SquareUp.tsx`, `MyData.tsx`, `squareup.ts`, the route) and `night/_night`; phone `features/night`.

## Order of release

**The API goes out before the web and the phone.** The old API refuses a call that carries `seen`, so "I've paid" would fail until the API is updated.

## Tests run

Failed first, new tests on the old code:

- API: `Tests  5 failed | 1 passed (6)`. The one that passed is the older phone build, as it should. The three M1 ones failed because the old API refuses the new field; the page tests below show the fault itself.
- Web: `Tests  11 failed | 62 passed (73)`, for example `expected 'marked_paid' to be 'owed'`.
- Phone: `Tests  2 failed | 103 skipped (105)`; the screen said "Waiting for Wanjiru KSh 5,000".

On the new code:

- API (new test, ps34-bill-split, pxbill-square-up, pxleftshare, route-table): `Test Files  5 passed (5)` `Tests  38 passed (38)`
- API (my-data, wiring2): `Test Files  2 passed (2)` `Tests  56 passed (56)`
- Contracts, all: `Test Files  27 passed (27)` `Tests  362 passed (362)`
- Web (`night`, `(guest)`): `Test Files  1 failed | 42 passed (43)` `Tests  1 failed | 513 passed (514)`. The failure is not from this change: `night.test.tsx`, "a real venue in the friends' test says it can't be booked", fails the same way on the untouched base commit. I left it alone.
- Phone (`features/night`): `Test Files  9 passed (9)` `Tests  226 passed (226)`
- Type checks: contracts, api, web, mobile exit 0. Lint on the changed files: exit 0.
- First screens: `62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.3 KB.`
- Journey, groups of 3, real browsers on the real API: `2 passed (27.3s)`.
- The review's steps for a guest (M1 and M2), with a temporary change to that journey, not committed: `2 passed (27.7s)`. The guest saw the words above, and my-data showed "KSh 1,000, cancelled, nothing to pay" and "KSh 5,000, not paid yet".

Not run: the full suites, as the brief asks.

## Done when

- M1, guests: done. M1, members, web and phone: done.
- M2: done.
- Older phone builds keep working: done, with a test.
- A test that failed first for each: done.
- Tests of changed files and neighbours: run, one failure that was there before.
- Type checks: done. Web first-screen check: done.

## Known limits

- An older phone build does not say what it showed, so its tap is still saved for the open bill, as before. Only an app update closes that.
- The person who paid is not covered when they tap "Got KSh ..." or "Paid me in cash". Only they can change their own bill, so it would take two of their own screens.
- The member and phone versions were tested in component tests, not in a real browser or on a real phone.
- `STATUS.md` is not changed, to avoid clashes with the other sessions of this week plan.

## What is left

Nothing in this task. M3, M4 and the minors of walk 5 were not part of it.

## Founder said

Nothing in this session.
