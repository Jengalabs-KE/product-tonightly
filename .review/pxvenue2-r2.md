Round: 2
Findings: 7 (0 hold this landing)
Blockers: 0
Majors: 0
Minors: 7 (3 minor, 4 low)
Tests: pass
Verdict: may it land: yes.

Reviewed: `844c9ea6f` against `bab57d981` only, with its hand-over and round 1. `origin/main` was still `38d5ae279` at the start and at the end, and the branch already holds it, so the private join is the branch itself. Nothing was joined in a public place.
Reviewer: a fresh session that did not write this code. Report only; nothing was fixed.

In short: findings 1 to 5 are closed. In no case I tried was a claim filed under another account, or an earlier person put back in. The same person, signed in again, is not stopped. What stays is small. Most of it was there before, and none of it is worse than on main.

"Tried" means 25 component cases of my own on the repair, and 23 of them on the code before it, with a made-up API and made-up people. No real browser this round.

## Blockers:

None.

## Majors:

None.

## Minors:

1. [minor, half of the old fault is left] `apps/web/app/(venue)/_lib/session.tsx:125`. **A sign-out that waits for a slow renewal never reaches the API.**
   - Trigger: the token is about to run out, the renewal is slow, and the person signs out. The page signs out by itself after 5 seconds. The late answer is dropped, which is right. But the sign-out call then finds nobody signed in and is not sent, so the renewed session stays open at the API until its own end.
   - Nobody holds its token, so this is tidiness and not a way in. Before the repair it was worse: the person was put back in.
   - The hand-over says the API ends that session at sign-out. In this case it does not, because the call is never sent.
   - Smallest fix: when nothing is stored any more, send the sign-out with the new token before dropping it. The main app does this (`src/consumer/session/SessionProvider.tsx`, `refresh`).

2. [minor, half] `apps/web/app/(venue)/_components/claim/ClaimFlow.tsx:272`. **A claim that stops for another reason after the account has changed is not said.**
   - Trigger: the account changes or signs out while a call is on its way, and that call then fails because the API is down or cannot be reached. The same if the second try of the claim call is refused by then.
   - Nothing is filed under anyone. But the word "the claim was not sent" shows only for the one error the repair added. The other errors go to steps that are no longer on screen.
   - A slow call that ends in an error is a likely way to meet this, because a slow call is what leaves time for the change.
   - Smallest fix: remember when the steps have left the screen, and then say the same words, unless the claim call itself was sent and its answer was lost.

3. [minor, there before] `apps/web/app/(venue)/_lib/session.tsx:136`. **Any refusal of a renewal signs the person out, also one that is not our API's.**
   - Trigger: something between the browser and the API answers the renewal with "forbidden" or "not found".
   - The main app keeps the sign-in then, and ends it only on the API's own refusal.
   - Smallest fix: the main app's rule here too.

4. [low, there before] `apps/web/app/(venue)/_components/claim/ClaimFlow.tsx:270`. **The same person, signed out and in again in the middle of a claim, sees step one while the claim goes through.**
   - The claim is filed once, for the right person. The page shows it after a reload. Sending again is refused by the API with "You already have a claim for this venue" (by reading).
   - Smallest fix: when the claim goes through and its steps have left the screen, draw the steps again so they read the claims.

5. [low, from this repair] `apps/web/app/(venue)/_components/claim/ClaimFlow.tsx:58`. **"The account that started this claim is no longer signed in here" stays after that person has signed in again.** It goes at "Yes, it's mine". For somebody whose claim is already waiting it stays until a reload.
   - Smallest fix: take it away when the account that started the claim is signed in again.

6. [low, there before] `apps/web/app/(venue)/_lib/session.tsx:248`. **A sign-out still on its way clears whoever is signed in when it ends.** If the next person signs in from another tab within those few seconds, they are signed out too and must sign in again. Nothing of theirs is shown or sent.
   - Smallest fix: note who is leaving, and clear only their session.

7. [low, tests] `apps/web/app/(venue)/_lib/session.tsx:167`, `:169`, `:183`. **Three lines of the repair have no test.** Each can be put back as it was and all 33 session tests stay green. They decide whether the word is shown when the claim call itself is refused. They work: I made a case for each, and each goes red when its line is put back.
   - Smallest fix: three cases of a refused claim call: the account has changed by then, the renewal is refused for good, and the second try is refused for good.

I tried the fixes for 1, 2, 3 and 6 together in a private copy, about 12 lines: my cases for them turn green, and the session and reload tests stay green (`Tests  41 passed (41)`).

## Findings 1 to 5 of round 1

| Finding | Closed? | The case I tried | Its test without the repair |
| --- | --- | --- | --- |
| 1. The web tests go red | closed | The whole web run, and the key test alone. The key and its start are the same text as before, so an unsent claim from before still clears. | red: `1 failed \| 6 passed (7)` |
| 2. A claim in several calls, another account | closed for what is sent; half for what is said (minor 2) | See the next table. | first try: `3 failed \| 30 passed (33)`; the word: `2 failed \| 31 passed (33)`; the word goes at the next start: `1 failed \| 32 passed (33)` |
| 3. An open page after a change of account | closed | The repair's two tests, and by reading: every venue section sits under the part that starts afresh. | venue page: `1 failed \| 32 passed (33)`; "Your venues": `1 failed \| 32 passed (33)` |
| 4. A late renewal is kept | closed (minor 1 is what is left at the API) | See "Late renewals". | new token: `3 failed \| 30 passed (33)`; failure: `2 failed \| 31 passed (33)`; conflict: `1 failed \| 32 passed (33)` |
| 5. The first try is not tied | closed | A call that waits for the renewal while the account changes is not sent. | the same line as finding 2, first try: `3 failed \| 30 passed (33)` |

