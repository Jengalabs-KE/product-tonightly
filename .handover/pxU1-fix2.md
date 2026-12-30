# pxU1-fix2: the web pages of a plan and the night, last repair

Status: finished
Run as: model opus, effort medium (as the brief sets it).
Branch: `claude/pxu1-fix2-jusrtf`. It is `origin/oracle/pxU1-fix1-line` (2e85bf6ea) joined with `origin/main` (c4c1100f9). Code tested: d3b0eb235; after it only this file. Nothing on main, no pull request, no workflow started. No server file, no database step, no new package.

## What a person sees now

- **Night page, until 6am:** "I'm home safe", then "Call the venue" and "Message the venue", then "Going home", then the card with the place. All three buttons are in a phone's first view, also at 320 wide. The venue's two are there with no connection too.
- **Night page opened with no connection:** it becomes the live page by itself: when the connection is back, when the page is looked at again, and every 15 seconds.
- **With no connection** "Square up" is never the filled button before 6am.
- **A look at who is there that fails** moves no button on the night page while the night is on. The words and "Try again" stand last.
- **A tap that did not go** says so right under its own button.
- **A plan with a very long name** is written smaller on a phone, so that "I'm home safe" stays in the first view.
- **Plan page:** "Open the night" stands with the headline, much higher than on main. It is also there when the answer about the chosen place fails.
- **A lunch that has ended** is spoken of in the past, on every page of the plan. The ways home stay until 6am.

## The rule for a plan that ends in the day (the phone, pxU2, copies this)

`apps/web/src/consumer/lib/night.ts`. A plan is a daytime plan when its known end is from 6:00 on and before 18:00, by the clock in the city. Decided by the orchestrator; Nilay can change it.

| Stage | From | Until | Words | Ways home, "Open the night" |
|---|---|---|---|---|
| before | | its day | to come | no |
| day | its day | start | to come | "Open the night" is there |
| on | start, or the first "We're here" | planned end | on | yes |
| late (ends at 18:00 or later, or before 6:00) | planned end | 6am | on; "The planned end has passed." | yes |
| ended (ends from 6:00, before 18:00) | planned end | the next 6am | past; "The planned end has passed." | yes |
| over | 6am | | past | no; "Square up" is filled |

The table of moments (test: `night-moments.test.tsx`, for the organiser, a friend and a guest):

| Plan | Moment | Server says | Stage | Tag | Plan page's headline | Guest's headline |
|---|---|---|---|---|---|---|
| Sat 12:30 to 14:00 | Sat 11:00 | locked | day | It's on | It's on | It's on. |
| | Sat 13:00 | locked | on | It's on | It's on | It's on. |
| | Sat 13:59 | happened | on | It's on | It's on | It's on. |
| | Sat 14:00 | locked | ended | Done | It was on | It was on. |
| | Sat 15:00 | happened | ended | Done | It was on | It was on. |
| | Sat 19:00 | booked | ended | Done | It was on | It was on. |
| | Sun 1:00 | locked | ended | Done | It was on | It was on. |
| | Sun 5:59 | happened | ended | Done | It was on | It was on. |
| | Sun 6:00 | locked | over | Done | It was on | It was on. |
| Sat 23:00 to Sun 7:00 | Sun 6:30 | locked | on | It's on | It's on | It's on. |
| | Sun 7:00 | locked | ended | Done | It was on | It was on. |
| | Sun 20:00 | happened | ended | Done | It was on | It was on. |
| | Mon 6:00 | happened | over | Done | It was on | It was on. |

- Ends at 5:59: late. At 6:00: ended. At 17:59: ended. At 18:00: late.
- An end that is only a guess never makes a plan a daytime plan.
- From the planned end no page says "tonight", "on now", "It's on", "coming" or "going". The message to the venue says "we had a plan with you on Sat 5 Dec."
- "I decide": the organiser and a friend read "The planned end has passed. No more answers can come in." A guest reads "The planned end has passed. Answers are closed." The evening plan says the same, no longer "It's on tonight."

## Measured against main

Production builds of both, made-up answers. Top to bottom of the button on the page, in pixels. The first view ends at 507 (320 wide), 791 (393) and 900 (1440).

