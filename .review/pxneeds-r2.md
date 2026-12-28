# pxneeds, round 2: the terms at sign-up, check of the repair

Reviewed commit: `4335797bb` (the branch `pxneeds-fix1-lycl7z`), against main `37d60549e`. Main has not moved since, and the branch holds it already, so the join with main is the branch itself.
Blockers: 0
Majors: 0
Minors: 5
Tests: pass
Verdict: may it land: **yes**. The major of round 1 is closed: on every page that needs an account, somebody who left the terms step is asked at the next opening. What is left is small, and rare or in tests.

Report only, no code changed. Made-up people only. This repository is public, so findings are in general words.

## Findings

1. **[minor] The web page of a friend's invite does not look at the note.** `apps/web/app/(consumer)/seen/_components/SeenPages.tsx:315`.
   Trigger: somebody left the terms step and then opens an invite link on the web. They are offered Follow, and can follow without being asked. Somebody who left at the name step is offered "Sign in to follow" there, and the comment on that line gives the terms as a reason. Shown with a test of my own.
   The page is a public one, and the hand-over says that public pages do not ask. But the name rule is there, so this page is the exception to "as with the name gate". The phone does ask.
   Main has it too: yes.
   Smallest fix: on that line, treat an account with an open note like one with no name. The sign-in page then asks and comes back.

2. **[minor] The phone puts a second terms step over the first one.** `apps/mobile/src/shell/arrival.ts:142`.
   Trigger: the terms step is open, and the person taps a notification or a link that leads to Today. The step is opened again on top of itself. The box is empty again, and after the tick, Back can lead to the older step, which asks once more. Nothing wrong is recorded, and a second tick adds no second record. Seen: the answer to such a tap is the terms step. That Back shows the older one is by reading, not tried on a phone.
   Main has it too: for the name step yes. For the terms step no: there such a tap went past the question.
   Smallest fix: stay (`null`) when the page to go to is the one that is open.

3. **[minor] A plan or party link does not know that an account waits to be deleted.** `apps/web/app/(guest)/_components/useLinkTerms.tsx:18` and `SignIn.tsx:187`. Two rare cases, both shown with tests of my own.
   a. The person signed in on the main site while the account waits, and is signed in on a link in the same browser too. The link asks for the terms before the account is kept. The rule is "once it is kept, never before". The API does not take the tick, so it waits.
   b. The person signed in on the link itself while the account waits, and then keeps the account on another device. No note was made, so the link does not ask until the next sign-in.
   Main has it too: no for a; b yes, as links did not ask at all.
   Smallest fix: keep with the link's sign-in that the account waits. Note it as on the main site, and ask only when it does not wait.

4. **[minor, tests] The first test of the web file on terms fails now and then on a busy machine, and takes others with it.** `apps/web/src/consumer/test/terms-record.test.tsx:134`, "is sent to the API once, and marked as taken".
   Trigger: eight runs side by side. 1 of 24 red here, 2 of 24 on main. The first wait of 5 seconds also pays for loading the API client, and after it fails, most of the file is red (27 of 29 here). With one other run beside it or none, 18 of 18 green.
   Main has it too: yes.
   Smallest fix: load the client once before the first test, and take the page away also when a test fails half-way.

5. **[minor, tests] One phone test was red once, cause not proved.** `apps/mobile/src/features/onboarding/__tests__/pf27fix.test.tsx:85`, "Plans says it could not tell, then asks before making another".
   Trigger: once, on the trial join with the rows branch, with other runs beside it. After that 0 red in 20 runs of the file on that join and 20 on main, 32 of these 40 under load. The test taps a button as soon as the words show, which is the weakness that `wired()` mends elsewhere. The code it tests is main's.
   Main has it too: the test is the same there; not seen red.
   Smallest fix: `wired()` before the second tap.

## The questions of the brief

**1. The note.**
- Asked again: phone at a cold start, from a link, from a tapped notification (also from Settings), and from any other page. The app coming back from the background shows the step it was left on (by reading). Web at a reload, in a second tab, and at a deep link to every page that needs an account: all 18 routes use the same gate. Plan link, both party links, and ended links of both kinds.
- Getting past it: on a page that needs an account, no. On public web pages yes, as written down, with finding 1 as the one to mend. If the step cannot load on a link, the page opens, and the next opening asks.
- Asked with a record: only the limit written down (agreed on another device in between), and finding 2.
- Round in a circle: no. Tried: storage full, storage blocked, no connection, an API that answers every call with an error, two people on one device, signed out and in, an account kept from deletion and closed at once, an older API after the note was made.

**2. Nothing recorded that was not pressed.** Clean. Ticking and unticking sends nothing. A tick that waits goes once when the app opens again. After a sign-out it is gone, also in the same run of the app, and the next sign-in asks. A waiting tick of somebody else on the same browser is not sent from a link. The API keeps one row for each account, document and version, so a second send adds nothing.

**3. The page that was wanted.** The right one opens, once, after the tick: plan, party and place links on the phone; on the web the page with its search words. A plan link opened by somebody who left the step shows "Join as …?" after the tick, and no join is sent. A sign-up left half-way still gets its taste step at the next opening.

**4. `askTerms: false`.** Older apps and pages ask only when the value is true, read at main, so `false` changes nothing for them. The strict check of answers runs only in development builds (phone and web), so only such a build from before refuses `false`; the hand-over says so. New app, older API: silence is not taken for a record, and nobody is locked out. The order API, web, phone stays right.

**5. The planted fault.** `apps/mobile/src/features/onboarding/save.ts` is byte for byte main's at the top: the same SHA-256 (`6219b370…c75028`) at main, at `3abad479c`, at `4890a3727` and at `4335797bb`; `d98794e` differs in one line. I read every line of the change outside the tests, and the test changes since round 1. No other planted line is left. Never build from `d98794e` alone; join the commits into one at landing.

