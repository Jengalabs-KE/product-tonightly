# pxrows2, review round 3 of 3: choices that a person takes back on the phone

Reviewed commit: 9b1976a9e, against 9b1aa537b.

Blockers: 0

Majors: 0

Minors: 7

I did not write this work. Report only: nothing was fixed. "Tried" means a throwaway test or a trial change with made-up people; none is committed. The repository is public, so triggers are in general words. Paths are under `apps/mobile/src/` unless they start elsewhere. What rounds 1 and 2 found right was not reviewed again.

The major of round 2 is closed, and so are its ten minors. In no order that I tried does a question go out against the newest choice of the person. What is left is small. One of the seven is new here (finding 1); main has the others too.

## Findings

1. **[minor] The Ask page can say "You're offline" when Plansy does answer, and then nobody can say yes.** `features/ask/useAiGate.tsx:158`. New here. Main shows the card.
   - Trigger: the phone itself reports no internet, but our server can be reached. Android does this on a network that it could not check. Somebody without a yes asks something.
   - What happens: the read worked, and said "no answer yet". The page takes that for "could not read". It shows the offline line, takes no other question, and never shows the card. Somebody with a yes is not touched: the question goes out.
   - The bar at the top says "You're offline" too, and the Tilly sheet sends nothing then, on main as well. Nothing goes out wrongly.
   - Smallest fix, tried: show the line only when the read itself failed. A small callback in `aiAnswer` after the read, and one more state in the gate: 6 lines.

2. **[minor] On the Tilly sheet, a question that waits is lost when the connection goes just before the yes is read.** `features/ask/anywhere/TillyAnywhere.tsx:113`. Main has it too.
   - The gate hands the question over once, and the sheet drops it because it is offline by then. It shows "You're offline". Back online there is nothing left of the question. Nothing goes out.
   - Smallest fix, tried: put the words back into the field. One line.

3. **[minor] "I'm under 18" can still go back on the page, when the answer of the renewal comes while the phone is writing that change.** `shell/session.ts:222-229`. Main has it too.
   - Finding 11 of round 2 was about the write after the answer. This is the moment before it. The check looks at what the page shows, and that changes only after the write.
   - It needs three things within a few thousandths of a second, and the next renewal puts it right. Not likely on a real phone.
   - Smallest fix, tried: compare with the stored person, which changes at once, in place of the state. 3 lines.

4. **[minor] After such a change, the copy on the phone can stay the old one.** `shell/session.ts:180-191`. Main has it too.
   - Only when the two writes land in the other order. The page is right. The app opened again shows the old answer until its first call, which renews the session.
   - Smallest fix, tried: after the write, write again when what is stored has changed, not only after another sign-in. 2 lines.

5. **[minor] A "Not now" that our server refused holds only on the page where it was tapped.** `features/ask/aiConsent.ts:67`, `features/ask/useAiGate.tsx:89`. Main has it too.
   - A Tilly page opened later goes on with the older yes, and sends. The person has read that it couldn't be confirmed.
   - It follows the decision that a refused withdrawal goes on as before, and a refusal is hardly to be expected here. So it is not a major. For the owner to know.
   - Smallest fix, not tried: keep a refused "Not now" as "ask again" too.

6. **[minor] The new row "a saved account" is right, but it says too little.** `shell/session.ts:261-266`. Main has it too.
   - The page can show the first person: tried. The copy on the phone can be the first person's too, so the app opened again would open as them. The row names only the page.
   - Nothing went out: a call made then is refused on the phone.
   - Smallest fix, tried: after the write, when the sign-in has changed, write the present copy again and stop. 5 lines.

7. **[minor] The new row "a question on its way" is right. The hand-over only read it; I tried it.** `features/ask/AskScreen.tsx:126`, `anywhere/TillyAnywhere.tsx:111`. Main has it too. See point 4.

## The six points

