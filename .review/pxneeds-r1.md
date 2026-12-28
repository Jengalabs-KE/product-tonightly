# pxneeds, round 1: food needs and the terms at sign-up

Reviewed commit: `3abad479c` (the branch `pxneeds-fix-wjn1fi`), against `e15619795`. Main moved during the check, so every count was taken again on a private join with main at `37d60549e`.
Blockers: 0
Majors: 1 (main has it too)
Minors: 6
Tests: pass
Verdict: may it land: **yes**. Nothing here is worse than main except minor 3, and that one needs an API older than the terms step. Finding 1 is the one thing the brief asks for that is not met. It stays open for the next round, or for the owner to accept.

Report only, no code changed. Made-up people only. This repository is public, so findings are in general words.

## Findings

1. **[major] The terms step can be left without an answer, and then nobody asks again until the next sign-in.** Phone, web, and plan or party links.
   Where: `apps/mobile/src/features/onboarding/screens/Code.tsx:92`, `apps/mobile/src/shell/Gate.tsx:112`; `apps/web/src/consumer/session/SignIn.tsx:157` and `:224`; `apps/web/app/(guest)/_components/SignIn.tsx:189`.
   Trigger: the page or app is closed, loaded again or left at that step. The sign-in is already kept by then, and no other page looks. A sign-in lasts 60 days from its last use, so this can be a long time. Shown with four tests of my own, all red.
   Nothing false is recorded, and nobody is locked out.
   Main has it too: yes, for the phone and the web, written down as a known limit in `.handover/pxagreed.md`. The two new ways in (links, and after "Keep my account") have the same gap. On main those two did not ask at all, so this is still a step forward.
   Smallest fix: the branch already has the "ask" note. Keep it at every sign-in that says `askTerms`, let the tick replace it, and look at it where the name gate looks (phone `useNameGate`, web `NameGate`) and when a link opens with a sign-in.

2. **[minor] Somebody with a record can be asked again.** `apps/mobile/src/features/onboarding/screens/Code.tsx:73-82`; `apps/web/src/consumer/session/SignIn.tsx:210-218`.
   Trigger: an account that has a record but no first name, that was waiting to be deleted and is kept. The "has" note is written only on the other path. A second tick adds no second record.
   Main has it too: yes, the name step asked there as well.
   Smallest fix: write the "has" note in the waiting-to-be-deleted path too, when the sign-in does not say `askTerms`, the account is not new and has no name. Tried on both: my two tests turn green.

3. **[minor] With an API from before the terms step, the name step takes silence for a record.** `Code.tsx:82`; `SignIn.tsx:216`.
   Trigger: the new app or web page on an API that does not know `askTerms`, and a person who comes back to the name step. They are not asked and go on. They are asked at a later sign-in, once the API is new. On main they are asked.
   Main has it too: no.
   Smallest fix: keep the order "API first" (the hand-over says so), and check which version the test site runs before the new web page goes there. Or let the API say `false` in words, and write "has" only then.

4. **[minor] A tick on a link that did not reach the API is not sent again when the link is opened again.** `apps/web/app/(guest)/_components/TermsStep.tsx:37-41`.
   Trigger: the write fails. It goes again only at the next sign-in on a link, or on the main site with the same account. The main site and the phone try again at each opening. Signing out on the link drops the tick, and the person is asked again. Shown with a test of my own, red.
   Main has it too: no, links did not ask there.
   Smallest fix: call `sentLater` when a link opens with a sign-in.

5. **[minor, tests] New tests have the weakness that this branch mends in two others.** `apps/mobile/src/features/onboarding/__tests__/termsRecord.test.tsx:177` (`goOn`).
   Trigger: a busy machine. It taps Next as soon as Next looks on. 1 of 15 runs of the file red with five runs side by side, and one more red in another copy. With `wired()` before the tap: 15 of 15 green.
   Main has it too: no, the tests are new.
   Smallest fix: `wired()` before the tap in `goOn`.

