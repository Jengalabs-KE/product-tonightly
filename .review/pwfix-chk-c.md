# pwfix-chk-c: staff sign-in (M9) and collections (M7, M8)

Round: 1
Blockers: 0
Majors: 0
Minors: 8 (4 new, 1 for landing, 3 old)
Tests: pass (two old failures, the same on plain main; see Tests)
Verdict: both ready to land. All three walk majors are closed. Nobody gets in who should not.

Checked: `pwfix-collections` at `0e0fb4ba1` and `pwfix-signin` at `e41c3569a`, merged on this machine with `origin/main` at
`43482c62a`. The merge was not pushed. "Shown" means I made it happen with made-up data on a local stack. "Read" means code only.

## Are the walk majors closed?

| Fault | Closed | How I know |
|---|---|---|
| M7, a removal takes the collection offline and says only "Done." | Yes | Shown in a browser, for venues. The page warns first. Remove asks; Cancel changes nothing. After a yes, the page says "This collection is now offline: it needs 5 venues." A removal from a draft asks nothing. For events: unit tests and read, not clicked. |
| M8, the console's order is not the order people see | Yes | Shown. I published five venues in the order 4, 1, 5, 2, 3. The console's preview and the list people get were the same. The database test covers two more orders. The API, web and phone code keep the order (read). |
| M9, wrong words when the database is down | Yes | Shown. With the database, the data service or the sign-in service stopped, staff read "Something is wrong on our side." Asking for a code says the same. When it is back, the same session works. |

## Can anyone get in who should not?

No.

- **Every mix of answers.** I ran the staff check on main's code and on the merged code, with 46,080 mixes of cookie, gateway,
  sign-in answer, roles answer, account state and second factor. Both let in exactly the same people. 10,176 mixes changed, and
  each went from one closed page to another ("sign in" or "not staff" became "wrong on our side").
- **People, shown in a browser.** A member, a suspended staff member, a signed-out person and an altered sign-in were all kept
  out with everything running. The last three were also kept out with the database down.
- **Roles, shown.** Five accounts on all 20 console screens: 100 visits, each as the role list says.
- **The code form still tells nothing about an address.** A staff address and an unknown one got the same answer with everything
  up, with only the mail down, and with the database down.
- The second-factor step was not walked, because authenticator codes are off locally. Its rule is in the 46,080 mixes.

## Minors

New with these fixes, or left by them:

1. `apps/admin/src/server/session.ts:43` If a person's sign-in hour ends while the database is down, they still land on the
   sign-in page with no reason (shown). The reason comes when they ask for a code, and their session works again once the
   database is back. Smallest fix: when renewal got no answer and the token has run out, show the outage page.
2. `apps/admin/app/refused/page.tsx:11` The outage page has no "Sign out", so on a shared computer a person cannot leave until the
   service is back. The "Not allowed" page has one. Smallest fix: add the same button.
3. `apps/admin/src/server/actions.ts:68` If the code is right but the roles cannot be read, the code is used up. The person is told
   to try again, and the same code will then be called wrong (read). Smallest fix: go back to the email step.
4. With the data service or the sign-in service stopped, the message takes 60 seconds (shown, on the local gateway). The
   hand-over says so too. Smallest fix: a time limit on these reads.

For landing:

5. `STATUS.md` conflicts between `pwfix-signin` and main. Both only add an entry at the top. Keep both. No code conflicts.

Old, the same on main:

6. `apps/admin/src/collections/CollectionForm.tsx:51` A green "Done." from an earlier Publish stays on the page beside the red
   "now offline" notice (shown).
7. `apps/admin/e2e/specs/1-f11-admin-verification.spec.ts:159` The list of screens per role is out of date, so this browser test
   fails and the six after it do not run. Smallest fix: read the list from `roles.ts`, or add the new screens.
8. `apps/admin/app/(console)/collections/[id]/page.tsx` The preview says "How the collection reads in the app", but it also lists
   venues the app leaves out, such as a closed one (read). The order of the rest is right.

## Tests

On the merged code:

| What | Count |
|---|---|
| Console, unit | `Test Files  19 passed (19)`, `Tests  209 passed (209)` |
| Collections, unit | `Test Files  5 passed (5)`, `Tests  47 passed (47)` |
| Ranking, unit | `Test Files  19 passed (19)`, `Tests  357 passed (357)` |
| Console, database | `Test Files  9 passed (9)`, `Tests  242 passed (242)` |
| Collections, database | `Test Files  2 passed (2)`, `Tests  53 passed (53)` |
| Ranking, database (with the workaround below) | `Test Files  9 passed (9)`, `Tests  138 passed (138)`; main: `137 passed (137)` |
| API: collections feed, collections on the web, admin actions, admin route | `Test Files  4 passed (4)`, `Tests  90 passed (90)` |
| Web, collections | `Test Files  1 passed (1)`, `Tests  10 passed (10)` |
| Browser, collections publish flow | `5 passed` |
| Browser, staff flow | 9 passed, 3 failed (minor 7: curator, ops, founder). Run in parts, because a failure stops the rest. My 100 visits cover what the 3 would check |

Type checks: console, ranking and API clean. Lint: console and ranking clean.

Two old failures, both seen on plain main too:

- **Ranking test data does not load** into a fresh database (`menu_items_menu_id_fkey`), so 8 of its 9 database test files fail.
  I skipped that one table on this machine only, as the hand-over did. It needs its own task.
- **The screens-per-role browser test**, minor 7. On main I ran it for curator and ops.

Not run: the full suites, the phone app's tests (no phone file changed), and the console as a production build.
