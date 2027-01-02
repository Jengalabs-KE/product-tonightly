# pxU2, round 2 of 2: the phone app's pages of a place, an event, a plan, the vote and the night

Reviewed commit: `bc79aedbf` on the pxU2-fix1 branch, against `origin/main` at `f6747b16b`. The repair alone: against `cf6fcff1f`.
Checker: a session that did not write it. Report only. Made-up people and places.
This repository is public. A safety fault that is open stands here by page and severity only. The detail is with the owner.

Blockers: 0
Majors: 5 (3 new with this piece, 2 on main too)
Minors: 9 (2 new with this piece, 7 on main too or about the join)

Most of round 1 is closed, and the night rule is right at every moment tried. The two most important things are much better than on main: the emergency numbers are first on Home safe from the first drawing, and "I'm home safe" is first on the night page. The three new majors come from the same move: what was put on top pushed other things down, or away. A small fix for each was tried in a scratch copy.

## Majors

New with this piece:

1. **Night page. Safety, major. New.** `apps/mobile/src/features/night/screens/Night.tsx`. The detail is with the owner. Smallest fix tried in a scratch copy: it works at 320 and 393, and all but one of the 151 tests of the night's pages stay green. That one is about number 2.
2. **Night page of a plan that is called off. Safety, major. New.** Same file. It came with the repair of round 1's number 16. The detail is with the owner. Smallest fix tried: it works. One new test must then ask for something else.
3. **Home safe page. Safety, major. New, the lightest of the three.** `apps/mobile/src/features/night/screens/HomeSafe.tsx`. The detail is with the owner. Smallest fix tried in part: it helps one half.

On main too:

4. **Night page. Safety, major. Main too.** The detail is with the owner. The fix of number 1 closes it as well: tried, none left in 12 loads.
5. **Night page, and the plan page's way to it. Safety, major. Main too.** `apps/mobile/src/features/night/data/useNight.ts`, `apps/mobile/src/features/plan/screens/PlanHome.tsx`. The detail is with the owner. Not tried.

## Minors

New with this piece:

6. **Result page: "See the place" comes to stand where "Open the night" was.** `apps/mobile/src/features/plan/screens/Result.tsx:341`.
   - Trigger: open the result of a plan that is on. The card grows about a second after the first drawing, when the place answers. A tap meant for "Open the night" then opens the place's page. Tried with a real press: so.
   - Nothing is sent and "Back" returns, so it is a minor here.
   - Smallest fix: keep the room of the card from the start, or put the card and the button in `Settle`. Not tried. Main has no "Open the night" there.
7. **The website's half of the table of moments can stay skipped after the website's file arrives.** `apps/mobile/src/features/night/__tests__/stage.test.ts:93`.
   - Trigger: run the test once without `apps/web/src/consumer/lib/night.ts`, add the file, run again in the same folder. It says 47 skipped again, twice. After any change to the test file it says 95 passed. A fresh checkout is not touched by this.
   - Smallest fix: once both pieces are on main, import the file in the plain way. Tried: 95 passed.

On main too:

8. **The booking page asks for an hour that has passed.** `Result.tsx:376`, `apps/mobile/src/features/plan/booking/PlanForm.tsx`.
   - Trigger: a decided plan from 7 to 10pm where nobody said "We're here", nothing booked, at 10:30pm or at 1am. The result says "Book a table for 3" with "Book it myself". The page then writes "Sat 5 Dec at 8:00pm" for the venue. The night page rightly offers no booking then.
   - Smallest fix: no "Book it myself" from the planned end on, as on the night page. Not tried.
9. **"Try their website" with no way to it.** `apps/mobile/src/features/plan/booking/words.ts:136`.
   - Trigger: a place that books by phone or WhatsApp, with no number on record, but with a website or Instagram. The result says "We don't have a number for them, so try their website." Neither that page nor the booking page has a button for it. Every other way of booking has its buttons now.
   - Smallest fix: show `Reach` there too. Not tried.
