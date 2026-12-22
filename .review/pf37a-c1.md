Round: 2
Findings: 6
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/squareup/routes.ts:134 When the payer leaves the plan (and keeps their account), the closed bill has no number, no `collectorId` and no name, but the payer's own line still carries their user ID. Signed-in members get it in the answer; the screens say "A former member", and guests never get an ID. The hand-over says "no payer ID", which is true only when the account is deleted. Bills closed by the migration also keep that ID in the stored split. Smallest fix: when the bill is closed, send a placeholder ID for the line whose ID is `r.createdBy`, and blank the split in step 4 of the migration with `private.draft_without_person`.
2. [minor] apps/api/src/modules/squareup/routes.ts:192 Starting a Square up locks the members first and the plan and the accounts after. Leaving a plan and deleting an account lock them the other way round. When both happen in the same few milliseconds, the database stops one of them. Nothing is half done: the person sees "Busy. Try again.", and the nightly account deletion logs a failure and takes that account again the next night. Smallest fix: before line 192, lock the plan row and then the members' account rows, both `for key share`.
3. [minor] apps/web/app/(consumer)/night/_night/SquareUpView.tsx:405, apps/mobile/src/features/night/screens/SquareUp.tsx:557 A payer who comes back to the plan reads "The person who paid this bill is no longer in the plan", which is then wrong. They cannot pick the bill up again, only start a new one. Smallest fix: say "The person who paid this bill left the plan or deleted their account".
4. [minor] apps/web/app/(guest)/_components/guest/SquareUp.tsx:73, apps/web/app/(consumer)/night/_night/load.ts:288 (the phone has the same) Guests by link are told to ask "someone in the plan" to start a new one. Only the organiser's screen lists those guests. If another member starts it, the guests are left out without a word, and their page then shows no bill at all. That limit is on main too; the new text and button make it more likely. Smallest fix: the guest text says "ask the organiser", and the closed bill tells other members that only the organiser can include its guests.
5. [minor] supabase/migrations/20261223100000_pf37a_01_account_deletion.sql:243 A bill from before this change on which nobody owes any more stays open with its number shown. The hand-over names this as a known limit. Smallest fix: one more line in step 4 that calls `private.settle_square_ups` with the IDs of all open Square ups.
6. [minor] apps/api/src/modules/takes/takes.ts:180 "Photo 2 waited too long" counts only the photos that were sent. A photo that failed to upload is still on the form but is not sent, so the number can point at the wrong picture. Smallest fix: let the form mark the photo by its path, from the field list already in the answer, or leave the number out.
Tests: pass
Verdict: ready to land. The major is closed and no new blocker or major was found. The six minors can wait; 1 and 5 are cheapest before landing, because they touch the migration while it can still be edited.

## What was checked

`origin/claude/pf37a-fix1-square-cancel-iumjfu` at `ab2c8af9b`, on a local merge with `origin/main` (not pushed). Main moved during the check, from `37f86d51f` to `c50e0578c` (sign-in limits). The API, web, typecheck and first-screen checks were run again on the newer one. The newer main changes no database, contracts or phone file.

### The major from round 1: closed

| Question | Result |
| --- | --- |
| Members still read it | Yes, after the payer leaves, deletes their account, or is removed another way. Total, parts and who has paid are there. |
| Guests by link with a part still read it | Yes. A guest with no part sees nothing, as before. |
| No number | Yes: gone from the row and from both answers. |
| Nobody can mark, confirm or drop it | Yes: all refused. |
| A new one can be started | Yes, by any member. Guests by link have never been able to start one; their page says who to ask (finding 4). |
| One cancelled by hand stays hidden | Yes, also when its payer goes later. If a new bill is dropped by hand, the old closed one shows again, which is right. |
| Nothing of the departed payer shows | Account deleted: nothing, not even an ID. Left the plan: nothing on any screen, but see finding 1. |

### The minors from round 1

| Round 1 | Now |
| --- | --- |
| 2. Account removed another way | Closed. Run both ways an account row can go: bill closed, number and ID gone, still readable. |
| 3. Plan deleted | Closed, old rows too. |
| 4. Last person who owes deletes their account | Closed for new cases, with members and guests counted. Old ones: finding 5. |
| 5. Cleared photos | Closed. New and edited reviews are refused with a clear message; photos already on the review never block an edit. See finding 6. |
| 6. The leave sheet | Closed on web, in both sheets. The phone has no "leave the plan", as said. No screen lets an organiser remove someone who has already joined. |
| 7. Number in the chat | Not done, as briefed, and said so. |

### Near the fix

- Same-moment actions, 52 made-up runs: a Square up started while its payer or someone who owes leaves or is deleted, two deletions at once, and a payment confirmed during a deletion. No run left an open bill without its payer, or a number on a closed one. Finding 2 comes from here.
- Migration on eight made-up rows, on a database at main's schema, rolled back after. Live bill: unchanged. Payer left, or no payer: closed, cleared and readable. Dropped by hand: still hidden. Settled: still settled, old number cleared. Plan gone: closed and cleared. Nobody owes: finding 5.
- Leaving, forking, organiser hand-over and "I decide" plans: their tests pass with the new trigger.

## Merge

- No conflict with `origin/main` at `c50e0578c`. Nothing to settle.
- Three older "I decide" branches (`idecide-fix2-1mt5r0`, `guest-link-expiry-text-do5jcg`, `tonightly-product-build-8q5xiw`) clash with this one in `PlanHome.tsx` and `IDecideHome.tsx`. That work is already on main. Do not merge those branches again; if one is, keep main's text plus the `LeaveBillNote` lines.
- No other branch pushed since 20 December clashes with this one in a file it changes.
- Migration number `20261223100000` is unique. Only the round 1 build branch, which this one replaces, has the same file. It is higher than every migration on main.
- No other branch replaces `private.delete_account` or `private.storage_deletions_due`.
- The database change goes out before the API: the API reads the new column.
- Land this branch only, not the round 1 build branch.

## Tests

- Database, all files: `Files=64, Tests=5371` `Result: PASS`
- API (`wiring2`, `ps34-bill-split`, `worker`, `privacy`, `route-table`): `Test Files  8 passed (8)` `Tests  89 passed (89)`
- API (`plans-fork`, `plans-handover`, `plans-guests`, `plans-i-decide`, `member-gone-pitches`, `ps34-group-flow`): `Test Files  6 passed (6)` `Tests  122 passed (122)`
- API takes, all: `Test Files  10 passed (10)` `Tests  131 passed (131)`
- Contracts, all: `Test Files  23 passed (23)` `Tests  328 passed (328)`
- Web (`night`, `(guest)`, `consumer/plan`): `Test Files  46 passed (46)` `Tests  897 passed (897)`
- Phone (`features/night`): `Test Files  9 passed (9)` `Tests  169 passed (169)`
- Typecheck: contracts, api, web and mobile exit 0
- Lint: clean on the changed files
- First screen: `60 measured, 0 over 300.0 KB`; biggest is the plan page at 295.7 KB

Not run: the rest of the API, web and phone suites, a real browser or phone, and real file storage. On web, the tap from the closed bill to the new-bill form was read in the code, not run; on the phone a test covers it.
