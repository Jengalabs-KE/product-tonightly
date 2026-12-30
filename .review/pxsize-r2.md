# pxsize: room on the plan page of the website, check round 2 (the repair)

Reviewed commit: `352c11bdd`, only the difference from `4afb7abb3`. Timings compared with `main` (`00cdd2d45`).
Blockers: 0
Majors: 1 (finding 1 of round 1: much smaller now, not closed)
Minors: 3 (2 from the repair, 1 that `main` has too)
Tests: pass
Verdict: may it land: **no**, not as it stands. The mend is again one number, 4.5 seconds in place of 4. It was tried.

The checker did not write the code. Made-up data only, on this machine only.

## Findings

**1. Major. In a narrow band of slow lines the terms question still comes too late, where `main` asks in time.**
- Where: `apps/web/src/consumer/session/termsNote.ts:14` (`TERMS_PAGE_CHECK_MS`, 4 seconds), used in `termsCheck.ts:27`.
- Trigger: a full account with no record of the terms opens a plan on a line of about 48 to 52 KB a second. Real browser, empty cache, 100 ms a round trip, 1 KB = 1,024 bytes. How often the terms step came in time:

| KB a second | `main` | The repair | Tried: 4.5 seconds |
|---|---|---|---|
| 45 | 0 of 3 | 0 of 3 | not run |
| 46 | 0 of 5 | 0 of 5 | 1 of 3 |
| 48 | 4 of 8 | **0 of 8** | 6 of 6 |
| 50 | 14 of 15 | **1 of 15** | 6 of 6 |
| 51 | 2 of 2 | **0 of 2** | not run |
| 52 | 5 of 5 | **2 of 5** | 3 of 3 |
| 54 | 2 of 2 | 2 of 2 | not run |
| 55, 60, 70, 80 | 12 of 12 | 12 of 12 | not run |

- The same with a phone-sized and a desktop-sized window, and with one page at a time (the runs at 50 and 51: `main` 4 of 4, the repair 0 of 4).
- Why: at 50 KB a second the answer comes about 4.2 seconds after the page comes alive. The schemas do not have the line to themselves: a font (41 KB), the plan's later files and the menu's page previews share it. The comment beside the number speaks of the schemas only.
- What it means: as in round 1. The person gets into the plan without the terms step, the answer is noted, and the next opening asks. Nobody is let through for good.
- Round 1 tried 4 seconds and saw it in time from 45 up. That could not be repeated here. The figures for `main` agree in both rounds.
- It stays a major by the brief's own line: asked in time wherever `main` asks. The harm is small, and the band went from about 50 to 70 down to about 48 to 52.
- Smallest fix: `TERMS_PAGE_CHECK_MS = 4500`, and name the font and the previews in the comment. **Tried** in a real browser (the last column). In the tests one line has to follow, the one that names both numbers; with 4,300 and 5,000 ms as the two answers beside it, the two terms files are green, 78 of 78.
- What it costs: a line that never answers holds the page half a second longer.

**2. Minor. A party opened from an ended party link can now wait again, or ask, where `main` opens it.**
- Where: `apps/web/app/(guest)/party/_components/PartyGone.tsx:57`, with `termsCheck.ts:27`.
- Why: the link still goes on after 3 seconds, but the question behind it now counts as "in time" up to 4. The party opened from the list looks at the same question a second time.
- Trigger: an ended party link, signed in, nothing noted, and "Open" tapped in the list. Three runs each:

| The answer | `main` | The repair |
|---|---|---|
| comes after 3.5 seconds | the party opens | the terms step comes first |
| never comes | opens in 0.1 seconds | opens in 0.8 seconds |

- No harm: nothing typed is lost, and the step is due anyway. But the comments say that a late answer waits for the next opening.
- Smallest fix: let the caller give the limit to `checkTerms`, 3 seconds from a link. Not tried. With 4.5 seconds in finding 1 the extra wait can be up to 1.5 seconds.

**3. Minor. No test holds a link to its 3 seconds.**
- Where: `apps/web/app/(guest)/_tests/link-terms.test.tsx`, "a poor connection" (it allows up to 4.5 seconds).
- Trigger: the link's wait set to 4 seconds in `useLinkTerms.tsx`. All 42 tests stay green. The new test looks at the two numbers only, not at who uses which.
- Smallest fix: allow less than 3.9 seconds there. Not tried.

**4. Minor, `main` has it too. After a vote by key on the card, the keyboard falls back to the page.**
- Where: `apps/web/src/consumer/plan/SwipeView.tsx` (`key={top.id}`: each card is a new one).
- Trigger: arrow key on the card, then the next card comes. The next arrow key does nothing. The same in both builds.
- It shows more now, because "Swipe" leads the keyboard to the card. Smallest fix: put it on the new card when it was on the old one. Not tried.