## A claim in several calls

| What happens in the middle | Filed under another account? | Is the person told? |
| --- | --- | --- |
| Another person signs in | no, nothing filed | yes |
| Another tab changes the account and this one has not heard yet | no | yes, once the call is refused |
| Sign-out in another tab, or with the button on the page | no, nothing sent | yes |
| Another person, then the first one again | no | not looked at |
| The same person out and in again, seen by the page | no: filed once, for them | no (minor 4) |
| The same person out and in again, not seen by the page | no: filed once, for them | yes, the claim shows |
| The claim call is refused, then renewed, same person | no: tried again and filed once | yes, the claim shows |
| The claim call is refused, the renewal is late, another person signs in | no; the next person stays signed in | yes |
| The claim call is refused, and the renewal or the second try too | no; signed out | yes |
| Another person signs in while the claim call is on its way, and it is refused | no; the next person stays signed in | yes |
| The first call fails after the account has changed | no, nothing filed | no (minor 2) |
| The second try is refused after the account has changed | no; the next person stays signed in | no (minor 2) |

On the code before the repair, the second and the eighth row sent the claim as the next person, and the button on the page sent it with no account.

## Late renewals

- A new token, a failure, or a refusal after another person signed in: that person stays signed in.
- After a sign-out, heard or not heard by the page: it stays a sign-out.
- After the same person signed in again: their newer session stays, also when the late one is refused.
- With nothing changed: the new token is kept. A failure or a conflict keeps the person signed in.
- Signed out for no reason: only minors 3 and 6, both there before.

Tests: pass

On the join, no GitHub Actions:

- The whole web run, once: `Test Files  228 passed (228)`, `Tests  2997 passed (2997)`.
- The first-screen check of the same script: `First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.3 KB.`
- Type check of `apps/web` (`tsc --noEmit`): clean. Lint of all of `apps/web`: clean.
- My own cases, not kept in the repository. On the repair: `Tests  10 failed | 15 passed (25)`. The ten are minors 1 to 6. The first 23 on the code before it: `Tests  16 failed | 7 passed (23)`. None passes before and fails now.
- Each repair taken out and put back: the counts are in the table above; the three with no test are minor 7.
- Seen once: the main app's own test "a sign-out takes all of it" (`src/consumer/test/browserKeys.test.tsx`) failed in one run with others beside it. It passed in the whole run and in ten runs after it. I did not look for the cause. This repair does not touch the code it tests.

Not checked:

- A real browser, a phone, a screen reader, and the real API with a database.
- The claim by documents (not open), and the WhatsApp code after it is sent.
- Two tabs in a browser without the shared lock, except by reading.
- What round 1 found closed and this repair does not touch.

Verdict: may it land: **yes**. No finding holds it, and no new round is needed. Close minors 1 and 2 before the venue terms are made final, because claims can be sent from then on.

## Rows for docs/OPEN-ITEMS.md

The repair already adds its two rows for round 1, #6. These are new:

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxvenue2 round 2, #1 | `.review/pxvenue2-r2.md`; apps/web/app/(venue)/_lib/session.tsx (`refresh`) | A sign-out that waits for a slow renewal is not sent, so the renewed session stays open at the API until its own end. Nobody holds its token. The main app ends it. Close before the venue terms are made final. | minor |
| pxvenue2 round 2, #2 | `.review/pxvenue2-r2.md`; apps/web/app/(venue)/_components/claim/ClaimFlow.tsx (`submit`) | A claim that stops on an ordinary error after the account has changed does not say that it was not sent. Nothing is filed. Cannot happen while the venue terms are not final. Close before they are. | minor |
| pxvenue2 round 2, #3 | `.review/pxvenue2-r2.md`; apps/web/app/(venue)/_lib/session.tsx (`refresh`) | Any refusal of a renewal signs a venue person out, also one that is not our API's. The main app keeps the sign-in then. | minor |
| pxvenue2 round 2, #4 and #5 | `.review/pxvenue2-r2.md`; apps/web/app/(venue)/_components/claim/ClaimFlow.tsx | The same person, signed out and in again in the middle of a claim: the page shows step one until a reload, or still says that their account is not signed in. The claim itself is right. | low |
| pxvenue2 round 2, #6 | `.review/pxvenue2-r2.md`; apps/web/app/(venue)/_lib/session.tsx (`signOut`) | A sign-out still on its way also signs out somebody who signs in from another tab in those seconds. | low |
| pxvenue2 round 2, #7 | `.review/pxvenue2-r2.md`; apps/web/app/(venue)/_tests/session.test.tsx | No test for a claim call that is refused while the account changes. It works today. | low |
