# pxU2, round 5, the last: what pxU2-fix4 changed on the phone's night pages

Reviewed commit: `c86b3b608` on the pxU2-fix4 branch. The change alone: against `0169544c8`. Ways to help and the join: against `origin/main`, `780db35d6`.
Checker: a session that did not write it. Report only. Made-up people and places.
This repository is public. A safety fault that is open stands here by page and severity only. The detail is with the owner.

Blockers: 0
Majors: 1 (new with pxU2-fix4)
Minors: 6 (one is new to the record and must be mended before landing, because it turns the tests red by day)

The six majors of round 4 are all closed. In 3.4 million looked-at presses and in 651 real touches, no press on the two pages opened something else. The new rule does what it says. But the way the page keeps its height brings one new fault in one state. By the rule of this check that is a major. The repair is small.

## Majors

1. **Night page; more rarely the Home safe page. Safety, major. New with pxU2-fix4.** Not on `0169544c8` and not on main. Seen in the browser, measured at 320 and 393 with normal and double letters, and repeated with a real finger that scrolls. No test covers it. The place in the code is `SteadyScroll` in `apps/mobile/src/ui/Steady.tsx`.

## Minors

2. **Home safe page, and the lower part of the night page. Safety, minor.** Also on `0169544c8`, where it reached further. Because of it two sentences are not quite so: "What stands still always answers" in `STATUS.md`, and "What stands still is never held" in `.handover/pxU2-fix4.md`. 999 and 112 are free of it now.
3. **From the night page to the Home safe page. Safety, minor.** Also on `0169544c8`. On main other buttons are met in the same way, and they are no better ones. The rule is made for one page at a time, so this change does not touch it.
4. **`apps/mobile/src/features/plan/__tests__/takes.test.tsx`, about line 135. Two tests pass only from midnight to 5 in the morning, Nairobi time.** They look for the word "Tomorrow" with a comma after it. The app writes the comma only in those hours. The rest of the day both are red. It came with an earlier piece of pxU2, not with pxU2-fix4, and the file is not on main. Ask for the word alone, or hold the clock in the test. Do it before landing, or the tests on main are red by day.
5. **Sheets over the night page.** This is row pxU2-fix4 #2, and it stands as written. Of 138 double taps, 13 landed in a sheet that had just opened. On main too.
6. **Landing.** The join with today's main has one conflict, at the top of `STATUS.md`. Both sides added a first section. Keep both. `docs/OPEN-ITEMS.md` joins by itself.
7. **The browser check that came with the change does not look for major 1.** It asks what a press opens, not whether anything is left to see. Add that question when major 1 is mended.

## The questions asked

1. **The six majors of round 4, each by its own trigger and two near forms, with real touches.** All closed. 651 touches in two runs, 0 wrong. The same touches on `0169544c8`: 9 of 148 wrong.

| Round 4 | Now | On main |
|---|---|---|
| 1, Home safe | Closed, 0 wrong | Other presses go wrong in the same moment |
| 2, Home safe | Closed, 0 wrong | The same kind |
| 3, Home safe | Closed, 0 wrong | The same, in part |
| 4, night page | Closed, 0 wrong | Worse |
| 5, night page | Closed, 0 wrong | Not there |
| 6, night page, a way to help lower than on main | Closed, 0 lower | It is the measure |

2. **Moments.** 55 moments: 25 older ones and 30 of my own. Windows 320x568, 393x852 and 430x932. Top and end of the page, normal and double letters. Every button at five points, looked at about every 45 ms, through 100 to 900 ms and beyond.
   - Wrong presses: 0. My tool counted 588 at first. 444 came from a fault in the tool, and the run after its repair gave 0. 144 came from one button that stood there for a single drawing of 23 ms, which nobody can aim at.
   - Is a way held that has not moved? 999 and 112: no, never, where nothing else had stood. The one exception on the pages is minor 2.
   - Is a way held longer than a second? No. The longest was 1.13 seconds after its last move. The part over the second is the time of a few drawings.
   - Double taps on every button, at five points: 138, and 0 wrong on the same page. 13 went into a sheet (minor 5). From one page to the next: minor 3.
