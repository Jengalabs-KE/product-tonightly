Round: 2 (check of the first fix)
Findings: 8
Blockers: 0
Majors: 0
Minors: 8
Tests: pass
Older fault of major weight, not from this branch, not counted: 1 (O1 below; needs its own task)

Reviewed: the fix branch `pxname-fix1-j3021m` at `4e21995d5`, merged locally with `origin/main`, not pushed.
Main moved during the review, so it was merged twice: with `c12aff4cd` (clean) and with `8b122059c` (one conflict, see Landing).
All line numbers and final test counts are from the second merge.
Reviewer: a fresh session that did not build this or write round 1.
"Shown" means I made it happen with made-up data. "Read" means code only.

## The four questions

| Question | Answer |
|---|---|
| Are both majors closed? | **Yes, both.** |
| Does any path reach the app signed in without what sign-up requires? | **Yes, two.** One is older and ordinary (O1). One is rare (finding 1). Neither was made by this branch. |
| Can anything bring a signed-out sign-in back? | **I found nothing that does**, on web or phone. |
| Did the fix break anything? | **No.** It leaves one small side effect (finding 2). |

### Major 1, phone: coming back with the same number. Closed.
- Both doors go to the name step, and so does closing and opening the app. Shown by the branch's tests, which use the real services.
- Links, tapped notifications and Back go to the name step too. Tested with a stand-in router, not on a real phone.
- The new tests fail on the code before the fix: `Tests  8 failed | 44 passed (52)`.
- It also holds with the 18 or older tick that main added today: the same box asks for both.

### Major 2, web: a second tab undoing the sign-out. Closed.
- Real browser, two real tabs, on the built app. The first tab was left open in one run and closed in the other. After the late answer nothing was stored, the other tab showed the phone step, and the API was told to end the renewed session.
- One tab: after leaving, the browser's storage and cookies are empty.
- Going Back to the name page after a sign-out in another tab gives the phone step, whether or not the API heard. The browser loaded that page again, so a page kept whole in memory was not tested.
- The four new two-tab tests fail on the code before the fix.

## Landing

`apps/mobile/src/features/onboarding/screens/Name.tsx` conflicts with main at `8b122059c`, in the import lines only. Keep both sides:
`readPhoneSaves`, `readPhonePlans`, and `readTerms, recordTerms, TERMS_BOX`. With that, everything below passes.

## Findings (all minor)

1. [minor] `apps/mobile/src/shell/Gate.tsx:50` with `apps/mobile/src/features/settings/Account.tsx:46`. **A name given in Settings skips the terms.** Settings stays open to an account with no name, and "Name and profile" there takes a name without asking for the terms. The app then opens as normal. Saving the name and the next start: shown. It is rare: no link opens Settings. The way I found is an account with no name that asked to be deleted and then chose "Keep my account" (read). Main has the same gap. Fix: with no name, leave open only the pages needed for privacy and deletion, or send "Name and profile" to the name step.
2. [minor] `apps/web/src/consumer/session/SessionProvider.tsx:184` and `:152`. **Late calls after a sign-out on a hanging line.** If the same person signs in again before the old renewal answers, the old sign-out is sent with the new sign-in, so the API ends the new one. Shown. They are signed out again, nobody else is touched. It comes with the 5 second limit; main waits instead. Also, if someone has signed in by then, the API is not told to end the renewed session (read); nobody holds it. Fix: send the sign-out with the token held when the button was pressed.
3. [minor] `apps/mobile/src/features/onboarding/screens/Name.tsx:128`. Someone who comes back through Sign in reads "This number is new to Plansy", which is not true. The builder lists it. Fix: words that fit both, such as "Finish making your account".
4. [minor] `apps/web/src/consumer/test/pf27fix.test.tsx:120`. The first test in this file can fail on a cold start, because it waits a fixed five turns for a file to load. It failed once on the merge and once on the code before the fix, each time on the first run, and passed on every later run. Fix: wait for the result, not for a number of turns.
5. [minor, round 1 no. 3, still open] `apps/web/src/consumer/session/SignIn.tsx:301`. A double-click goes straight through "Clear them and use another number". Read.
6. [minor, round 1 no. 4, still open] `apps/web/src/consumer/session/SignIn.tsx:109`. Friends' plans opened by link are forgotten too, and the page does not say so. Read.
7. [minor, round 1 no. 5, still open] `apps/mobile/src/shell/session.ts:211`. The phone's sign-out has no time limit on a hanging line. Read.
8. [minor, round 1 no. 6, still open] `apps/mobile/src/features/onboarding/screens/Code.tsx:70` and `SignIn.tsx:162`. Nothing says that plans already moved stay with the number that is left. Read.

## Older faults, not from this branch and not counted

- **O1, major weight. A web guest who comes in through Sign in is never asked for the terms.** Someone who joined a friend's plan by link gave a name and number there, and those pages do not mention the terms. When they later use Sign in with that number, they become a full account (`apps/api/src/modules/auth/otp.ts:180`, covered by an API test). They already have a name, so the name step, which is where the terms are asked, is skipped. Phone and web both: shown, on the merge and on plain main. Main now asks these people for 18 or older on their plans, but not for the terms. Round 1 did not list this. Joining by link and then getting the app is an ordinary path, so it should be fixed before launch. Fix: ask when no acceptance is on record, not only when the name is missing. The record is kept on one device today, so the API needs a place for it, or people with a new phone would be asked again.
- **Web, public pages.** An account with no name can still use some of them, for example Save on a place. Already in round 1.
- **Web, terms.** There is still no `/terms` page. Already in round 1.
- **Branch names.** The PXNAME branches do not follow decision 146. Rename at merge.

## Tests (on the merge with `8b122059c`)

- Web, consumer pages and code, and the guest age question: `Test Files  82 passed (82)`, `Tests  1602 passed (1602)`.
- Phone, onboarding, shell, me and the plan age question: `Test Files  31 passed (31)`, `Tests  505 passed (505)`.
- API `test/auth`: `Test Files  4 passed (4)`, `Tests  83 passed (83)`.
- Type check of web, mobile and api: clean. Lint of the changed areas: clean.
- `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.`

Failures seen on the way, all on the first merge:
- Web, first run: `Test Files  13 failed | 67 passed (80)`. Twelve could not load because I had not built the payments package. The other is finding 4. Next run: `80 passed (80)`, `1586 passed (1586)`.
- Phone, first run: `1 failed | 352 passed (353)`. "Saves the first name and goes on to the taste pick" passed its one second wait while the web tests ran beside it. Alone it passed three times out of three, and the full group then gave `353 passed (353)`.

The project's database image could not be used here. The API tests ran on a throwaway Postgres 16 with stand-ins for the hosted parts, and with one search data type and its settings replaced. Sign-in does not use them.

Not run: the full suite, the repository's own browser tests, a real phone.

Verdict: ready to land once the import conflict is resolved as above. O1 needs its own task before launch.