10. **A place that books by phone and has WhatsApp too is offered WhatsApp only on the booking page, and "Call" only on the night page.** `PlanForm.tsx:143`, `Night.tsx:372`. Fix: both when we have both. Not tried.
11. **Plan page: "Can't make it?" comes to stand where the chat's field was**, when the plan's answer comes. It opens a question first, so nothing is sent. Fix: keep the room. Not tried.
12. **A lunch that is over still has "Call the plan off" on the plan page from 6am the next day**, when nobody said "We're here". Fix: leave it out once the plan is past. Not tried.
13. **The list of plans says "On now" for a lunch that has ended**, when somebody said "We're here". The hand-over says it: row pxU2-fix1 #4. The website has the same limit.
14. **`STATUS.md` does not join with today's main (`16cf127c3`).** Everything else joins. The orchestrator settles it when landing.

## Round 1, each finding

"Seen" is in the app's own web build. "Test" is by its test only.

| Finding | Closed? | How it was tried |
|---|---|---|
| 1, Home safe | Yes | Seen, 320 to 430, normal and double letters, each answer slow, failing and coming back, with and without a saved copy: the numbers never moved and no button took another's place |
| 2, reaching a place | Yes | Seen on the result and the booking page: 7 ways of booking times 4 sets of contacts (all, none, only a phone, only WhatsApp). Only a website or only Instagram: for 4 of the ways, as a friend, and once as the organiser. The place page by its tests. Left: 9 and 10 here |
| 3, a friend's booking page | Yes | Seen for unknown, own site, walk-in and WhatsApp |
| 4, "Book it" for a friend | Yes | Seen, friend and "maybe". They read "The organiser books it. You'll see it here." |
| 5 to 8, the night | Yes, as round 1 put them. New: 1 to 3 | Seen at 34 moments |
| 9, 10, 11 | Yes | Test |
| 12, loading shapes | Yes | Seen on the result, test for the vote |
| 13, a plan's header at 320 | Yes | Seen, nothing cut with normal and double letters |
| 14 | See 14 here | |
| 15 | Yes | Seen |
| 16, called off | Yes, but see 2 | Seen at 9 moments |
| 17, past words | Yes | Seen |
| 18, "See the booking" | Yes | Seen |
| 19, 20 | Yes | Test |
| 21 | A row, minor | |
| 22 | Said in the hand-over | |

## The questions asked

- **The clock.** 34 moments on the night, plan and result pages: before, its day, close to the start, started, one there, all there, planned end passed, no end time, 1am, 5:59, 6:00, next day, two days on, said home, asked by the crew, and a day plan. Called off at 9 of them. Organiser at all; friend and "maybe" at the ones that matter.
- **Can a person say that they are home?** Yes, from the start on, both there and on Home safe. On the night page the button ends at 176 with normal letters and at 306 or less with double, so it is in the first view at every size, also at 320 by 568.
- **Both emergency numbers in the first view of Home safe from the first drawing?** Yes. At every size, with double letters, and when the plan does not answer at all.
- **Can a tap fall on another button while a page loads?** Not on Home safe. On main it could. On the other pages: 4, 6 and 11.
- **Does the plan page lead to the night?** Yes, from its day on. First and filled from the start to 6am. When the plan cannot be read: see 5.
- **Does any page say before 6am that the night is over?** No. A day plan is spoken of in the past from its planned end, as ordered.
- **Is anything that helps further away than on main?** Yes: 1, 2 and 3.
- **The daytime rule.** Done. Every moment of the website's table was opened on the phone: the words and the ways home agree. The same 47 moments run on both rules, 95 of 95 passed. The pages differ in one thing: number 1.
- **Does the message to the venue name the day?** Yes, "Sat 5 Dec at 7:00pm" in the message, the call script and the assistant's own request. "Tonight" is in none. The WhatsApp button of the night page opens an empty chat.
- **Do the venue's numbers stay?** Yes when the place fails or is slow and the phone has a saved copy. Without a copy the button is there and grey until the place answers. As on main.
- **Who is told what, and when?** Unchanged. The files that tell the crew, keep what was not told, and hold the sentences have no change. No server, database or contract change in the piece.
- **Does anybody see more than on main?** No.

Tests: pass

