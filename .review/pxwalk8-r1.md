# pxwalk8, check round 1 of 2: the ten small findings of the phone sign-up walk

Reviewed commit: `f51947dcb` on `claude/pxwalk8-build-sw8wuz`, against `origin/main`. It starts from `e3e7d0d6f`. `main` moved on during the check (now `d9959bbac`); the two still merge without a conflict.
Blockers: 0
Majors: 1 (`main` has the same untrue sentence; this work brings people straight to it)
Minors: 3
Tests: pass
Verdict: may it land: **no**, not before the one major is mended. It is a small change in one file. Everything else may land as it is.

The checker did not write the code. Made-up data only. Nothing was sent anywhere.

## 1. The table, finding by finding

"Tried" means done in the web build of the phone app at this commit, on a stand-in server. For the open findings the build of `e3e7d0d6f` ran beside it. "Read" means in the code only.

| # | The hand-over says | Found here | How |
| --- | --- | --- | --- |
| 1 | closed already | True. Save and Skip: same size (288 x 50), same colour, same weight | tried |
| 2 | mended, one part left as a row | True. Both headlines are in the page's own face, still a heading. The row names places that do still use the old style | tried, and read |
| 3 | closed already | True. With a slow answer the page says "Saving your food needs…". "Saved, with your yes" came only once the account held it | tried |
| 4 | mended | True. Me, Interests opens the page with the picks, the areas and the usual spend | tried |
| 5 | mended | True for "Three quick taps" and "You're set". The last page, opened again, says something that may not be so: major 1 | tried |
| 6 | closed already | True in the code and its test (two and two at 1.5). Not seen: a browser cannot set the phone's own text size | read, test run |
| 7 | closed already | True. A 33-letter name at 320 stays inside the page | tried |
| 8 | the page says so already; the retry is mended | True for saves: two saves left behind went to the account at the next opening. Major 1 and minor 2 are what is left | tried |
| 9 | mended | True: the second ask goes to the code page. One narrow way round it: minor 1 | tried |
| 10 | closed already | True on the code page itself. See minor 1 for the way round | tried |

- **Counts:** 5 closed already, 5 mended, 1 row left. They add up to 10 and are right.
- **Rows:** the walk's one row is rightly gone and one row is back. No other row was changed or lost.
- **The walk's three majors** were not part of the task, and the hand-over says so. Not checked here.

## 2. Each change

| Change | Does what it says, and nothing else? |
| --- | --- |
| Headlines | Yes. Same size, one pixel more line height. Nothing runs off the page at 320, light and dark, also at 2 and 3.1 times the size |
| Interests row, food row | Yes. A button, read out as "Interests" and "Food needs". Fine at 320, light and dark, and at 3.1 times |
| The page sign-up was closed at | Yes. Only the page's own word is kept with the answers. After "Go to Today" the app opens at Today again |
| Saves tried again | Yes, only for an account with its name and its answer to the terms. It stops if the account leaves the phone |
| A code asked for twice | Yes, apart from minor 1. The box for the terms is still needed |

**A yes shown before it is saved:** never seen. Save without the tick sent nothing and said what to do.
**Skip as easy as Save:** yes. This work does not touch it.

## 3. Every changed word

"Pick a few. Change it any time in Me, Interests.", "Interests" and "Food needs" are plain and so. No other word changed, as the hand-over says.

## Findings

1. **[major] "You're set", opened again, says plans and saves go with the person when some are only on this phone.** `apps/mobile/src/features/onboarding/screens/Moved.tsx:41-45`, reached from `apps/mobile/src/shell/Gate.tsx:34`.
   - Trigger: a plan kept on the phone does not move at sign-up. The last page rightly says "It is still on this phone." Close the app there and open it again. The page now says "Your account is ready. Saves and plans now go with you to any phone." The plan is still only on this phone.
   - A plan is not tried again at opening, so for a plan it happens every time. For a save it happens when the retry fails too.
   - Why: what did not move is held in memory only, so after a restart the page takes the "nothing left behind" words.
   - The hand-over says the page "no longer lists what moved; it says the account is ready". It does not say that the second sentence can be untrue.
   - Smallest fix: when the page has nothing in memory, look at what is still on the phone (`readPhonePlans`, `readPhoneSaves`). If anything is there, say only "Your account is ready.", or better, the line about what is still on this phone. Add a test that opens the page again with a plan still on the phone.
   - The fault tried: yes, with a plan and with two saves. The fix tried: no.
   - On `main` too: yes, the same sentence. There the app opens at the taste page, and the sentence comes after Skip. Here it is the first thing shown.