| Point | Result |
| --- | --- |
| 1. "Allow" and a withdrawal | Right in every order tried. See below. |
| 2. "Not now", 15 seconds, offline, one question, closed page, somebody else | Right in one case of my own for each. Findings 1, 2 and 5. |
| 3. The renewed session | Right with a sign-out, the same person again, somebody else (also after the app is opened again), and the under-18 switch as in round 2. Findings 3 and 4. |
| 4. The three rows | All three are rightly rows. See below. |
| 5. The tests | None weaker. Twelve changes taken out, each alone: all red. |
| 6. The join, and the trial merge | Green. Nothing clashes. |

### 1. Orders

Two Tilly pages, each with a question that waits. "Allow" on one of them, then a newer withdrawal. For each of the two the test chose when it reached the server and when and how it was answered.

- Ends of each: saved, saved with the answer lost, never reached the server, refused. All 92 orders, each with and without questions asked in between: 184 runs.
- Given up after the limit, then late: the "Allow", the withdrawal, or both. 180 runs.
- After every step: no question went out against the withdrawal. After every end: both pages ask. One new yes sends each waiting question once, and the next questions go out without asking.
- After a refused withdrawal a yes that stands is not blocked.
- The runs can fail: with the change of finding 1 of round 2 taken out they go red, and with that of finding 2 as well.

More cases, all right:

- An older withdrawal that lands after a new yes: the question goes once, and then the person is asked. An older one answered while "Allow" is out: nothing hangs.
- "Allow" on one page, then "Not now" on the other: neither question goes out. "Allow" on both: each goes once.
- After a lost withdrawal in Permissions, an "Allow" whose answer is lost too: asked again, and one more yes ends it. Permissions shows Tilly as on meanwhile, with the line that it couldn't be confirmed.

### 2. One case for each

| What | Case | Result |
| --- | --- | --- |
| "Not now" kept | A second open page, while it is on its way and after it was lost | asks, sends nothing |
| 15 seconds | "Allow" given up, tapped again, and both saved late | the question goes once, the next without asking |
| Offline line | After a lost withdrawal | the line, then the card; nothing goes by itself |
| One question | A typed one and an example, while one waits | one goes; the typed words stay |
| Closed page | Closed while the question waits offline | dropped once, never sent |
| Somebody else | Signs in while a "Not now" is out, which is then lost | no line for them, and their own yes counts |

### 4. The three rows

| Row | Does it send something out today? |
| --- | --- |
| A question on its way | In one narrow case, yes: the question was asked with a yes, the Ask page stays open underneath, and the renewal of the session takes longer than the way to Permissions. When the page is closed first, nothing goes out. The question was asked before the withdrawal, the case is rare, and main does the same. A row, not a major. |
| The microphone | No. The voice sheet reads neither the recorder nor the answer; it only says that voice is coming soon. The recorder module is in the app by now, so the row must be closed before that sheet changes. |
| A saved account | No. See finding 6. |

### 5. The tests

- Taken out one at a time, and red: the changes for findings 1, 2, 3, 4, 5 c, 6, 7, 8, 9, 10 and 11 (both halves) of round 2. Only tests of that point went red.
- Older tests: two assertions changed, both in `tillyStaysOpen.test.tsx`. They look for the new words, and one for the whole line, so it asks for more. None was skipped or taken out. The harness got one more kind of answer, and the list of stores two lines.

### 6. The join and the trial merge

Main is still 37d60549e and the branch holds it, so the branch is the join.

With `origin/claude/pxneeds-fix1-lycl7z` (4335797bb), a private merge, not pushed:

- **Nothing clashes.** Exact resolution: none is needed.
- Two files are changed on both sides and join by themselves: `apps/mobile/src/shell/__tests__/onePersonStores.test.ts` and `docs/OPEN-ITEMS.md`.
- Outside the phone app this piece changes only documents, so the web and API parts of the other piece are not touched by it.

## Tests: pass