```
apps/mobile, the whole app once, at bc79aedbf, half 1
 Test Files  105 passed (105)
      Tests  1577 passed (1577)
apps/mobile, half 2
 Test Files  105 passed (105)
      Tests  2046 passed | 49 skipped (2095)
packages/ui-native
 Test Files  34 passed (34)
      Tests  1437 passed (1437)
apps/mobile, stage.test.ts with the website's rule (51afa33d1) put in for one run
      Tests  95 passed (95)
```

Types clean in the phone app. Lint clean on the night, plan, place and shared folders.

New tests on the old code `cf6fcff1f`. The new files `stage.ts` and `Reach.tsx` were put in first, or the tests cannot start:

```
night screens   30 failed of 151
night stage     17 failed of 48 (47 more skipped)
plan nightWay   23 failed of 25
plan takes      11 failed of 47
place book      14 failed of 36
kit controls     1 failed of 134
```

The green ones stand as guards. Older tests: none is weaker. Two ask for the opposite on purpose, and the hand-over lists them. The night's screens had 106 test blocks and have 122.

Not checked:
- A real phone, a simulator, and a phone's own large letters. Letters were doubled in the browser.
- The real server. A made-up one from the repository's own test fakes answered.
- The place, event and vote pages in the browser this round: the made-up server does not serve all they need. Their tests ran.
- The website's pages were not built. Its rule was run, and its own table of words was read beside the phone's pages. Its test of the moments did not start here, because its parts were not built.
- Dark was looked at on the night and Home safe pages only, at 320, 360 and 430.
- Each answer slow, failing and coming back was measured at 393 with normal letters. The other sizes were measured with good answers.
- The fixes were tried together, not one by one.

Verdict: may it land: **no**, by the rule of this check: 1, 2 and 3 are new majors. All three are small moves in two files, and 1 closes 4 too. 5 is on main today and need not hold it back. If the owner would rather have the numbers and "I'm home safe" on main at once, the piece as it stands is still better than main on those two, and 1 to 3 can follow the same day. That choice is the owner's.

## Rows for docs/OPEN-ITEMS.md

```
| pxU2-chk2, 30 Dec 2026, #1 | `apps/mobile/src/features/night/screens/Night.tsx` | Safety, new with pxU2. The detail is with the owner. Fix tried; it closes #4 too. | before landing, major |
| pxU2-chk2, 30 Dec 2026, #2 | `apps/mobile/src/features/night/screens/Night.tsx`, a plan that is called off | Safety, new with pxU2. The detail is with the owner. Fix tried. | before landing, major |
| pxU2-chk2, 30 Dec 2026, #3 | `apps/mobile/src/features/night/screens/HomeSafe.tsx` | Safety, new with pxU2. The detail is with the owner. Fix tried in part. | before landing, major |
| pxU2-chk2, 30 Dec 2026, #4 | phone app, night page | Safety. The detail is with the owner. | major, on main |
| pxU2-chk2, 30 Dec 2026, #5 | phone app, night page and plan page | Safety. The detail is with the owner. | major, on main |
| pxU2-chk2, 30 Dec 2026, #6 | `apps/mobile/src/features/plan/screens/Result.tsx` | The card grows when the place answers, and "See the place" comes to stand where "Open the night" was. Keep the room. | minor |
| pxU2-chk2, 30 Dec 2026, #7 | `apps/mobile/src/features/night/__tests__/stage.test.ts` | Once the website's `lib/night.ts` is on main, import it in the plain way, so its 47 moments cannot stay skipped. | minor |
| pxU2-chk2, 30 Dec 2026, #8 | `apps/mobile/src/features/plan/screens/Result.tsx` | From the planned end on, no "Book it myself": the message asks for an hour that has passed. | minor, on main |
| pxU2-chk2, 30 Dec 2026, #9 | `apps/mobile/src/features/plan/booking` (`words.ts`, `PlanForm.tsx`) | A place that books by phone or WhatsApp with no number: "try their website" has no button. Show the ways we have. With both a phone and WhatsApp, offer both. | minor, on main |
| pxU2-chk2, 30 Dec 2026, #10 | `apps/mobile/src/features/plan/screens/PlanHome.tsx` | "Can't make it?" comes to stand where the chat's field was. "Call the plan off" is still there after a lunch that is over. | minor, on main |
```