2. **[minor] After five wrong tries, asking again inside the wait leads back to a code that no longer works.** `apps/mobile/src/features/onboarding/screens/Phone.tsx:79`.
   - Trigger: five wrong tries within 30 seconds of the code, then Change, then Send code with the same number. The code page opens afresh with "Sent to ..." and no word that this code is used up. The right digits then get "That code isn't right or has run out. Check the SMS, or ask for a new one." The words are true, and a new code can be asked for when the wait ends.
   - By reading only: `resendAt` is also moved forward when the server refuses a check (`Code.tsx:98`). That wait can be much longer than 30 seconds, and then no code "has only just been sent".
   - Smallest fix: keep the time the code was sent apart from the wait, and clear it at the fifth refusal and when a check is refused for too many tries. Then the old message shows, as on `main`.
   - The first part tried: yes. The fix tried: no. On `main` too: no, it says "Too many tries".
   - Minor because it needs five tries in half a minute, and the page still leads to a new code.
3. **[minor] A save whose place is no longer listed goes without a word at the retry.** `apps/mobile/src/shell/Gate.tsx:40-46`.
   - Trigger: a save did not move at sign-up, its place is taken off the list, the app is opened. The save leaves the phone and nobody is told. At sign-up the page does say it.
   - The hand-over says this under "Known limits", so it was not dropped without a word. The register is where the next person looks.
   - Smallest fix: the row below.
   - Tried: read. On `main` too: no; there the save stays on the phone.
4. **[minor] Two more known limits have no row.** `apps/mobile/src/shell/arrival.ts:32`, `apps/mobile/src/features/onboarding/Onboarding.tsx` (`resendAt`).
   - Trigger: a link that starts the app part-way through sign-up still opens the taste page (finding 5). A second ask after closing the app inside the wait still says "Too many tries" (finding 9). So does going from one number to another and back; the hand-over does not name that one.
   - Smallest fix: the row below.
   - Tried: read. On `main` too: yes.

(Findings 2 to 4 are the three minors.)

## 4. Tests

Tests: pass

**The whole phone app, once, nothing beside it:** every one of its 195 files passed, 3093 tests, 2 skipped. The same as the hand-over's count. It came in three parts, because of the setup here and not the code. Six files need packages of the API and of the web app, which were not installed yet, so they did not load in the long run. They were run again once those were there. No test failed in any run.

- Long run: `Test Files  6 failed | 189 passed (195)`, `Tests  2966 passed | 2 skipped (2968)`
- The six again: `Test Files  1 failed | 5 passed (6)`, `Tests  106 passed (106)`
- The last one (`shell/__tests__/phone-agreement.test.ts`): `Test Files  1 passed (1)`, `Tests  21 passed (21)`
- An earlier start loaded no file, because the shared packages were not built. It was stopped and counts for nothing.

**Types** (phone app): exit 0. **Lint** (the three folders this work changes): exit 0.

**Red without the change: yes, all eight.** The two test files on the source of `e3e7d0d6f`: `Test Files  2 failed (2)`, `Tests  8 failed | 13 passed (21)`. Each of the eight failed for its own reason: no Interests row, the old face (twice), the old words, no page noted (twice), the save still on the phone, no way on to the code page.

**No older test is weaker.** Three stored pictures changed, by the new row and the changed words only. No other older test was touched.

**Missing test:** the last page opened again with something still on the phone (finding 1).

**Look:** welcome, Me and the last page at 320, light and dark, at the normal size and enlarged; the taste page enlarged. Nothing this work added is cut or out of reach.

## Not checked

- A real phone, its own text size, and a real screen reader. Text was enlarged by script; names and roles were read from the page.
- The real API and database. The server was the tests' own stand-in, with a few answers added.
- The dates and numbers of the older commits in the table: the history here is short. That the mends are in the code of `main` was checked.
- The walk's three majors.
- Database, API and web tests: no file of theirs changed.

Seen, not from this work, on `main` too: with text enlarged by script to 3.1 times, the words of the bottom tabs run into each other. Check on a phone before it is counted.

## Ready rows for `docs/OPEN-ITEMS.md`

If finding 1 is mended in the next round it needs no row. If the owner lands this first:

| pxwalk8-r1, #1 | apps/mobile/src/features/onboarding/screens/Moved.tsx:41-45 | "You're set", opened again after closing, says saves and plans go with you to any phone, also when a plan or a save is still only on this phone. Look at what is on the phone before saying it. | major |

The others:

| pxwalk8-r1, #2 | apps/mobile/src/features/onboarding/screens/Phone.tsx:79 | After five wrong tries inside the 30-second wait, asking again goes to the code page with no word that the code is used up. Keep the time a code was sent apart from the wait. | minor |
| pxwalk8-r1, #3 | apps/mobile/src/shell/Gate.tsx:40 | A save that did not move, and whose place is no longer listed, leaves the phone at the next opening and nobody is told. | minor |
| pxwalk8-r1, #4 (pwalk8, minors 5 and 9) | apps/mobile/src/shell/arrival.ts:32; apps/mobile/src/features/onboarding/Onboarding.tsx | A link that starts the app part-way through sign-up opens the taste page, not the page it was closed at. A code asked for again after a restart, or after trying another number in between, still says "Too many tries". | minor |