## 1. The terms step, the rest of the point

| Tried, three runs each | `main` | The repair |
|---|---|---|
| Record noted in this browser, quick line | plan at 0.5 s | plan at 0.5 s |
| Record at our server, quick line | 0.12 to 0.15 s after the question | 0.12 to 0.17 s |
| The same, 400 KB a second | 0.39 to 0.42 s after the question | 0.40 to 0.41 s |
| No record, quick line | asked | asked |
| The line refuses the question | goes on at once | goes on at once |
| No answer ever | goes on after 3 s | goes on after 4 s, as meant |
| No record, answer after 3.5 s | goes on | asked |
| Plan link, no answer ever | opens after 3 s | opens after 3 s |
| Party link, no answer ever | opens after 3 s | opens after 3 s |
| Plan link, answer after 3.5 s | open, nobody taken away | open, nobody taken away |
| Plan and party link, no record, quick line | asked | asked |

So somebody with a record is held no longer on a quick line, and both links keep 3 seconds.

## 2. Findings 2 to 4 of round 1

- **Finding 2, closed.** Each of the three changes, in the copy and in the original, turns the file red: six runs, `1 failed | 2 passed (3)` each.
- **Finding 3, closed.** The checking library taken by a ui-web file: `2 failed (2)`.
- **Finding 4, closed.** Without the loading line: `4 failed (4)`. Without the focus: `2 failed | 2 passed (4)`. Focus taken always: `2 failed | 2 passed (4)`. Focus also with the arrow keys: `1 failed | 3 passed (4)`.
- The page's wait back at 3 seconds: `2 failed | 34 passed (36)`.

"Swipe" in a real browser, on a quick and on a slow line, the same on both:

| Way | While it loads | Then the keyboard is on |
|---|---|---|
| Tap, Enter, Space | "Loading the cards", keyboard on "Swipe" | the card |
| Arrow key | "Loading the cards" | "Swipe" |
| Tap, then on with Tab | "Loading the cards" | where the person went |
| Tap, back to List, then the arrow key (slow line) | "Loading the cards" | "Swipe" |

`main` shows nothing while it loads and stays on "Swipe". No page error in any run. To know: once the card is there, the left arrow is a Pass and does not go back to "List". That is the card's own rule, and a vote can be changed in the list.

## 3. What else changed, and the size

- Under apps, packages, services and supabase: eight files, all in the repair's own list, four of them tests. No package file, lock file, size script or workflow changed. It merges with `main` without a conflict.
- Size check (`first-screen-check.mjs --all`), limit 300 KB, `Budget kept`:

| Page | Now | Round 1 |
|---|---|---|
| the plan page | 258.4 | 258.3 |
| /activity | 297.6 | 297.6 |
| /plans | 297.6 | 297.5 |
| /me/privacy | 294.9 | 294.9 |
| /takes | 294.5 | 294.4 |
| /me | 294.0 | 294.0 |

## Tests: pass

Run once, on `352c11bdd`: all of `src/consumer/plan`, and the four files of the terms (`terms-check`, `terms-record`, `link-terms`, `follow`).

```
 Test Files  40 passed (40)
      Tests  830 passed (830)
```

The whole run (3,132 passed) is in the repair's hand-over and was not repeated.

## Not checked

- A real phone and a real slow line: the slow lines were made by the browser.
- 4.5 seconds on lines below 46 KB a second. `main` does not ask in time there either.
- Types and lint: the repair's hand-over has them.

## Rows for docs/OPEN-ITEMS.md

If finding 1 is mended before landing, leave the first row out.

| Where from | Where | What | Kind |
|---|---|---|---|
| pxsize round 2, #1 | `.review/pxsize-r2.md`; apps/web/src/consumer/session/termsNote.ts (`TERMS_PAGE_CHECK_MS`) | On lines of about 48 to 52 KB a second the plan page still goes on before the terms question is answered; the next opening asks. 4.5 seconds in place of 4 mends it (tried). | major |
| pxsize round 2, #2 | `.review/pxsize-r2.md`; apps/web/app/(guest)/party/_components/PartyGone.tsx, termsCheck.ts | A party opened from an ended party link can wait up to a second more, or ask for the terms, after the link itself went on. Let a link give its own limit to `checkTerms`. | minor |
| pxsize round 2, #3 | `.review/pxsize-r2.md`; apps/web/app/(guest)/_tests/link-terms.test.tsx | No test fails when a link waits 4 seconds in place of 3. Allow less than 3.9 seconds there. | test repair |
| pxsize round 2, #4 | `.review/pxsize-r2.md`; apps/web/src/consumer/plan/SwipeView.tsx | After a vote by key on the swipe card the keyboard falls back to the page, not to the next card. Older than this work. | minor |
