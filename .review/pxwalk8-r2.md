# pxwalk8, check round 2 of 2: the repair of the phone sign-up findings

Reviewed commit: `a213752b9` on `oracle/pxwalk8-fix1-r1-a1`, against `f51947dcb` (round 1) and `origin/main` (`ac1681562`). It starts from `d9959bbac`.
Blockers: 0
Majors: 0
Minors: 4 (none stops the landing)
Tests: pass
Verdict: may it land: **yes**. `docs/OPEN-ITEMS.md` conflicts with today's `main`; see "Landing".

The checker did not write the code. Made-up data only. Nothing was sent anywhere.

## 1. Are major 1 and minor 1 of round 1 closed?

**Major 1: closed.** The last page was opened again through the app's own start. "Tests" means the app's test set-up. "Browser" means the web build at 320 wide, on a stand-in server. The first line is always "You're set, Amani."

| Still on the phone | The page says | So? | Tried in |
| --- | --- | --- | --- |
| A plan | Your account is ready. / 1 plan didn't move. It is still on this phone. | yes | tests, browser (also after a reload) |
| A save, and the retry works | Your account is ready. Saves and plans now go with you to any phone. | yes | tests, browser |
| A save, and the retry fails | Your account is ready. / 1 save didn't move. It is still on this phone. | yes | tests, browser |
| Both, and the retry fails | Your account is ready. / 1 plan and 1 save didn't move. They are still on this phone. | yes | browser |
| Both, and the retry works | Your account is ready. / 1 plan didn't move. It is still on this phone. | yes | tests |
| Nothing | Your account is ready. Saves and plans now go with you to any phone. | yes | tests, browser |
| 2 plans, 1 plan with no answer, 3 saves | 2 plans and 3 saves didn't move. They are still on this phone. / We couldn't check that 1 plan moved. It is still on this phone. | yes | tests |
| A plan whose time has passed | 1 plan didn't move. It is still on this phone. | yes | tests |
| Slow look, or slow retry | only "Your account is ready."; the right line follows. "Go to Today" works meanwhile | yes | tests; the slow retry also in the browser |
| Failing look (all of it, one plan place, or the saves) | only "Your account is ready." | yes | tests |

The failing look is right with the store a phone uses, which reports a failed read. The browser build's store does not report it: minor 2.

**Minor 1: closed by its own trigger.** After five refusals in one go, asking again stays on the number page with "Too many tries", for Create account and for Sign in. The same after a check refused for too many tries. After three refusals the person still goes back to the code page, which is right. One way round is left: minor 1 below.

## 2. Codes: can anybody ask for or try more than before?

**No.**
- No file of the server, the shared packages or the database is changed by this work. The server decides how many codes are sent and how many tries a code takes. Read, not run.
- The phone sends one call for each tap, as before. Two asks made two calls and no check of a code. Tried.
- The new note only picks the page after a refusal. The wait on "Send a new code" is the same.

## 3. Did the repair break or open anything?

Nothing worse than minor was found.
- The look waits for the saves being tried again. With a retry that did not answer, the page kept to "Your account is ready."
- The page fits at 320, light and dark. Nothing is cut and the button is in reach.
- "Go to Today" still ends sign-up and opens Today.

## 4. Words and tests

**Words:** no new sentence. The ones that show are plain, and so.

**New tests:** 10. On the source from before the repair 8 are red, each for its own reason. The other two are as the hand-over says: one guards what must not change; the other is red once the wait line is taken out (tried here).

**Older tests:** none weaker. One line changed: the stored picture of the last page now waits for its full sentence. No stored picture changed. One line was added to the list of things held in memory, and what it says is so.

**Open items:** the two rows of round 1 are there and right. No row was lost.

## Findings

1. **[minor] Wrong tries spread over two visits to the code page are not added up.** `apps/mobile/src/features/onboarding/screens/Code.tsx:42`.
   - Trigger: three wrong tries, Change, Send code with the same number, two more wrong tries, all inside the 30-second wait. The server has ended the code. The page says "That code isn't right or has run out", not that it was refused five times. Asking again leads back to the code page for that code.
   - The words shown are true, and a new code can be asked for when the wait ends. No extra try is given.
   - Smallest fix: keep the count with the other sign-up answers in `Onboarding.tsx`, and set it to 0 when a new code is sent.
   - Tried: yes, the fault and the fix. With the fix the page says "This code has been refused five times. Ask for a new code.", asking again stays on the number page, and the file's 17 tests stay green.
   - On `main` too: no; there a second ask inside the wait never leads to the code page.
