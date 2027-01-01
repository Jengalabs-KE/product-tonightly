# pxU1, check 3: the last safety check of the repair

Reviewed commit: 51afa33d1 (`pxU1-fix2`), against main at c4c1100f9. The repair alone: against 282d20dda.

Blockers: 0
Majors: 3 (two are safety)
Minors: 8 (six are safety)

The repository is public. So a safety fault stands here by page and severity only. The owner has the detail in the closing message.

In short: the repair closes all four majors of round 2. Nobody loses a way to help by where it stands on a page. What is left is about weak connections, and one sentence to the venue.

## Round 2, each by its own trigger

In a production build, at 320, 393 and 1440 wide.

| Round 2 | Now |
| --- | --- |
| Major 1, night page on a phone (safety) | closed |
| Major 2, night page with no connection (safety) | closed |
| Major 3, "Square up" filled with no connection | closed: nothing is filled before 6am, and it is from 6am |
| Major 4, a daytime plan that ended said "tonight" and "on now" | closed on the pages of the organiser, a friend and a guest |
| Safety minors 1, 2 and 5 | closed |
| Safety minor 3 | closed, but see minor 4 below |
| Safety minor 4 | closed for its trigger. Another cause is left: minor 1 below |
| Safety minor 6, night page from 6am | open, the owner's choice, has its row |
| Minors 7, 8 and 9 | closed |

## Findings

### Majors

1. **Major, safety. Night page.** New here in part; main has a part of it too. A repair was tried and works.
2. **Major, safety. Night page.** Main too. A repair was tried. It works for two of three causes.
3. **Major, a sentence that is not so. The message to the venue.** `apps/web/app/(consumer)/night/_night/NightView.tsx:155-157`
   - Trigger: tap "Message the venue" before the day of the plan. The message says "we have a plan with you tonight. Could you confirm?". Seen on 3 and 4 December for a dinner on 5 December.
   - It says "tonight" too at noon for a plan from 12:00 to 18:01, at 15:30 for a plan from 15:00 to 18:00, and for a plan at 11:00 with no known end.
   - Why it matters: the venue looks for the wrong evening.
   - Smallest fix: always name the day, "we have a plan with you on Sat 5 Dec".
   - Tried: yes, it works.
   - Main too: yes. Main says "tonight" always. The repair corrected it only for plans that end between 6:00 and 17:59 and for plans that are past.

### Minors

1. **Minor, safety. Plan page.** Main too. A repair was tried and works.
2. **Minor, safety. Night page on wide screens.** New here. Not tried.
3. **Minor, safety. Night page.** New here, and named in the limits of the hand-over. Not tried.
4. **Minor, safety. Night page.** New here. Not tried.
5. **Minor, safety. Night page at 1440.** New here. Not tried.
6. **Minor, safety. Night page before the start.** New here. Not tried.
7. **Minor. Maps and the ride to the venue, on phones, while the night is on.** `apps/web/app/(consumer)/night/_night/NightView.tsx`
   - They stand about 850 to 1,270 px lower than on main, in "Getting there". The hand-over says so.
   - Smallest fix: one "Directions" beside the venue's numbers. Or leave it: the owner's choice.
   - Tried: no. Main too: no.
8. **Minor. "I decide", after the planned end of an evening plan.** `apps/web/src/consumer/plan/IDecideHome.tsx:318` and `:326`
   - Trigger: open it as the organiser between the planned end and 6am. "Ask for a table on WhatsApp" is still there, and asks for a table at a time that has passed.
   - Smallest fix: treat the stage `late` as past in these two places.
   - Tried: no. Main too: no.

Minors 5, 6 and 7 are "further away than on main" by the letter of the brief. I set them as minor for these reasons. In 5 everything stays in the first view. 6 is before the night has started. 7 is the way to the venue, not the way home. The owner can decide otherwise.

## Point by point