The whole phone app once, with nothing beside it, on 9b1976a9e:

    apps/mobile, vitest run     Test Files  190 passed (190)    Tests  2991 passed | 2 skipped (2993)

Then, side by side, on a clean copy of the same commit:

    services/agents, the two cost-map test files  Test Files  2 passed (2)     Tests  61 passed (61)
    apps/mobile types (both tsconfigs)            exit 0
    apps/mobile lint (eslint .)                   exit 0

On the trial merge:

    apps/mobile, the test files of both pieces    Test Files  20 passed (20)   Tests  409 passed (409)
    apps/web, the test files of the other piece   Test Files  7 passed (7)     Tests  179 passed (179)
    apps/mobile types (both tsconfigs)            exit 0

My throwaway tests on 9b1976a9e:

    the orders                                    Test Files  1 passed (1)     Tests  25 passed (25)
    single cases and the session                  Tests  2 failed | 23 passed (25)

The two red ones are findings 3 and 4. With the trial fixes of 1, 2, 3, 4 and 6 together, in private:

    those 25, all of features/ask, the session    Test Files  25 passed (25)   Tests  522 passed (522)

## Not checked

- A phone, a simulator, a browser, the real API or a database.
- The two API test files of the other piece on the trial merge: they need a database.
- The whole phone app on the trial merge: only types and the test files of both pieces.
- The fixes marked "not tried", and a fix for finding 7.
- The app closed while a withdrawal is in doubt. The hand-over names it as a known limit: the server's word counts then.

## Needs a real phone

- The offline line on the Ask page, and beside the sheet's own "You're offline": how it looks, and whether a screen reader says it.
- Android on a network that it reports as without internet although it works (finding 1).
- The lists of rounds 1 and 2 still stand.

## Verdict: yes

May it land: yes. No question goes out against the newest choice in any order tried, and nothing goes out here that main would hold back. Findings 1, 2, 3, 4 and 6 have tried fixes of a few lines each and can follow as one small piece. I would take finding 1 first, because it is new.

## Rows for docs/OPEN-ITEMS.md

Add these. The last one replaces the row "pxrows2-fix2, saved account". The rows "a question on its way" and "microphone" stay as they are, but "By reading, not tried" can go from the first.

| Item | Where | What | Size |
| --- | --- | --- | --- |
| pxrows2 round 3, #1 | `.review/pxrows2-r3.md`; apps/mobile/src/features/ask/useAiGate.tsx:158 | When the phone reports no internet but Plansy answers, somebody without a yes sees "You're offline" on the Ask page and is never asked, so cannot use Tilly there. Fix, tried: show the line only when the read itself failed. | minor |
| pxrows2 round 3, #2 | `.review/pxrows2-r3.md`; apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:113 | A question that waits on the Tilly sheet is lost when the connection goes just before the yes is read. Fix, tried: put the words back into the field. | minor |
| pxrows2 round 3, #3 and #4 | `.review/pxrows2-r3.md`; apps/mobile/src/shell/session.ts:180-191, 222-229 | A change of the account that is being written when the answer of a renewal comes can go back on the page; and the copy on the phone can stay the old one until the next renewal. Fix, tried: compare with the stored person, and write again when it has changed. | minor |
| pxrows2 round 3, #5 | `.review/pxrows2-r3.md`; apps/mobile/src/features/ask/aiConsent.ts:67 | Owner's choice: a "Not now" that our server refused holds only on the page where it was tapped; a page opened later uses the older yes. Fix: ask again then. | minor |
| pxrows2-fix2, saved account | `.review/pxrows2-r3.md`, #6; apps/mobile/src/shell/session.ts:261-266 (`setUser`) | When somebody else signs in while the phone writes a change of the account, the page can show the first person, and the copy on the phone can be theirs too. No call goes out. Fix, tried: after the write, when the sign-in has changed, write the present copy again and stop. | minor |