6. **[minor, tests] `needsAnyOrder` covers more, but sees one kind of fault less often.** `apps/mobile/src/features/onboarding/__tests__/needsAnyOrder.test.tsx`.
   With a planted fault that takes off an allergy that was there before the need, the old test had 4 red sets of 12, the new one 1. It is still caught. With a planted fault that forgets a tap, most sets are red.
   Smallest fix: a few more orders, or keep some that start with half a need.

7. **[minor] The step on a link does not say so when going on fails after the tick.** `TermsStep.tsx:53`.
   The button keeps turning until the page is loaded again. By reading, today's plan and party pages catch their own errors, so I found no way to reach it. Only a stand-in did.
   Main has it too: no.
   Smallest fix: wait for `onDone`, and let the button go when it fails.

## The questions of the brief

**1. The terms.**
- Asked: phone, web, plan link, party link (both party pages, and the page for a link that has ended) and after "Keep my account": yes.
- Nobody can get past it: **no**, finding 1.
- Nothing recorded that was not pressed: yes. Ticking and unticking, then Next, sends nothing. A note is never sent.
- Nobody with a record is asked: yes, but for finding 2 and the limit in the hand-over (agreed on another device in between).
- Older app or page, new API: nobody is locked out. The answer has one extra field, and an older page does not read it.
- New app or page, older API: nobody is locked out, but see finding 3. A tick waits and goes later. An API from before `was` refuses a food save from today's builds. That is main's state already, and one more reason to update the API first.

**2. Food needs.**
- Today's builds always say what a save is based on: phone sign-up, phone Privacy, web sign-up and web Privacy. So a removal there always goes, and the new refusal never meets them. A save of limits alone is never refused.
- The older phone build, tried: its real pages from the commit before the change, against the new rule. With the account read: it saves and goes on. Refused: it says so, does not go on, and nothing is lost. The page opened again: it saves everything, the new need included, and goes on. **So that person can still sign up.** The limit sent with a refused save is not lost for good. It goes with the save after.
- An older web page needs only to be loaded again.
- The words "Go back and open this page again" do not help on the older build's Privacy page. Only an update, the web, or turning food needs off does. A wording note for the owner.
- The three rows left: each reason is right. (a) An unread save and a real removal have the same body, and an older build sends nothing that tells them apart. (b) The same, the other way round, and it is now told. (c) What was there first is only in memory, so after a restart nobody can know.

**3. The keeping of a tap, and the same person before and after.** Clean. My tests: a slow save of one person while the next signs in (nothing sent as theirs, not moved on), and a refused tap followed by a no elsewhere (the tap does not come back). A late write for somebody who left is dropped by the app's own store.

**4. `wired()`.** It hides only the one turn between drawing a button and its effects. Tried with four planted faults: a button that answers 30 ms late, one that answers after a timer of 0 ms, one that waits for an answer, and one that keeps an old press handler. All four are still caught. On a slow phone a tap in that one turn does nothing, and the person taps again. Nothing wrong is saved.

**5. The older tests.** None weaker, with the note in finding 6. Main's older files were run on the new code: `needsAnyOrder`, `screens` and `premium` stay green. `pf27fix` (phone) and four web files go red, because their made-up API said nothing about a record or their made-up copy was empty. No check in them was taken away. The API test that expected a quiet repair now expects the refusal, which is the change itself.
New tests with main's code put back: phone `Tests  7 failed`, web `Tests  8 failed | 15 passed (23)`, API `Tests  2 failed | 13 passed (15)`. That is 17, more than the eight asked for, and the same as the hand-over.

**6. The counts.** Below.

## Tests run

On the join with main `37d60549e`:

