Round: 1
Findings: 3
Blockers: 0
Majors: 1
Minors: 2
Tests: pass
1. [major] apps/web/src/consumer/session/SignIn.tsx:123 When the API ends a sign-in during the sign-up steps, the page goes back to the phone number, but the last person's answers stay in it. The comment says "with nothing typed left". Only the name, code and terms tick are cleared. Tried with made-up people: the first person's sign-in ended at the food step. Their phone number stayed on screen, signed out. A second person then signed up on the same page. The first person's taste and faith-rule picks were already selected for them, and pressing Next and Done sent both under the second person's account. The API saves the taste. It refuses the food and faith answer without that person's own consent (read in the code), but the second person has still seen it, and the page never asks them for that consent. The "use my taste" yes or no is kept the same way, so it would be recorded as the second person's answer (read in the code, not run). It is rare: the sign-in must end mid sign-up, and someone else must go on without a reload. It counts as major because it shows one person's faith or allergy answer to another. This branch brings it in: on main the page stays on the food step and never goes back to the phone number. Fix: clear everything the page holds (phone, tastes, spend, areas, the personalisation answer, food needs, food consent, what moved, any error), most simply by starting the form afresh. Add a test that ends the sign-in at the taste, food and done steps. Today's test covers the name step only, where the later answers don't exist yet.
2. [minor] apps/web/src/consumer/session/SessionProvider.tsx:278 A sign-out the person chose can still open sign-in. If another call is refused while the sign-out is on its way, that refusal marks the sign-in as ended by the API. Tried: Sign out on Me, with one other call refused before the sign-out answered, opened `/sign-in?next=/me`. On main it did not. Nothing private shows, and Me then goes on to Today. Fix: note that the person chose to sign out before the call is sent, and ignore refusals from then on. Add that case to the "Sign out chosen by the person" test.
3. [minor] apps/web/app/(consumer)/ask/AskAnswer.tsx:135 When the sign-in ends on an Ask answer, the page asks the same question again as a visitor while sign-in is opening. Nobody sees that answer, and it costs one AI call. Read in the code, not run. Fix: do not ask again when the session says it is over.
Verdict: not ready to land. Fix finding 1. Findings 2 and 3 are small and can go in the same fix.

## What was reviewed

`origin/claude/pxsignedout-redirect-qabvw4` at `6d1f4a33c`, merged locally with `origin/main` at `11a3e8cd5` (not pushed). No conflict. `.handover/pxsignedout.md` names no separate task file, so its own "Done when" lines were used. It changes one package, the web app.

## The three questions

| Question | Result |
| --- | --- |
| Is the fault closed? | Yes. With the sign-in ended elsewhere, or the account waiting for deletion, the browser clears the session and opens sign-in, and sign-in stays open. "Keep my account" still works. A fault on our side signs nobody out. |
| Can sign-in send someone to another site? | No. The new code passes on only this page's own path and query. `safeNext` still checks it on arrival: 18 odd addresses and 4 odd page addresses all stayed on this site. No page left the site in the browser run. |
| Does anything private show signed out? | After the redirect, no: 15 of 15 browser pages showed the phone form, no name and no kept session. The exception is finding 1, inside sign-in itself. |

Browser run: the built app, a stand-in API and made-up data. Eight pages (Plans, Activity, Me, Privacy, one plan, one night, Takes, Seen) in three states.
- Ended elsewhere: 8 of 8 opened sign-in, to come back to the same page.
- Waiting for deletion: 7 of 7 opened sign-in. Privacy stayed open and "Keep my account" worked.
- API down: 8 of 8 stayed signed in on their page.

Also checked: signing in again while the account waits for deletion goes to Privacy and is not ended on the way.

## Already on main, not counted

- `apps/web/src/consumer/components/PlaceActions.tsx:126` "Suggest to plan" does not check that someone is signed in. If another tab signs out, an open place page keeps the button and the list of plan names until it is reloaded. Tried on main. It needs a small task of its own, because it is private information on a signed-out page.
- The limits listed in the hand-over were read and are fair. The main one: with an account waiting for deletion, a second open tab can sign both tabs out. The person can sign in again and keep the account.

## Tests

All on the merge, after building the shared packages.

- Web, every test: `Test Files  148 passed (148)` `Tests  2283 passed (2283)`
- Type check, web: exit 0
- Lint, whole web app: exit 0
- First screens: `63 measured, 0 over 300.0 KB; biggest /me at 298.2 KB.`
- The new test file against main's code: `Tests  14 failed | 15 passed (29)`, so it does catch the fault. The hand-over's "before" count is 12 of 27; the file has two more tests now.
- Own checks (not kept): `Tests  8 passed (8)`. They print what happens; findings 1 and 2 come from what they printed.

Not run: the API and database tests (nothing there changes), the Playwright suite, and nothing against the real API.