| Page, moment | Button | 320: main / here | 393: main / here | 1440: main / here |
|---|---|---|---|---|
| Night, started | I'm home safe | 1729-1781 / 339-391 | 1435-1487 / 327-379 | 315-367 / 327-379 |
| | Call the venue | 755-793 / 405-449 | 663-701 / 389-433 | 601-639 / 389-433 |
| | Message the venue | 801-839 / 457-501 | 663-701 / 441-485 | 647-685 / 389-433 |
| | Open a ride home | 1129-1167 / 915-959 | 959-997 / 845-889 | 865-903 / 739-783 |
| | Share my trip, WhatsApp | 1413-1451 / 1235-1279 | 1181-1219 / 1095-1139 | 1009-1047 / 901-945 |
| Night, an hour after the planned end | I'm home safe | 1667-1719 / 339-391 | 1373-1425 / 327-379 | 253-305 / 327-379 |
| | Call the venue | 755-793 / 405-449 | 663-701 / 389-433 | 601-639 / 389-433 |
| | Share my trip, WhatsApp | 1413-1451 / 1189-1233 | 1181-1219 / 1067-1111 | 1009-1047 / 873-917 |
| Night, a name of over 80 letters | I'm home safe | 1857-1909 / 373-425 | 1531-1583 / 361-413 | 315-367 / 327-379 |
| Night, a tap that did not go | the words | 1939-1998 / 405-465 | 1629-1689 / 389-449 | 493-537 / 389-433 |
| Night, one failed look | buttons that move | 2, by 108 / none | 2, by 92 / none | 2, by 92 / none |
| Plan, the night is on | Open the night | 1184-1228 / 629-673 | 986-1030 / 609-653 | 946-990 / 609-653 |
| "I decide" plan, on | Open the night | 1090-1134 / 986-1030 | 1013-1057 / 961-1005 | 903-947 / 903-947 |

Further down than on main while the night is on: maps and rides **to** the venue on a phone, as what brings people home comes first. For somebody still on the way while a friend is there, "Directions" stands right under the venue's buttons.

## Points

1. Majors 1 and 2: done, as tried.
2. Major 3: done.
3. Major 4: done, with the rule above.
4. Safety minors 1 to 5: done, with tests. Minor 6: left, one row (#1). Minor 7: done, "Directions" has its room from the start. Minor 8: done, "was booked". Minor 9: done, the plan page links to the kept copy; its limit is row #2.

**Join with main:** `linkState.ts` keeps both: the light file of pxsize2 and the rule of 6am. The follow-up on `present.ts` is done and its row is gone: `heroTitle`, `closesLine` and `guestStage` live in `cardLines.ts` only.

Nobody sees more of anybody. The alert logic and its sentences are as they were.

## Tests

On d3b0eb235. The whole web app in two halves, side by side, both exit 0:

```
 Test Files  131 passed (131)
      Tests  1666 passed (1666)
```
```
 Test Files  131 passed (131)
      Tests  2016 passed (2016)
```

Production build and size check, exit 0:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 296.7 KB.
```

Types exit 0, lint exit 0. Cost map (`services/agents`, both files):

```
 Test Files  2 passed (2)
      Tests  61 passed (61)
```

`night-view.spec.ts` in a real browser on a production build. The first run on this commit:

```
  1 failed
  66 passed (27.6s)
```

The one red: at 1440 wide the plan page had not drawn "Square up" within 6 seconds. Nothing had moved. It did not come back, and I did not find the cause. The same commit after that: the plan page test 32 times and 40 times, then the whole file twice:

```
  32 passed (24.3s)
  40 passed (28.4s)
  134 passed (48.9s)
```

**Red without the change** (the join alone, 282d20dda, with the new tests):

```
 Test Files  3 failed (3)
      Tests  75 failed | 181 passed (256)
```
```
  23 failed
  44 passed (34.4s)
```

New cases that are green there too guard what was right already or a fault this repair could have brought in: a fault on the server's side does not take the saved copy away; "Ask the crew" says under its own button that it failed; from 6am "Square up" is filled; an end that is a guess; a daytime plan before its planned end; the long name at 360, 393 and 1440, and the failed tap at 393 and 1440. Tests of what is new could be run on the old code only with a stand-in for one new file.

**Older tests that changed,** none weaker: `night-buttons` (the venue's buttons now stand between "I'm home safe" and "Ask the crew", and that is asked for too), `guest-card-lines` (one home for the lines, so it asks that they are the same function; "Picks close at 6pm"), and six pictures of the snapshot in `views` (the two buttons of the plan's card stand before its facts).

## Done when

- 1 to 4 closed with tests or in true rows: yes.
- Measured at 320, 393 and 1440 against main: yes, the table above.
- Whole web app, cost map, types, lint, build, size: yes, counts above.
- 67 first screens under 300 KB: yes.
- Pushed, and no test or server runs any more: yes.

## Known limits

- The list of plans gets no hours from the server, so a lunch stays under "On now" there until 6am (row pxU1-fix1, #1, now says so).
- The journey `f04-group-plan` was not run: there is no database here. Its words and buttons did not change.
- No real phone and no real screen reader.
- When the connection comes back, or a night starts, the night page changes to its live layout, so buttons take new places once.

## What is left

Four rows in `docs/OPEN-ITEMS.md`, "pxU1-fix2, 30 Dec 2026", #1 to #4. #1 is the owner's choice. #4 is for the phone (pxU2).

## Founder said

Nothing typed in this session beyond the brief.