| What | Count |
| --- | --- |
| Whole phone app, nothing beside it | `Test Files  187 passed (187)`, `Tests  2917 passed \| 2 skipped (2919)` |
| Web consumer (`src/consumer/test`), guest and Me | `Test Files  92 passed (92)`, `Tests  1036 passed (1036)` |
| API, fresh database (169 steps): users, auth, privacy, consents, terms, food facts, route table, coverage, cost map | `Test Files  22 passed (22)`, `Tests  307 passed (307)` |
| Cost map, services | agents `Tests  61 passed (61)`; notify, whatsapp, payments, trust `Tests  1 passed (1)` each |
| Types: api, mobile, web | clean |
| Lint: all of api; web `app` and `src`; the changed files of mobile | clean |
| Largest web page | `67 measured, 0 over 300.0 KB; biggest … at 299.3 KB` (the plan page) |

On the branch alone, before main moved:

| What | Count |
| --- | --- |
| Whole phone app, nothing beside it | `Test Files  186 passed (186)`, `Tests  2903 passed \| 2 skipped (2905)` |
| Web consumer, guest and Me | `Test Files  92 passed (92)`, `Tests  1036 passed (1036)` |
| API, fresh database (169 steps) | `Test Files  22 passed (22)`, `Tests  307 passed (307)` |
| Largest web page | 299.3 KB of 300, 67 measured, 0 over |

One phone run before these does not count: the shared packages were not built yet, so 125 files could not load.

## At landing

- `STATUS.md` and `docs/OPEN-ITEMS.md` clash with main. The code does not. In `docs/OPEN-ITEMS.md` main has closed the rows "pfp5 check 4", "pxshaky" and "pxwaminor round 2", and added "pxrows round 1, guest pitches". Keep main's side for those, and the branch's side for the food and terms rows.
- Order: API, web, then a new phone build.

Not checked: the screens by eye, browser tests, the whole web and API suites, which version the test site runs, and an older build on the real API (its pages ran against a stand-in with the new rule).

Needs a real phone:
- The terms step after "Keep my account", with the phone's own back.
- An older installed build whose food save is refused: the words fit, and going back and opening the page again works.
- A quick tap on Next right after the last letter of the name, on a slow phone.

## Rows for docs/OPEN-ITEMS.md

| Item | Where | What | Level |
| --- | --- | --- | --- |
| pxneeds round 1, #1 | `.review/pxneeds-r1.md`; apps/mobile/src/shell/Gate.tsx; apps/web/src/consumer/session/SignIn.tsx; apps/web/app/(guest)/_components/SignIn.tsx | The terms step can be left without an answer, and nobody asks again until the next sign-in. Keep the "ask" note at every such sign-in and look at it where the name gate looks. Older than pxneeds on the phone and the web. | major; or the owner accepts it |
| pxneeds round 1, #2 | `.review/pxneeds-r1.md`; apps/mobile/src/features/onboarding/screens/Code.tsx; apps/web/src/consumer/session/SignIn.tsx | A kept account with a record but no first name is asked about the terms a second time. The fix is in the review, tried. | minor |
| pxneeds round 1, #3 | `.review/pxneeds-r1.md`; the same two files | On an API from before the terms step, the name step does not ask somebody who comes back to it. Update the API first. | minor |
| pxneeds round 1, #4 | `.review/pxneeds-r1.md`; apps/web/app/(guest)/_components/TermsStep.tsx | A terms tick on a link that did not reach the API is not sent again when the link is opened again. | minor |
| pxneeds round 1, #5 | `.review/pxneeds-r1.md`; apps/mobile/src/features/onboarding/__tests__/termsRecord.test.tsx (`goOn`) | Now and then red on a busy machine. `wired()` before the tap mends it, tried. | test repair |
| pxneeds round 1, #6 | `.review/pxneeds-r1.md`; apps/mobile/src/features/onboarding/__tests__/needsAnyOrder.test.tsx | Sees a lost earlier allergy in 1 set of 12, where the test before it saw it in 4. Add orders that start with half a need. | minor, tests |
| pxneeds round 1, #7 | `.review/pxneeds-r1.md`; apps/web/app/(guest)/_components/TermsStep.tsx | If going on fails after the tick, the button keeps turning. No way to reach it found today. | minor |
