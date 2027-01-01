# pxU1, round 1: check of the web pages of a plan, the vote and the night

Reviewed commit: 7dc144644, against its starting point 1b59547b0 and `origin/main`.

`origin/main` was at ac1681562 when I looked. The starting point stands on top of it and was not yet on main. Where I say "main", I ran the starting point.

The repository is public. An open safety point is written here with page and severity only. The owner has the detail in the closing message of this check.

## In short

- The pages are much calmer, and the vote is near the top. "I'm home safe" is now in the first view of the night page. Nobody sees more of anybody than before.
- The plan page speaks as if the night were over while it is still going on. That is the main thing to repair.
- I tried the smallest repair for four of the six majors in a running build. They work.

Blockers: 0

Majors: 6 (five new here, one on main too)

Minors: 15

## Majors

1. **major, plan page, during the night.** `apps/web/src/consumer/plan/Decided.tsx:185`, `:198`; `apps/web/src/consumer/plan/words.ts:78`.
   - What: the page says "It was on" while the night is on.
   - Trigger: one person has said "We're here", or the planned end has passed and it is not yet 6am. For the organiser and for a friend.
   - Smallest fix: over only when `nightIsOver(plan)` and not `onTheNight(plan)`. Keep the old test for the words "Booked it? Save it here".
   - Tried: yes. "It's on" until 6am, "It was on" after that.
   - Main too: no. Main says "It's on".
2. **major, safety, plan page, during the night.** Same lines and `:191`. The owner has the detail.
   - Smallest fix: the same as for 1. Tried: yes. It also makes the hand-over's own table true again ("Plan, on the night").
   - Main too: no.
3. **major, plan page, the steps.** `apps/web/src/consumer/plan/PlanHeader.tsx:29`, `:91`.
   - What: a decided plan with no table says "Now: Booked" to a screen reader and marks "Booked" as the current step. Nothing is booked.
   - Trigger: any decided plan at a place that takes a table, before one is booked.
   - Smallest fix: once decided, no step is the current one, unless a booking is being asked for. "Booked" then reads "Not yet: Booked".
   - Tried: yes, for a decided and a booked plan. A plan that is being booked was not tried.
   - `_tests/vote-first.test.tsx:66` asks for the wrong words and must follow. So must the snapshot of `views`.
   - Main too: no. Main says "Now: Decided".
4. **major, night page, called off.** `apps/web/app/(consumer)/night/_night/NightView.tsx:150`; `_night/load.ts:41`.
   - What: the page says "No place was chosen" for a plan that had its place and was then called off. The plan's own chat names the place.
   - Trigger: decide, then call off, then open the night page.
   - Smallest fix: say "Called off" there. The page can not know if there was a place, as it does not ask. Tried: yes.
   - Main too: no. Main says "Place to be confirmed", which is not right either.
5. **major, safety, night page, from the planned end until 6am.** `NightView.tsx:206`, `:280`. The owner has the detail.
   - Smallest fix: told to the owner. Tried: no.
   - Main too: no.
6. **major, guest link page, during the night.** `apps/web/app/(guest)/_components/guest/GuestApp.tsx:401`, `:402`, `:428`.
   - What: the guest reads "That was the night", and that the plan has happened, when the night has just begun.
   - Trigger: one person has said "We're here".
   - Smallest fix: these words only from 6am the next morning. The guest's card must carry enough to know that. Tried: no.
   - Main too: yes, word for word. This piece did not cause it, and it can land without it.

## Minors