2. **[minor] In the browser build, a store that can not be read looks empty.** `apps/mobile/src/shell/kv.web.ts:23-29`.
   - Trigger: the browser refuses to read the kept plans. The last page then says saves and plans go with the person, with a plan still kept.
   - Minor because this build is a developer preview and is not given to people. On a phone the failed read is reported and the page is right.
   - Smallest fix: let a refused read fail when nothing is held in memory for it.
   - Tried: the fault yes, the fix no. On `main` too: yes, the same sentence.
3. **[minor] A save that is no longer listed still goes without a word.** `apps/mobile/src/shell/Gate.tsx:43`, `apps/mobile/src/features/onboarding/leftOnPhone.ts:35`.
   - Trigger: as in round 1. The last page then says saves and plans go with the person, and nothing of the save that was dropped. It has its row.
   - Smallest fix, easier now: hand what the retry dropped to `leftOnPhone`. The page already has the sentence for it.
   - Tried: the fault yes, the fix no. On `main` too: no; there the save stays on the phone, but the page says the same sentence.
4. **[minor] A save that did move is called "didn't move" when the phone will not remove its own copy.** `apps/mobile/src/features/onboarding/phoneKept.ts:53`.
   - Trigger: the retry puts the save in the account, and the phone's store then refuses to delete its list. The page says "1 save didn't move. It is still on this phone." Only the second half is so.
   - Minor because it needs a store that reads but will not delete, nothing is lost, and the next opening tries again.
   - Smallest fix: leave out of the count what the retry moved.
   - Tried: the fault yes, the fix no. On `main` too: no; there the page does not look at the phone.

## Tests

Tests: pass

**The whole phone app, once, nothing beside it, at `a213752b9`:**

    Test Files  195 passed (195)
         Tests  3103 passed | 2 skipped (3105)

The hand-over has 3102 and 3 skipped. The one more is the picture test that needs a browser, which is there on this machine. An earlier start was stopped after some 20 seconds, to build packages first, and counts for nothing.

**Red without the change** (`walkSmall` and `reskin`, on the source from before the repair):

    Test Files  1 failed | 1 passed (2)
         Tests  8 failed | 30 passed (38)

**Red without the wait line** (`walkSmall`):

    Test Files  1 failed (1)
         Tests  1 failed | 16 passed (17)

**The checker's own cases** (not kept):

    Test Files  1 passed (1)
         Tests  19 passed (19)

**The trial fix of finding 1** (the checker's cases and `walkSmall`; not kept):

    Test Files  2 passed (2)
         Tests  36 passed (36)

**With today's `main` merged in, for trial** (sign-up, start and Me folders):

    Test Files  65 passed (65)
         Tests  1142 passed (1142)

Types of the phone app: exit 0, alone and with `main` merged in. Lint of the three folders: exit 0.

## Landing

`docs/OPEN-ITEMS.md` conflicts with today's `main`; nothing else does. Keep the rows of both sides. Take out main's row "walk, phone sign-up, 10 minor findings" and this branch's row "walk, phone discovery, 29 minor findings": each was replaced by single rows on the other side.

## Not checked

- A real phone, its own store, its own text size, and a real screen reader.
- The real server and database. That the server's limits did not change was read from the list of changed files.
- The whole phone app with `main` merged in; only the three folders above.
- What round 1 found good and the repair did not touch.

## Ready rows for `docs/OPEN-ITEMS.md`

| pxwalk8-r2, #1 | apps/mobile/src/features/onboarding/screens/Code.tsx:42 | Wrong tries spread over two visits to the code page are not added up, so a used-up code is not called used up, and asking again inside the wait leads back to it. Fix: keep the count in Onboarding.tsx and set it to 0 when a new code is sent (tried). | minor |
| pxwalk8-r2, #2 (main too) | apps/mobile/src/shell/kv.web.ts:23 | Browser build only: a store that can not be read looks empty, so the last sign-up page can say plans go with you while one is still kept. Fix: let a refused read fail. | minor |
| pxwalk8-r2, #4 | apps/mobile/src/features/onboarding/phoneKept.ts:53 | A save that moved is called "didn't move" on the last sign-up page when the phone will not delete its own copy. Fix: leave out of the count what the retry moved. | minor |

In place of the row "pxwalk8-r1, #3":

| pxwalk8-r1, #3 (r2, #3) | apps/mobile/src/shell/Gate.tsx:43; apps/mobile/src/features/onboarding/leftOnPhone.ts:35 | A save that did not move, and whose place is no longer listed, leaves the phone at the next opening and nobody is told. Fix: hand what the retry dropped to the last sign-up page, which has the sentence for it. | minor |