3. **The ways to help.** 1,734 pairs against main. 0 stand lower. One kind is not there: "Call", for a place that has only WhatsApp. On main it stands there turned off, and here WhatsApp stands in its place. In sight and in reach in every state: no, see major 1.
4. **The join.** I read `c3053d5f5`, and I also joined the branch with today's main on my own disk. Five files were changed by both sides. Every line of both is there. Nothing is lost.
5. **The new tests.** Red without their change. With the rule taken out, 5 tests of `steady.test.tsx` and the rewritten older test fail. With the older night page, the test of an "I'm home" that did not go fails. No older test is weaker. The rewritten one is stricter.

**Is the branch as a whole safer than main in every place?** No, because of major 1. In every other state I looked at it is safer than main or the same, and in most of them far safer.

## Tests: fail

Two fail, both of minor 4. At `c86b3b608`:

```
apps/mobile, night, plan, ui and the shell
 Test Files  1 failed | 82 passed (83)
      Tests  2 failed | 1868 passed | 2 skipped (1872)
apps/mobile, all other features
 Test Files  132 passed (132)
      Tests  1898 passed (1898)
packages/ui-native
 Test Files  35 passed (35)
      Tests  1443 passed (1443)
takes.test.tsx alone, clock set to about 2 at night in Nairobi:   47 passed
takes.test.tsx alone, clock set to the middle of the day:         2 failed | 45 passed
```

Joined with main `780db35d6`, on my disk only:

```
tests/unit
 Test Files  19 passed (19)
      Tests  172 passed (172)
tsc, apps/mobile and packages/ui-native: exit 0
eslint, apps/mobile/src/ui, night and the changed shell files: exit 0
```

In the browser:

```
the author's own, aim.mjs --touch
320 touches: 0 open something else; 20 points were out of sight; 10 came too late to count; 0 failed
my look, older moments   {"presses":1322606,"moves":1704,"scenes":300,"failed":0}
my look, own moments     {"presses":2053563,"moves":2506,"scenes":360,"failed":0}
my touches, c86b3b608    {"taps":432,"wrong":0,"answered":107,"nothing":325,"unseen":113,"late":19,"failed":0}
my touches, c86b3b608    {"taps":219,"wrong":0,"answered":50,"nothing":169,"unseen":57,"late":6,"failed":0}
my touches, 0169544c8    {"taps":148,"wrong":9,"answered":31,"nothing":108,"unseen":38,"late":2,"failed":0}
double taps              {"taps":138,"wrong":0,"answered":125,"nothing":1,"unseen":253,"late":1,"failed":0,"gone":13,"phone":27}
```

"nothing" is a touch that took no effect, because the place was still waiting. That is what the rule wants.

## Not checked

- A real iPhone or Android phone. How a phone itself treats the kept height, its own large letters, its keyboard.
- A screen reader. The sentence "a screen reader is not held" is not tried.
- A real server. The plan and the night came from made-up answers.
- Double taps that start on a button with a phone number or a text message: the browser stops on them.
- The dark look.
- The author's own 71 moments as one run. 25 of them ran with my tool.
- The whole lint, and the second type setting of the phone app.

## Verdict

May it land: **no**. One new major by the rule of this check, and two tests that are red by day. Both repairs are small: one in `SteadyScroll` with a test, one in `takes.test.tsx`. Nothing else has to change, and a check of those two alone is enough.

## Ready rows for docs/OPEN-ITEMS.md

| Where from | Where | What | When |
|---|---|---|---|
| pxU2-chk5, 2 Jan 2027, #1 | `apps/mobile/src/ui/Steady.tsx`: night page, more rarely Home safe | Safety. The detail is with the owner. Add a test, and add the question to the browser check. | before landing, major |
| pxU2-chk5, 2 Jan 2027, #2 | `apps/mobile/src/features/plan/__tests__/takes.test.tsx` | Two tests of the booking sheet pass only from midnight to 5 in the morning, Nairobi time. Ask for the word "Tomorrow" without the comma, or hold the clock. | before landing |
| pxU2-chk5, 2 Jan 2027, #3 | Home safe page, lower part of the night page | Safety. The detail is with the owner. Not new. Then the sentence in `STATUS.md` is true. | minor |
| pxU2-chk5, 2 Jan 2027, #4 | from the night page to the Home safe page | Safety. The detail is with the owner. Not new, and of the same kind on main. | minor, on main |

The rows pxU2-fix4 #1 (a real phone) and #2 (sheets) stay as they are.