1. **Round 2:** see the table above.
2. **Ways to help against main:** 384 pages measured, main and repair. On the plan page nothing is further away and nothing is gone. On the night page, while the night is on, "I'm home safe" is in the first view at each width and moment. On a phone the numbers are much nearer than on main. What is further away is in minors 5, 6 and 7. What moves under a finger is in major 1 and minors 2, 3 and 4.
3. **Daytime, over midnight, ending after 6am:** about 330 pages of plans and nights and 138 guest pages, read by a script against the made-up times. Every way to help is there until 6am, for the organiser and a friend. All sentences are true but for major 3 and minor 8.
4. **Who sees what:** the repair changes no file of the API, the services or the database. So nobody is sent other facts than on main.

## Tests: pass

The whole web app on 51afa33d1, once, in two halves side by side. Both ended with exit 0.

```
 Test Files  131 passed (131)
      Tests  1666 passed (1666)
```
```
 Test Files  131 passed (131)
      Tests  2016 passed (2016)
```

The size check, exit 0:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 296.7 KB.
```

`night-view.spec.ts` in a real browser, on a production build of 51afa33d1:

```
  67 passed (22.6s)
```

The new tests without the repair (282d20dda, with a stand-in for the new file `savedCard.ts`): red, as they should be.

```
 Test Files  4 failed (4)
      Tests  81 failed | 547 passed (628)
```

75 of the 81 are the ones the hand-over names. The other six are the kept pictures of the pages.

```
  23 failed
  44 passed (29.8s)
```

Older tests: the repair changes lines only in `night-buttons.test.tsx` and in six kept pictures. I read them. They follow new places and words. None is weaker.

The repairs I tried, on a scratch copy that is thrown away:

```
 Test Files  53 passed (53)
      Tests  1193 passed (1193)
```
```
  67 passed (22.7s)
```

## Not checked

- A real phone, a real screen reader, a real server and database. The journey `f04-group-plan` was not run.
- Lint and the cost map.
- The repair joined with main as it is now (f6747b16b). Main moved by one commit during the check. That commit changes no web file, and the two join with no conflict. No test ran on the join.
- The tried repairs were not measured at each moment again.
- Whether a reminder or a message to the crew arrives.

## Verdict: may it land: no

By the measure of the brief the three majors stop it. Majors 2 and 3 are on main today. Major 1 is new in part. All three sit in the same few files, and the tried repair is small.

For the owner's choice: apart from major 1 and minors 2 to 7, the pages are better than main or the same at every point I looked at.

## Ready rows for docs/OPEN-ITEMS.md

If the majors are repaired before it lands, leave out the first three.

```
| pxU1 check 3, major 1 | night page | Safety. The owner has the detail. New in part with pxU1. Tried. | major |
| pxU1 check 3, major 2 (main too) | night page | Safety. The owner has the detail. Tried in part. | major |
| pxU1 check 3, major 3 (main too) | `.review/pxU1-r3.md`; apps/web/app/(consumer)/night/_night/NightView.tsx:155 | The message to the venue says "tonight" days before the plan, and for some plans in the day. Always name the day (tried). | major |
| pxU1 check 3, minor 1 (main too) | plan page | Safety. The owner has the detail. Tried. | minor |
| pxU1 check 3, minors 2 to 6 | night page | Safety. The owner has the detail. New with pxU1. | minor |
| pxU1 check 3, minor 7 | `.review/pxU1-r3.md`; apps/web/app/(consumer)/night/_night/NightView.tsx | On phones, while the night is on, the maps and the ride to the venue stand far lower than before. Put one "Directions" beside the venue's numbers, or leave it. | owner's choice |
| pxU1 check 3, minor 8 | `.review/pxU1-r3.md`; apps/web/src/consumer/plan/IDecideHome.tsx:318 | "I decide" still offers to ask for a table after the planned end of an evening plan, until 6am. Treat that time as past. | minor |
```