1. **minor, safety, night page on a slow line.** The owner has the detail. Tried: no. Main too: no.
2. **minor, safety, night page as it starts.** The owner has the detail; it is a choice for the owner. Main too: no.
3. **minor, night page from the planned end.** `NightView.tsx:280`. "Going home" comes after "Afterwards" (Square up, Share my plan). "Share my trip" stands at 1,097 on a phone, 1,051 on main. Fix: Going home before Afterwards until 6am. Not tried.
4. **minor, night page with no connection.** `NightView.tsx:105`, `:141`. The first box is "On the night", and it holds one line only: "Words only. Plansy never asks where you are." It does not say why the buttons are missing. Fix: one line, such as "Connect to tell your crew." Not tried. Main too, lower on the page.
5. **minor, plan page, who may lock.** `apps/web/src/consumer/plan/mainButton.ts:7`, `:26`. A friend has voted, the organiser has not: the filled button stays "Share on WhatsApp". The hand-over says "Lock it now" once votes are in. "Lock it now" is there, grey. Cause: the organiser does not see the totals before voting. Settle which is meant. New here.
6. **minor, plan page the morning after.** `PlanHeader.tsx:77`. The tag at the top says "It's on", the box below says "It was on". Fix: the same rule for both. Not tried. New here.
7. **minor, plan page, private needs.** `apps/web/src/consumer/plan/PlanSections.tsx:285`. The closed row does not show that something is saved. Main showed the filled form. Fix: "Saved. Only you see these". Not tried. New here.
8. **minor, plan page, the time line.** `PlanSections.tsx:171`. "You said it works" does not say what works, for a person who sees the page. The heading is for screen readers only. Fix: "You said the time works". Not tried. New here.
9. **minor, plan page in dark, a chosen "Maybe" in the list of places.** `apps/web/src/consumer/plan/plan.css:70`, `:150`. Words on fill are 4.15 to 1, under 4.5. Seen at 320, 393 and 1440. Fix: a lighter fill. Not tried. New here.
10. **minor, letters at twice the size, 320 wide.** Square up goes 118 past the edge and "Custom" is out of view (`_night/SquareUpView.tsx:150`). Main too (120). The plan page moves sideways by 17 to 29 once decided, with no button out of view. Main too (15 to 27). The night page and the vote are repaired here: main went 222 and 105 past the edge.
11. **minor, keyboard, night page.** After "I'm home safe" and after "Ask the crew" the keyboard falls back to the top of the page. Fix: put it on the line that says it went. Not tried. Main too.
12. **minor, night page, "Share my plan" after the night.** The words still say where the person will be. Main too.
13. **minor, guest link page after the end.** A decided plan whose time has passed still asks "Are you coming?" when nobody said "We're here". Main too.
14. **minor, guest link page while voting.** "I'm coming" is filled. The hand-over's table says there is no filled button. The page is as on main. Put the table right.
15. **minor, a plan with a table after the night.** The step "Booked" is left out. Known, with its own row (pxU1, #3).

## Point 1: what it calls closed

Looked at in a production build with a local database, at 320, 393 and 1440, light and dark, and with the keyboard.

| Point | So? |
| --- | --- |
| 0. A held arrow is one vote | yes: one vote here, three on main |
| 0. After the last card a new pitch leaves the keyboard alone | yes |
| 1. Night page, order by phase | yes, but for major 5 |
| 2. F2, the vote at the top | yes: the box starts at 411 on a phone, or 439 when the closing time takes a second line. Main: 1,157 for a friend |
| 2. Private needs and settings as rows | yes. They open with the keyboard, keep what is being typed, and save |
| 2. Every sentence on who sees what is kept | yes |
| 3. F15, F17 | yes |
| 3. F16 | all but price and area for a guest, which has its row (pxU1, #1) |
| 4. F25, F14 | yes, but for minor 9 |
| 4. F23 | the closing time and the hours: yes. The steps: no, major 3 |
| 5. F19, F20, F21 | yes |
| 5. F22 | yes, but for minor 9. Shared parts have their row (pxU1, #2) |
| One filled button for each state | yes in every state I walked. Not the one in the table: major 2, minors 5 and 14 |

At normal letter size nothing goes past the edge at the three widths, and I found no words under 12.

## Point 2: the walk

Organiser, friend and guest. Plans: alone, no votes, votes in, no places, one place, decided, booked, on, on with somebody there, just over, the morning after, last week, called off, ran out of time. Everything main offers can still be reached. The seats work as on main: the limit, the line, a seat that is kept, with "Take the seat" as the only filled button. So does the organiser's note.

## Point 3: safety

- "I'm home safe" is at 265 on the night page at every width. Main: 1,411 at 320, 1,753 at 393, 315 at 1440. Five steps of the tab key, 19 on main.
- Nothing lies on top of it.
- It works while the rest is still loading. When the sending fails, the page says so, and the second try works.
- Asking the crew works, and all its sentences are kept.
- Not all is well: majors 2 and 5, minors 1 to 4.

## Points 4 and 5: sentences, and who sees what

- No sentence about who sees what, money, consent or safety is gone or weaker. I compared main and the piece page by page.
- Nobody sees more of anybody than on main. A person who is not in the plan gets "We can't find that plan" on the plan, the night and the booking. A guest gets the same data as on main.

## Tests: pass

The whole web app, once, on the reviewed commit:

```
 Test Files  252 passed (252)
      Tests  3357 passed (3357)
```

Its size check, once:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /plans at 298.4 KB.
```

The new tests on the starting point, without their change:

```
 Test Files  5 failed (5)
      Tests  24 failed | 6 passed (30)
```

- The six that pass there are older cases, or guard what did not change. `vote-first` can not load there, as its helper is new.
- The older tests that were changed follow the new words and places. I read the changes: none is weaker.
- `vote-first` line 66 holds major 3 in place. No test asks what the plan page says between "We're here" and 6am.
- With the four tried repairs the types are clean. `vote-first` line 66 and the snapshot of `views` go red, as they ask for the words as they are now.

## Not checked

- A real phone, and a real screen reader. I read the words that a screen reader is given.
- The browser journey of the group plan, lint, and the types of the reviewed commit as it stands. The builder reports all three clean.
- A cancelled event, or a place that has closed for good, as the chosen place: by reading and by its tests only.
- A plan whose booking is being asked for right now, and a table later than the plan's own end. By reading, the second can meet major 1 too.

## Verdict

May it land: **no**. Majors 1 to 5 are new here. All are small changes in four files, and four of them are tried or share a tried repair. Major 6 is on main too and need not hold it.

## Rows for docs/OPEN-ITEMS.md

For what is left after the repair. Majors 1 to 5 get no row if the next round closes them.

```
| pxU1 check, r1, major 6 (main too) | `.review/pxU1-r1.md`; apps/web/app/(guest)/_components/guest/GuestApp.tsx:401 | The guest's page says "That was the night" as soon as one person says "We're here". Say it only from 6am the next morning; the guest's card must carry enough to know that. | major, before the public launch |
| pxU1 check, r1, minors 1 and 2 | web app, night page | Two safety points. The owner has the detail. | minor; the second is the owner's choice |
| pxU1 check, r1, minor 3 | apps/web/app/(consumer)/night/_night/NightView.tsx:280 | From the planned end until 6am, put "Going home" before "Afterwards". | minor |
| pxU1 check, r1, minor 4 (main too) | apps/web/app/(consumer)/night/_night/NightView.tsx:105 | With no connection the box "On the night" does not say why its buttons are missing. One line. | minor |
| pxU1 check, r1, minor 5 | apps/web/src/consumer/plan/mainButton.ts:7 | A friend has voted and the organiser has not: the filled button is "Share on WhatsApp", not "Lock it now". Settle which is meant. | minor |
| pxU1 check, r1, minor 6 | apps/web/src/consumer/plan/PlanHeader.tsx:77 | The morning after, the tag says "It's on" and the box says "It was on". One rule for both. | minor |
| pxU1 check, r1, minors 7 and 8 | apps/web/src/consumer/plan/PlanSections.tsx:171, :285 | Two short words: "You said the time works", and a sign on the closed row that private needs are saved. | minor |
| pxU1 check, r1, minor 9 | apps/web/src/consumer/plan/plan.css:70, :150 | A chosen "Maybe" in dark is 4.15 to 1. It needs 4.5. | minor |
| pxU1 check, r1, minor 10 (main too) | apps/web/app/(consumer)/night/_night/SquareUpView.tsx:150; the plan page | Letters at twice the size, 320 wide: "Custom" is out of view on Square up; a decided plan moves sideways by up to 29. | minor |
| pxU1 check, r1, minor 11 (main too) | apps/web/app/(consumer)/night/_night/NightView.tsx | After "I'm home safe" or "Ask the crew" the keyboard falls back to the top of the page. Put it on the line that says it went. | minor |
| pxU1 check, r1, minors 12 and 13 (main too) | apps/web/app/(consumer)/night/_night/links.ts:110; the guest link page | After the night, "Share my plan" still says where the person will be, and the guest is still asked "Are you coming?". | minor |
```
