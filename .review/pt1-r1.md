Round: 1
Findings: 8
Blockers: 0
Majors: 1
Minors: 7 (4 minor, 3 low)
Tests: pass
Verdict: one major to fix, then a short check

Reviewed: `origin/claude/auth-guards-live-code-gnmi9a` (1e526f7a6) merged with `origin/main` (bb73ac4fc). The merge was local and not pushed. It had two conflicts (finding 2).

**Nobody got in without a live code while the switch was on.** The major is about older sign-ins, which are refused while the switch is on but never ended.

## Findings
1. [major] apps/api/src/modules/auth/sessions.ts:97, apps/api/src/modules/auth/testers.ts:155, docs/ops/TESTER-CODES.md:10 Sign-ins made through the open door are refused, not ended. The page says those people "are signed out". Three effects, each measured on the real database:
   - **They come back.** When `TESTER_CODES` is emptied later, which is the page's own way back and also the later move to texted codes, an old sign-in from the open door works again. It can last up to 60 days. If that number now belongs to a real tester, the older phone is back in the tester's account. A cancelled tester's own sign-in does stay dead.
   - **The older phone stays on the push list.** After the tester signs in with their code, the older phone's push row is still on the account. The notify service picks phones by account and does not look at sessions (services/notify/src/facts.ts:85).
   - **Cancelling can leave push on.** The cancel removes push rows only if the person has no live session. It counts old open-door sessions as live, so the rows stay. With no older sign-in the rows go, and that is the only case tested.

   Fix: at the switch-over, end every session with no tester code and remove those accounts' push rows, as a server command or at API start. In the cancel, count only sessions a live code opened. Add tests for all three.
2. [minor] apps/api/src/lib/limits.ts and apps/web/src/consumer/session/SessionProvider.tsx The branch no longer merges cleanly. For this review `limits.ts` kept both sides, and `SessionProvider.tsx` kept main's `refresh` (it has the same "refused token" idea) plus the branch's `api` wrapper. All tests pass that way. Fix: merge main on the branch like this, so the landed code is the checked code.
3. [minor] apps/api/src/modules/auth/testers.ts:55 Every try, also one that will be refused as over the limit, holds a database connection while it waits for one shared lock. Measured by holding the lock on purpose: with all connections waiting, a call from a person already signed in waited too. In normal use the lock is held for milliseconds (150 tries together took about 1 second), so the risk is small. Fix: check the limits once before taking the lock and again inside it, and set a short lock wait that answers "try again".
4. [minor] apps/api/src/modules/auth/testers.ts:133 If the number already has an account, the new code opens it, and staff are not told. On staging anyone could have made that account through the open door, so a tester may land in an account with someone else's name, plans and friends. Fix: say "this number already has an account" when the code is made, and add a line to the page on clearing it first.
5. [minor] apps/api/src/modules/whatsapp/adapters.ts:81 The WhatsApp service can make a guest account for a number with no invite code. It gives no app sign-in, and WhatsApp is not set up in the staging files, so nothing is open today. But the API starts with both on and says nothing. From reading, plus a start with both settings; the account step was not run. Fix: refuse or warn at start, or name it under "Still open" on the page.
6. [low] apps/api/src/modules/auth/sessions.ts:64 When a code reaches its last day the person is signed out, but their push row stays (measured). It is then used until the general 90-day clean-up. Fix: remove the push rows of ended codes in the hourly clean-up.
7. [low] apps/web/src/consumer/session/SignIn.tsx:239 The number screen still promises a texted six-digit code, and testers never get one. The hand-over says this is approved copy. Fix: ask Nilay for one line for the test group.
8. [low] apps/api/src/tester-codes.ts:24 If the phone number prompt gets no answer (no keyboard attached), `make` ends with success and makes nothing. Fix: exit with an error.

## The task, line by line
- **An admin makes a code for one tester, sees it once: met.** Founder only, with the second factor. Other staff, a tester's token and no token are refused. The list never shows the code. The server command was run by hand: make, list, cancel, cancel twice.
- **Can cancel it: met for sign-in, not for push** (finding 1). Signs out every phone at once. A refresh and a cancel sent together, 15 times: nobody stayed in.
- **Stored only as a hash: met.** The code and the number are keyed hashes. Neither is in the row, the audit log or the server log.
- **One person: met.** Tied to one number when made. The same code sent 8 times together made one account. Another number is refused.
- **An end date: met.** 90 days at most, checked in the API and the database. A session never outlives its code.
- **Wrong tries counted and slowed, also together: met.** 150 wrong tries at once from many addresses: exactly 60 looked at, 90 refused. One IPv6 block: 10. A wider one: 30. The right code also waits while the limit is on.
- **Open sign-in is off with the setting on: met.** Any six digits, a texted code, Google, Apple, the store reviewer's number and sign-ins from before the switch are all refused.
- **The API refuses to start with both on, or either on in production: met.** Run with the built server: each stops with a clear reason, and a typo stops it too. With only tester codes on, on staging, it starts.
- **Signing in again behaves safely: met while the switch is on.** Same code, same account, no second account. After the switch is turned off: finding 1.

## Trying to get in without a code
- All 151 routes in the main contract that need a sign-in answered 401 with no token. No route in it gave a session for an empty request.
- The other route groups (reviews, Ask, bookings, privacy, venue, seen, WhatsApp, link-outs) check the token with the same function and look up the session. Read, not run one by one.
- Joining a plan by its link with a first name stays open, as the page says.

## Tests, on the merged code
- API, real database: `Test Files 8 passed (8)`, `Tests 137 passed (137)`; `Test Files 75 passed (75)`, `Tests 948 passed (948)`; `Test Files 10 passed (10)`, `Tests 107 passed (107)`
- Database: `Files=5, Tests=2058`, `Result: PASS`
- Contracts: `Test Files 25 passed (25)`, `Tests 346 passed (346)`
- Console: `Test Files 14 passed (14)`, `Tests 110 passed (110)`
- Web, two halves: `Test Files 58 passed (58)`, `Tests 1011 passed (1011)`; `Test Files 57 passed (57)`, `Tests 966 passed (966)`
- Phone: `Test Files 26 passed (26)`, `Tests 344 passed (344)`; `Test Files 4 passed (4)`, `Tests 141 passed (141)`
- `infra/staging/test-staging.sh`: 148 ok, 0 FAIL
- Type checks of API, web, console, phone and contracts: no errors. Lint of the changed API files and web sign-in files: clean.
- Web build: `61 measured, 0 over 300.0 KB`; the plan page is 299.9 KB.
- 9 probes of my own, not committed.

A first run of the web tests and type checks failed because shared packages were not built yet in this container. After building them everything passed. This is not a fault of the branch.

## Not checked
- The live server, a real phone, a browser run, and a push message really sent (only that the push rows stay and how they are read).
- Known limits I accept from the hand-over: people on one Wi-Fi share one address limit, and a full total limit holds up new sign-ins for up to 10 minutes.
- Storing the tester's yes to the privacy notice is not in this branch. `docs/legal/19-tester-privacy-check.md` expects it before real testers.
