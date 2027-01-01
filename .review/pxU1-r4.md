# pxU1, check 4: the night page on a weak line, the last check

Reviewed commit: db346e0a7 (`pxU1-fix3`), against 51afa33d1 and `origin/main` at 16cf127c3.

Blockers: 0
Majors: 1 (safety)
Minors: 5 (three are safety)

The repository is public. So a safety fault stands here by page and severity only. The owner has the detail in the closing message.

In short: the repair does what it says about slow and failing answers. In 384 cases no way to help came later than on main, and none went away again. One major is left, on the night page. A repair of two lines was tried and closes it.

## Findings

### Majors

1. **Major, safety. Night page.** New with pxU1, and it was there at 51afa33d1 too. This repair does not cause it, and does not close it. Main has another part of it. A repair was tried and works.

### Minors

1. **Minor, safety. Night page.** New here. A marked copy can say something that was so when it was kept and is not so now. Read and seen. A repair was not tried.
2. **Minor, safety. Night page, the first opening in a browser.** Main too, the same. Not tried.
3. **Minor, safety. Night page at 1440.** Known: it is row "pxU1-fix3, #1". Still so. Everything stays in the first view.
4. **Minor. The message to the venue, after the planned end.** `apps/web/app/(consumer)/night/_night/NightView.tsx` (`talk`)
   - Trigger: a plan from 7pm to 10pm, opened between 10pm and 6am. The message ends with "Could you confirm?". There is nothing left to confirm.
   - The day in it is right. Main too: yes.
   - Smallest fix: leave the question out once the planned end has passed. Not tried.
5. **Minor. The hand-over's count.** `.handover/pxU1-fix3.md` says 38 tests are red without the change, 8 of them older. I count 39, 10 of them older, in three runs. All are new or changed tests, so nothing hangs on it.

## Point by point

### 1. Each answer slow, failing and coming back

A production build of each side. The answers about the plan, the choice, the place and the people, alone and together: 8 sets. Each 5, 25 and 60 seconds slow, 503, no line, and back after 20 seconds with and without the browser's own word for it. With and without a saved copy. That is 96 cases at each of 320, 393, 768 and 1440, so 384. Main: the same 96 at 393 and at 1440.

The times are the same at each width. "Never" means: not until the person loads the page again.

| What is wrong | Saved copy | "I'm home safe" from: main | here | The venue's numbers from: main | here |
| --- | --- | --- | --- | --- | --- |
| Plan 5, 25, 60 s slow | yes | 5, 25, 60 s | 1 s | 5, 25, 60 s | 1 s |
| | no | 5, 25, 60 s | the same | 5, 25, 60 s | the same |
| Place 5, 25, 60 s slow | yes | 5, 25, 60 s | 1 s | 5, 25, 60 s | 1 s |
| | no | 5, 25, 60 s | 4 s | 5, 25, 60 s | the same |
| People slow or failing | both | at once | at once | at once | at once |
| All 60 s slow | yes | 180 s | 1 s | 180 s | 1 s |
| | no | 180 s | 124 s | 180 s | 180 s |
| Plan 503, back after 20 s | yes | never | at once | never | at once |
| | no | never | 30 s | never | 30 s |
| Plan no line, back after 20 s | yes | never | 20.5 s, or 30 s without the browser's word | at once | at once |
| | no | never | 20.5 s, or 30 s | never | 20.5 s, or 30 s |
| Place 503 or no line | yes | at once | at once | never | at once |
| | no | at once | at once | never | 20.5 s, or 31 s |

- Later than on main: none of the 384.
- There and then gone again: none, not for the numbers and not for "I'm home safe".
- "I'm home safe" and the numbers stand at one height in all cases of a width.
- The page's own code cut off and then back: "I'm home safe" is there 0.1 s after the line. On main it does not come back within 12 seconds.

On phones and at 768 every way to help stands higher than on main while the night is on. At 1440 see minor 3.

### 2. Taps while the page changes by itself

18 changes at 4 widths, 72 pages. Every place where a button stood was pressed with a real mouse, over and over, in the second after the change. 7,904 presses here, 6,929 on main.

- A button that tells the crew something never took a press meant for another one: 0 here. Main has such cases.
- The line comes back, a slow answer comes, the place comes late, a friend arrives while the night is on: nothing took another one's press. 0 of 2,376.
- For the other changes: major 1.

### 3. The plan page

300 loads of the production build: before the start, while it is on and after the planned end, fresh and again, with answers 0 to 250 ms late. "Open the night" was there each time.

### 4. The day in the message to the venue

19 moments in 3 time zones of the browser, 57 pages: the right day in each. Among them: 00:10, 00:30, 1am, 4am and 5:59 after the night, a plan that starts at 00:30, and New Year's night. See minor 4 for the question at its end.

### 5. New and older tests

New tests are red without their change. Older ones: only `night-buttons.test.tsx` changed, six lines. They follow new words and places, and two ask for more than before. None is weaker. No kept picture changed.

## Tests: pass

The whole web app on db346e0a7, once, in two halves side by side, both exit 0:

```
 Test Files  133 passed (133)
      Tests  1693 passed (1693)
```
```
 Test Files  132 passed (132)
      Tests  2029 passed (2029)
```

The size check, exit 0:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 296.7 KB.
```

`night-view.spec.ts` and `night-steady.spec.ts` in a real browser, on a production build:

```
  87 passed (47.8s)
```

The new and changed tests without the change (8b150084c, with the new file `steady.ts` beside them, not used by the page): red, as they should be.

```
 Test Files  4 failed | 1 passed (5)
      Tests  39 failed | 45 passed (84)
```
```
  20 failed
```

The plan page, 300 loads:

```
fix loads 300 there 300 missing after 5 s 0 page errors 0
```

The tried repair of major 1, on a scratch copy that is thrown away: the same presses, the night and plan tests, and the browser tests.

```
try taps 7629 pages 72        (wrong: 0)
```
```
 Test Files  55 passed (55)
      Tests  1228 passed (1228)
```
```
  87 passed (47.8s)
```

## Not checked

- A real phone, a real screen reader, a real server and database. `f04-group-plan` was not run.
- Types, lint and the cost map.
- The long waits ran on a page clock that was moved on by hand, not for 60 real seconds.
- Main at 320 and 768 for the times. They do not hang on the width here.
- "I decide" in the browser. Its new tests ran.
- The join with main as it is now. Main moved to d05640136 during the check. The two join, but for one conflict in `docs/OPEN-ITEMS.md`. No test ran on the join.
- The tried repair has no test of its own yet.
- Whether Nilay said yes to list 155, which the hand-over asks to check before landing. It is not in the repository.

## Verdict: may it land: no

By the measure of the brief the one major stops it. The tried repair is two lines in two files. With it, and a test for it, I found nothing else that stops the landing.

For the owner's choice: apart from the major and minors 1 and 3, the night page is better than main or the same at every point I looked at.

## Ready rows for docs/OPEN-ITEMS.md

If the major is repaired before it lands, leave out the first.

```
| pxU1 check 4, major 1 (a part on main too) | night page | Safety. The owner has the detail. New with pxU1. Tried. | major |
| pxU1 check 4, minor 1 | night page | Safety. The owner has the detail. New with pxU1-fix3. | minor |
| pxU1 check 4, minor 2 (main too) | night page, first opening in a browser | Safety. The owner has the detail. | minor |
| pxU1 check 4, minor 4 (main too) | `.review/pxU1-r4.md`; apps/web/app/(consumer)/night/_night/NightView.tsx (`talk`) | After the planned end the message to the venue still asks "Could you confirm?". Leave the question out from then on. | minor |
```