**6. Findings 2 to 7 of round 1.** All closed.

| # | Closed | How it was checked |
| --- | --- | --- |
| 1 | yes | fault planted: 9 phone tests red; on the web and links all six link tests on leaving the step, and the tests on reload, any page, second tab and other people's notes |
| 2 | yes | fault planted: phone 2 red, web 4 red |
| 3 | yes | fault planted: phone 2 red, web 1 red; the older API test red on the new answer |
| 4 | yes | fault planted: 5 red, one for each kind of link |
| 5 | yes | 15 of 15 runs of the file green, five side by side |
| 6 | yes | the fault of `d98794e` put back: all four new sets red, and 1 of the 12 older ones |
| 7 | yes | fault planted: its own test red, and only that one |

More than ten new tests are red without their change. In the web runs for 1, some tests are red only because one before them stopped half-way, so those counts are not given.

Older tests: none weaker. The files of round 1 on the new code: API 1 red, web 1 red, phone 2 red. Three of them wait for silence where the API now says `false`. The fourth needs the note that the stand-in now writes, as the app does. No check was taken away.

**7. The counts.** Below.

## Tests run

| What | Count |
| --- | --- |
| Whole phone app, nothing beside it | `Test Files  188 passed (188)`, `Tests  2941 passed \| 2 skipped (2943)` |
| Web, `src/consumer/test` | `Test Files  35 passed (35)`, `Tests  520 passed (520)` |
| Web, guest pages and Me | `Test Files  57 passed (57)`, `Tests  549 passed (549)` |
| API, fresh database (169 steps): auth, people, privacy, consents, terms, route table, coverage, cost map | `Test Files  18 passed (18)`, `Tests  256 passed (256)` |
| API, a second fresh database: plans, plans list and rules, pitch ideas, guests, the whole-plan scenarios | `Test Files  23 passed (23)`, `Tests  285 passed \| 9 expected fail (294)` |
| Contracts | `Test Files  30 passed (30)`, `Tests  378 passed (378)` |
| Cost map, services | agents `Tests  61 passed (61)`; notify, whatsapp, payments, trust `Tests  1 passed (1)` each |
| Types: api, contracts, mobile, web | clean |
| Lint: web `app` and `src`; contracts `src`; auth, users, terms and contract tests of api; the changed files of mobile | clean |
| Largest web page | `67 measured, 0 over 300.0 KB; biggest … at 299.4 KB` (the plan page) |
| My own tests, not kept | phone `Tests  12 passed (12)`, links `Tests  6 passed (6)`, invite page `Tests  2 passed (2)` |

The hand-over does not name its API files one by one. I chose mine to cover its list: 18 files where it has 19 in the first group, and more in the second. The 9 "expected fail" are in the scenario files, which this change does not touch.

One API start does not count: two runs of mine built the same database at the same moment. It was started again on a fresh one.

## Trial join with `pxrows2-fix2-3h7lyl` (`9b1976a9e`, finished)

- **Nothing clashes.** Git joins them by itself. Two files are changed by both and join cleanly: `apps/mobile/src/shell/__tests__/onePersonStores.test.ts` and `docs/OPEN-ITEMS.md`.
- Phone types on the join: clean.
- Phone `src/shell` on the join: `Test Files  33 passed (33)`, `Tests  516 passed (516)`.
- Phone onboarding, Ask, Me and Settings on the join: `Test Files  51 passed (51)`, `Tests  984 passed (984)`. A first run, with other runs beside it, had one red test: finding 5.
- The whole phone app was not run on that join. Run it when the second of the two lands.

Not checked: the screens by eye, browser tests, the whole web and API suites, an installed older build on the real API (its rule was read, not run), which version the test site runs, and the whole phone app on the trial join.

Needs a real phone:
- Close the app at the terms step and open it again: by its icon, from a plan link, and from a tapped notification. Tick, and the plan opens.
- With the terms step open, tap a notification that leads to Today, tick, then press Back (finding 2).
- The same with no connection.
- The points of round 1: the step after "Keep my account" with the phone's own back; the older build whose food save is refused; a quick tap on Next on a slow phone.

## Rows for docs/OPEN-ITEMS.md

| Item | Where | What | Level |
| --- | --- | --- | --- |
| pxneeds round 2, #1 | `.review/pxneeds-r2.md`; apps/web/app/(consumer)/seen/_components/SeenPages.tsx (`InvitePage`) | Somebody who left the terms step can follow a friend from an invite link on the web without being asked. Treat an open note like a missing name there. Older than pxneeds. | minor |
| pxneeds round 2, #2 | `.review/pxneeds-r2.md`; apps/mobile/src/shell/arrival.ts (`useArrivals`) | A tap that leads to Today while the terms or the name step is open puts a second one on top. Stay when the page to go to is open already. | minor |
| pxneeds round 2, #3 | `.review/pxneeds-r2.md`; apps/web/app/(guest)/_components/useLinkTerms.tsx; SignIn.tsx | A link does not know that an account waits to be deleted: it can ask too early, or not until the next sign-in. Keep that with the link's sign-in. | minor |
| pxneeds round 2, #4 | `.review/pxneeds-r2.md`; apps/web/src/consumer/test/terms-record.test.tsx | The first test fails now and then on a busy machine (1 in 24; 2 in 24 on main) and takes others with it. Load the client before it. | test repair |
| pxneeds round 2, #5 | `.review/pxneeds-r2.md`; apps/mobile/src/features/onboarding/__tests__/pf27fix.test.tsx | "Plans says it could not tell" red once on a busy machine, not seen again in 40 runs. `wired()` before the second tap. | test repair |
