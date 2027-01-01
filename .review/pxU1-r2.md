# pxU1, round 2: check of the web pages of a plan and the night, after the repair

Reviewed commit: 2e85bf6ea (`origin/oracle/pxU1-fix1-line`), against `origin/main` 73f414ba8.

The repository is public. An open safety point is written here with page and severity only. The owner has the detail in the closing message of this check.

## In short

- The repair holds. Each major and minor of round 1 that it calls closed is closed, by its own trigger, in a running build.
- The pages now agree on one rule: a night is on until 6am. "I'm home safe" is in the first view all night, at every width, with a title of usual length. "Open the night" is the plan page's one filled button all night.
- Four majors are left. Two are new here, two are on main too. One is about safety and is new: on a phone, something on the night page is further away than on main.
- I tried a small repair for all four in a running build. It works.
- Nobody sees more of anybody than on main.

Blockers: 0

Majors: 4 (two new here, two on main too)

Minors: 9

## Is it the same change as 8b8b4ff61?

Yes. The change from 73f414ba8 to 2e85bf6ea and the change from 1b59547b0 to 8b8b4ff61 have the same files and the same added and removed lines, 5,034 lines each without the pictures. Only the positions in the files differ. No file of the parties piece is in it.

## Majors

1. **major, safety, night page on a phone, during the night.** The owner has the detail.
   - Tried: yes, at 320, 393 and 1440. Seven tests in `night-buttons.test.tsx` ask for the exact order of the box and must follow.
   - Main too: no. New here.
2. **major, safety, night page with no connection.** The owner has the detail.
   - Tried: yes, at 320, 393 and 1440.
   - Main too: yes.
3. **major, night page with no connection, from the planned end until 6am.** `apps/web/app/(consumer)/night/_night/NightView.tsx:114`.
   - What: "Square up" is the one filled button, while people are still on their way home.
   - Trigger: open the night page once with a connection, then again without one, at 1am.
   - Smallest fix: fill "Square up" there only with a connection. With none, no button is filled.
   - Tried: yes, at 320, 393 and 1440.
   - Main too: yes. Main fills "Square up" and a ride as well.
4. **major, a plan in the daytime, from its planned end until 6am.** `apps/web/src/consumer/plan/IDecideHome.tsx:156`; `apps/web/app/(guest)/_components/guest/GuestApp.tsx:408`.
   - What: a sentence that is not so. An "I decide" lunch from 12:30 to 2pm says at 3pm "It's on tonight. No more answers can come in." The guest's link says "Amani's plan is on now." for any lunch.
   - Trigger: a plan from 12:30 to 2pm, opened at 3pm. For the organiser, a friend and a guest.
   - Smallest fix: from the planned end, both say "The planned end has passed." The "I decide" page of a guest already says that.
   - Tried: yes, for those two sentences.
   - The owner's choice, not tried: the tag and the headlines still say "It's on" until 6am after a lunch. They come from the one rule, which does not look at the hour of the day (`apps/web/src/consumer/lib/night.ts`). By reading: a plan that ends after 6am in the morning stays "on" until 6am the day after.
   - Main too: the two sentences no. Main says "This one is over." and "Amani's plan is decided." The tag "It's on" after a lunch: yes.

## Minors

1. **minor, safety, night page on a weak line.** The owner has the detail. Tried: yes, in the same repair as major 1. Main too: no, main has a smaller form of it.
2. **minor, safety, night page at 320 with a very long title.** The owner has the detail. Tried: no. Main too: yes, and worse there.
3. **minor, safety, night page at 320, after a tap that did not go.** The owner has the detail. Tried: no. Main too: yes.
4. **minor, safety, plan page, for up to 15 seconds.** The owner has the detail. Tried: no. Main too: yes.
5. **minor, safety, plan page, during the night.** Something stands 24 lower than on main at 393 and 1440, and 114 higher at 320. The owner has the detail. Tried: no. Main too: no.
6. **minor, safety, night page from 6am.** Further down than on main at 1440, nearer on a phone. The owner has the detail; it is a choice for the owner. Tried: no. Main too: no.
7. **minor, plan page on a slow line.** `apps/web/src/consumer/plan/Decided.tsx:189-256`. When the answer about the place comes late, "Directions" comes in where "Square up" stood. Trigger: hold back that answer only. Fix: keep the room for it. Tried: no. Main too: yes.
8. **minor, night page, the day after.** `NightView.tsx:59`. "The table is booked for 7pm." stands there the next day. The day over it is right, so it misleads nobody. Fix: "was booked". Tried: no. Main too: yes.
9. **minor, plan page opened with no connection.** It says only "You're offline", also when this browser keeps a copy of the night page. Fix: a link to that copy. Tried: no. Main too: yes.

