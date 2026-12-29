# pxsize-fix1: repair of check round 1

Status: finished
Ran as: sonnet, effort medium (as the brief set it)
Start: `4afb7abb3`. The check report is in `.review/pxsize-r1.md`.

## What changed

1. **The terms step in time (major).** The pages of a signed-in person now wait 4 seconds for the answer
   (`TERMS_PAGE_CHECK_MS`, used in `termsCheck.ts`). Plan and party links keep 3 seconds (`TERMS_CHECK_MS`,
   `useLinkTerms.tsx`, not touched). A comment beside the number says what must arrive in that time, the
   schemas included. Nothing else of the terms step changed.
2. **Test of the light copies.** One more list and one more member.
3. **First-load test.** It now follows the page's imports into ui-web and core.
4. **"Swipe".** "Loading the cards" shows while the view is on the way. After a tap, Enter or Space the
   keyboard goes to the card. It is not taken from somebody who has moved on. The arrow keys leave it on
   the two tabs, because on the card the same keys vote.

`docs/OPEN-ITEMS.md` is not changed: no finding is left open, and the two pxsize rows there are still true.

## Tests run

The whole web app, once on the finished code:

```
 Test Files  235 passed (235)
      Tests  3132 passed (3132)
```

Size check (`first-screen-check.mjs --all`):

```
First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 297.6 KB.
ok   /plans/00000000-0000-4000-8000-000000000000: 258.4 KB of 300.0 KB
```

Types (`tsc --noEmit`, apps/web): exit 0. Lint (`eslint .`, apps/web): exit 0.

New tests, each made red by taking its change away:

```
list and member: each of the three changes, in the copy and in the original   Tests  1 failed | 2 passed (3)   (six runs)
page wait back at 3000                                                        Tests  2 failed | 34 passed (36)
the checking library taken by a ui-web file                                   Tests  2 failed (2)
the loading line removed                                                      Tests  4 failed (4)
the focus on the card removed                                                 Tests  2 failed | 2 passed (4)
```

An earlier whole run had 14 saved drawings differ, from a wrapper element round the two tabs. The wrapper
was removed; no saved drawing was changed.

## Done when

- Finding 1 closed with its test: yes (`test/terms-check.test.tsx`, "how long the answer is waited for").
- Finding 2 closed with its test: yes (`plan/lightContract.test.ts`).
- Finding 3 closed: yes (`plan/plan-first-load.test.ts`).
- Finding 4 closed with its test: yes (`plan/swipeOpens.test.tsx`).
- Plan page 285 KB or less: yes, 258.4 KB.
- Counts in this file, pushed, no test still running: yes.

## Known limits

- The longer wait was not measured again in a real browser. The check report tried 4 seconds there. On a
  still slower line the page goes on as before, and the next opening asks.
- If the file of the swipe view does not arrive, the loading line stays until the page is drawn again, as
  the result card does.
- The walk into core has nothing to follow today: the plan page takes nothing from it.
- `STATUS.md` is not updated: it is not one of this task's files.
- The assigned branch's name does not follow the repository's rule for branch names.

## What is left

Nothing in this task.
