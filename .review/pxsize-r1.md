# pxsize: room on the plan page of the website, check round 1

Reviewed commit: `4afb7abb3`, against `origin/main` `00cdd2d45`. It sits straight on `main`.
Blockers: 0
Majors: 1
Minors: 3 (2 from this work, 1 that `main` has too)
Tests: pass
Verdict: may it land: **no**, not before finding 1 is mended. The mend is one number, and it was tried.

The checker did not write the code. Made-up data only, on this machine only.

## Findings

**1. Major. On some slow lines the terms question now comes too late, where `main` asks in time.**
- Where: `apps/web/src/consumer/session/termsNote.ts:10` (`TERMS_CHECK_MS`, 3 seconds), used in `termsCheck.ts:27`. The change does not touch these files; it changes what has to fit in those 3 seconds.
- Why: the wait starts when the page comes alive. Before, the schemas had arrived by then. Now the page comes alive sooner, and the schemas (about 32 KB) must come inside the 3 seconds, before the question can go out.
- Trigger: a full account with no record of the terms opens a plan on a slow line. Measured in a real browser, 100 ms a round trip:

| Line | `main` | This work |
|---|---|---|
| 35, 40 and 45 KB a second | goes on, 9 of 9 | goes on, 9 of 9 |
| 50 | asked, 5 of 5 | goes on, 5 of 5 |
| 55 and 60 | asked, 4 of 4 | goes on, 4 of 4 |
| 70 | asked, 2 of 2 | asked 1 of 2 |
| 80 and faster | asked | asked |

- What it means: the person gets into the plan without the terms step. The answer is noted, and the next opening asks (tried). Nobody is let through for good on this trigger.
- It is a major by the brief's own line, a guard that comes too late. The harm is small. `main` has the same weakness on slower lines (below 50 KB a second), by its own design.
- The hand-over's line "terms step … load as before" is true of the files, not of the time.
- Smallest fix: 4 seconds in place of 3. **Tried:** the question is asked in time at 45, 50, 55, 60 and 70 KB a second, 10 of 10, so also a little below what `main` reaches. 338 tests in the 20 files that speak of the terms stay green.
- Two things go with that fix. The same number is used for plan and party links, so they would wait up to 4 seconds too; a number of its own for the pages avoids that. And no test ties the wait to the size of what must arrive in it; a line of comment beside the number would help.

**2. Minor. The test that holds the copies to their originals misses three changes.**
- Where: `apps/web/src/consumer/plan/lightContract.test.ts:18` and `:39`.
- Trigger: 26 small changes, each made once in the copy and once in the original. 23 turn the test red on both sides. These three stay green on both sides: which statuses count as a listed option, "maybe" from somebody who waits for approval, and a pitch of one's own that was already replaced.
- Today all copies are right, so nothing is wrong on a screen.
- Smallest fix: one more list, `[gone, { ...gone, status: "replaced", mine: true }]`, and one more member, `member("maybe", false, …)`. **Tried:** all three turn red on both sides, and the file is green without them.
- `main` does not have it: the test is new.

**3. Minor. The guard test does not look into our other packages.**
- Where: `apps/web/src/consumer/plan/plan-first-load.test.ts:55` (`walk`).
- It follows the website's own files and `@tonightly/contracts` only. If `ui-web` or `core` took the checking library, this test would stay green. By reading; none does today. The size check would still see the weight, so nothing slips through to people.
- Smallest fix: a sentence in the test's head that says so. Not tried.

**4. Minor, `main` has it too. "Swipe" on a slow line shows nothing until its file is there.**
- Where: `apps/web/src/consumer/plan/Pitches.tsx:23`.
- Trigger: a tap on "Swipe" with a slow line. 1.9 seconds with no sign that it loads, the same in both builds. Then the card comes, and the keyboard stays on "Swipe".
- Smallest fix: a loading line as the second word of `later(...)`, as the result card has. Not tried.

## 1. The numbers

Measured again with the size check itself (`first-screen-check.mjs --all`), 67 pages before and after.

| Page | Before | After |
|---|---|---|
| the plan page | 299.7 | 258.3 |
| /activity | 297.6 | 297.6 |
| /plans | 297.5 | 297.5 |
| /me/privacy | 294.9 | 294.9 |
| /takes | 294.8 | 294.4 |
| /me | 294.0 | 294.0 |