## Point 1: what is called closed

In a production build with made-up answers, at 320, 393 and 1440 unless said.

| Round 1 | Closed? |
| --- | --- |
| Major 1, "It was on" during the night | yes. "It's on" until 5:59, "It was on" from 6:00 |
| Major 2, safety, plan page | yes |
| Major 3, "Now: Booked" | yes. "Not yet: Booked", and no step is the current one |
| Major 4, "No place was chosen" | yes. "Called off" |
| Major 5, safety, night page | yes, as it was written. See major 1 above for what is left |
| Major 6, guest, "That was the night" | yes, from 6:00 only. See major 4 above for the daytime |
| Minor 1, safety, slow line | yes for a slow line. No for a weak one: minor 1 above |
| Minor 2, safety, as the night starts | yes |
| Minor 3, "Going home" after "Afterwards" | yes, it comes before it |
| Minor 4, no word on the missing buttons | yes. "Connect to tell your crew." |
| Minor 5, who may lock | yes. "Share on WhatsApp" is filled and the page says why; "Lock it now" once a friend's vote is known |
| Minor 6, two tags the morning after | yes. "Done" and "It was on" |
| Minor 7, private needs | yes. "Saved. Only you see these" |
| Minor 8, the time line | yes. "You said the time works" |
| Minor 9, a chosen Maybe in dark | yes. 5.29 to 1 |
| Minor 10, letters at twice the size, 320 | yes. Nothing past the edge on the night page, Square up or a decided plan. The tab bar has its row |
| Minor 11, keyboard after a tap | yes. It goes to the line that says the tap went, for all three buttons |
| Minor 12, "Share my plan" after the night | yes. "was at", from 6:00 |
| Minor 13, "Are you coming?" after the end | yes. "Answers are closed." from the planned end |
| Minor 14, the hand-over's table | yes |
| Minor 15, the step "Booked" after the night | open, with its true row (pxU1, #3) |

## Point 2: one plan through every moment

Moments: the day before, the day itself, an hour before, one person there before the start, started, one person there, planned end passed, 1am, 5:59, 6:00, the next day, and called off in each. For the organiser, a friend and a guest.

| Page | The one filled button | Right? |
| --- | --- | --- |
| Plan, before | Book the table (organiser), Directions or Open the night (friend) | yes |
| Plan, night on, until 5:59 | Open the night, for everybody | yes |
| Plan, from 6:00 | Square up | yes |
| Night, before | Directions | yes |
| Night, on | We're here, then I'm home safe | yes |
| Night, planned end to 5:59 | I'm home safe | yes. With no connection no: major 3 |
| Night, from 6:00 | Square up | yes |
| Guest, before and as it starts | I'm coming, until they answer | yes |
| Guest, later | none | yes |
| Called off | none. "Bring it back" for the organiser before the start; "See what's on in Nairobi" for a guest | yes |

- Words: true at every moment for a dinner, but for minor 8. For a daytime plan: major 4.
- The list of plans and the links in Activity follow the same rule. Main dropped a night from the list as soon as one person was there; it stays now.
- Slow line: with each answer held back in turn. No connection: with the page open, and opened without one.

## Point 3: during the night

- "I'm home safe" is in the first view at 320, 393 and 1440 at every moment until 6am, with a title of usual length and a connection. For the rest: majors 1 and 2 and the safety minors. The owner has the detail.
- "Open the night" is the filled button of the plan page at every moment of the night.
- Both ways to reach the venue are open and above "Afterwards" at every moment of the night.
- On a slow line neither "I'm home safe" nor "Open the night" loses its place. On main the second one did.

## Point 4: who sees what

- The change has no file of the API, so every page gets the same facts as on main. The copy of the night kept in the browser has the same fields.
- Guest page: 187 pairs of the same page here and on main. No name and no address shows here that main does not show.

## Tests: pass

The whole web app on exactly 2e85bf6ea, once, alone, with the size check. Exit 0.

```
 Test Files  258 passed (258)
      Tests  3574 passed (3574)
First screens: 67 measured, 0 over 300.0 KB; biggest /plans at 298.9 KB.
```

A first try stopped at once, as the shared packages were not built yet in my fresh copy. That was my set-up, not the change.

The new and changed tests on the sources before the repair (7dc144644): red, as they should be.

```
 Test Files  8 failed | 5 passed (13)
      Tests  60 failed | 545 passed (605)
```

`night-moments` could not load there, as the file with the rule is new. The five green files only got a fixed clock or guard what was right before.

`night-view.spec.ts` in a real browser, on a production build of 2e85bf6ea and of 7dc144644:

```
  39 passed (26.1s)
```
```
  26 failed
  13 passed (35.6s)
```

Older tests: I read every change. They follow new words and places or get a fixed clock. None is weaker.

The repairs I tried, on a scratch copy that is thrown away: the tests of the night, the plan and the guest pages.

```
 Test Files  1 failed | 99 passed (100)
      Tests  7 failed | 1723 passed (1730)
```

All seven are in `night-buttons.test.tsx`. They look for the box's parts in the old order, or for a button in its old place.

## Not checked

- A real phone, a real screen reader, a real server and database. The journey `f04-group-plan` was not run.
- 360 wide: only by `night-view.spec.ts`.
- A bill and an album on the guest's page: my made-up server does not answer those two.
- A guest's own taps with no connection. That code is as on main.
- Whether a reminder or a message to the crew arrives.

## Verdict: may it land: no

By the measure of the brief, major 1 (safety) and major 4 stop it. Both are new here. Majors 2 and 3 are on main too, and the same small repair closes them.

For the owner's choice: apart from majors 1 and 4 the pages are better than main at every point I looked at.

## Ready rows for docs/OPEN-ITEMS.md

If the majors are repaired before it lands, leave out the first four.

```
| pxU1 check 2, major 1 | night page on a phone, during the night | Safety. The owner has the detail. New with pxU1. Tried. | major |
| pxU1 check 2, major 2 (main too) | night page with no connection | Safety. The owner has the detail. Tried. | major |
| pxU1 check 2, major 3 (main too) | `.review/pxU1-r2.md`; apps/web/app/(consumer)/night/_night/NightView.tsx:114 | With no connection, from the planned end until 6am, "Square up" is the filled button. Fill it only with a connection (tried). | major |
| pxU1 check 2, major 4 | `.review/pxU1-r2.md`; apps/web/src/consumer/plan/IDecideHome.tsx:156; apps/web/app/(guest)/_components/guest/GuestApp.tsx:408 | A lunch that has ended says "It's on tonight" and "plan is on now" until 6am. Say "The planned end has passed." (tried). | major |
| pxU1 check 2, the daytime | `.review/pxU1-r2.md`; apps/web/src/consumer/lib/night.ts | A daytime plan keeps the tag "It's on" until 6am the next day. Decide if such a plan is over at its planned end. "I'm home safe" must stay within reach either way. | owner's choice |
| pxU1 check 2, minors 1 to 5 | night page; plan page | Safety. The owner has the detail. Minors 2, 3 and 4 are on main too. | minor |
| pxU1 check 2, minor 6 | night page from 6am | Safety. The owner has the detail. | owner's choice |
| pxU1 check 2, minor 7 (main too) | `.review/pxU1-r2.md`; apps/web/src/consumer/plan/Decided.tsx | On a slow line "Directions" comes in late and takes the place of "Square up". Keep its room. | minor |
| pxU1 check 2, minor 8 (main too) | `.review/pxU1-r2.md`; apps/web/app/(consumer)/night/_night/NightView.tsx:59 | The day after, the night page still says "The table is booked for 7pm." Say "was booked". | minor |
| pxU1 check 2, minor 9 (main too) | `.review/pxU1-r2.md`; apps/web/src/consumer/plan | The plan page opened with no connection does not lead to the copy of the night page this browser keeps. | minor |
```