- Of the 67, only the plan page and /takes changed; none grew. The hand-over has 299.8 before; mine was 299.7.
- The limit is 300 as before. Nothing under `apps/web/scripts`, no package file and no lock file changed.
- Before, one first-load file held the checking library. After, none does.
- The whole page with its later files is 2.7 KB bigger, as the hand-over says (seen in all six plan states).
- "The page is up with 41 KB less" is right. The plan itself does not show sooner, as the hand-over says.

## 1b. The copies

- All seven copies are the same code as their originals once the types are taken out: compared by a script, not by eye.
- 300,000 made-up inputs, one half of them with odd or missing values: the same answer each time, and the same error in the 19,829 cases where the original stops with one.
- `comingOf` gives back the very object it was given, as the original does. No copy changes its input.

## 2. What loads later

Nothing is newly loaded later. Old and new build side by side in a real browser, on made-up plans:

| Tried | Result |
|---|---|
| Six plan states: organiser, member, an older server, every option gone, decided, "I decide" | Same text, same number of elements, no page error |
| Every later file cut, then the line back | Both say "You're offline" with "Try again"; by keyboard, the plan comes |
| "Swipe" tapped twice, on a fast and a slow line | One card, focus stays. See finding 4 |
| Words typed, then the line cut and two buttons tapped | The words stay |
| "I decide" on a slow line | "Loading the plan" shows; the page comes at 9.9 seconds in both |
| A decided plan on a slow line | Both at 10.0 seconds, with the result |

## 3. What guards a person

- The page as the server first sends it: what is drawn is the same, letter for letter (15,554 characters). It holds no plan, no name. The page's data differs only in its shorter list of files.
- Signed out: the same sign-in question in both, nothing of the plan.
- The terms step: finding 1.
- The no to Tilly, a block, a private plan: our server decides what is sent, and neither the server nor these files changed. By reading.

## Always

- The row it closes ("pxagreed check, #6", little room on the plan page) is closed: 0.3 KB of room before, 41.7 after.
- The two rows it leaves are true. The three files named for /activity and /plans are the ones that bring the schemas, for both pages.
- The new tests are red without their change: `Tests  2 failed (2)`, with all ten helpers named in their files.
- No older test changed. Nothing outside the task changed.

## Tests: pass

```
apps/web/src/consumer (all, both groups)   Test Files  74 passed (74)   Tests  1275 passed (1275)
packages/contracts (all)                   Test Files  30 passed (30)   Tests  378 passed (378)
types, apps/web                            exit 0
lint, src/consumer/plan                    exit 0
size check, before                         67 measured, Budget kept
size check, after                          67 measured, Budget kept
```

No test here needs a database. The whole web suite was not run again; the task's own count (3,122 passed) is not in doubt.

## Not checked

- A real phone, and a real slow line: the slow lines were made by the browser.
- A sign-in that changes in another tab while a file loads: no file that deals with it changed.
- A new version of the website that goes out while the page is open: as before, by reading.
- The 4 second fix on a plan or party link, beyond its tests.

## Rows for docs/OPEN-ITEMS.md

If finding 1 is mended before landing, leave the first row out.

| Where from | Where | What | Kind |
|---|---|---|---|
| pxsize round 1, #1 | `.review/pxsize-r1.md`; apps/web/src/consumer/session/termsNote.ts (`TERMS_CHECK_MS`) | On some slow lines the plan page goes on before the terms question is there; the next opening asks. A wait of 4 seconds in place of 3 mends it. | major |
| pxsize round 1, #2 | `.review/pxsize-r1.md`; apps/web/src/consumer/plan/lightContract.test.ts | The test of the light copies misses three possible changes. Two more cases mend it. | test repair |
| pxsize round 1, #3 | `.review/pxsize-r1.md`; apps/web/src/consumer/plan/plan-first-load.test.ts | The test does not look into ui-web or core. The size check still would. | test repair |
| pxsize round 1, #4 | `.review/pxsize-r1.md`; apps/web/src/consumer/plan/Pitches.tsx (`SwipeView`) | On a slow line "Swipe" shows nothing until its file is there. Older than this work. | minor |
