# pxU2, round 1: the phone app's pages of a place, an event, a plan, the vote and the night

Reviewed commit: `44be49abd` on `claude/tonightly-mobile-features-tg2jhz`, against its starting point `0b18db0a8` and `origin/main` at `73f414ba8`. The branch has one newer commit, `c5fd53ce2`. It only fills in the test counts of the hand-over, so this report holds for it too.
Checker: a session that did not write it. Report only. Made-up people and places.

Blockers: 0
Majors: 8 (2 new on this branch, 6 on main too)
Minors: 14

Most of what the hand-over calls closed is closed. Two new majors came with it: number 1 and number 2. The other six were there before.

## Majors

1. **Home safe page. Safety, major. New on this branch.** The detail is with the owner. Smallest fix tried: it works, and one new test must then ask for something else.

2. **A place whose way of booking we do not know: nobody can call or message it any more. New on this branch.** `apps/mobile/src/features/place/PlaceScreen.tsx:403`, `apps/mobile/src/features/plan/booking/PlanForm.tsx:90`.
   - Trigger: open a place that has a phone number, WhatsApp and a website, but no way of booking on record. The page says "We don't know yet how this place takes bookings." It has no button to ask them. The website is plain text.
   - On main, "Book" opened a sheet with WhatsApp, their website and Instagram. The plan's booking page had "Call them". Both are gone, so the organiser of such a plan is only offered "Booked it? Save it here".
   - This can be most places. In this repository only the venue's own page and the admin form fill in the way of booking. I found no place source that does.
   - Walk-in and ticket places lose the same buttons. There it matters less, because the page says what to do.
   - Smallest fix: keep "Book" away, as F4 asks, and put "Call" and "Message them on WhatsApp" next to the sentence when we have the number. Not tried.

3. **A friend's booking page says the organiser will call, also where nobody can book. Main too.** `apps/mobile/src/features/plan/booking/PlanForm.tsx:78`.
   - Trigger: a friend opens the booking page of a decided plan at a walk-in, ticket, own-site or unknown place. It says "The organiser calls or messages the place. Once they save the answer, you'll see it here."
   - The hand-over says a link straight to the form reads "Walk-ins only: just turn up." That is so for the organiser only.
   - Smallest fix: show the place's own sentence first (`noForm ?? words.organiserBooks`). Tried: a friend then reads "Walk-ins only: just turn up.", and the plan tests stay green.

4. **A friend is offered "Book it" on the night page, and cannot book. Main too.** `apps/mobile/src/features/night/screens/Night.tsx:289`.
   - Trigger: a decided plan, nothing booked, the place takes bookings, seen by a friend. The button opens a page that says the organiser books.
   - Smallest fix: "Book it" for the organiser only, and "The organiser books it. You'll see it here." for a friend. Not tried.

5. **Night page. Safety, major. Main too.** The detail is with the owner.
6. **Night page. Safety, major. Main too.** The detail is with the owner.
7. **Plan page. Safety, major. Main too.** The detail is with the owner.
8. **Home safe page. Safety, major. Main too.** The detail is with the owner.

## Minors

New on this branch:

9. **Late ratings push the place page down.** `PlaceScreen.tsx:57`. When ratings take longer than 0.8 seconds, everything under them moves 112 down. A tap on "Tell me if a table frees up" can then land on the ratings. Main kept their room. Fix: keep the room until the answer is in. Not tried.
10. **Ratings that fail are left out without a word.** `PlaceScreen.tsx`. Main said "Couldn't load". A person now thinks there are none. Fix: one short line with "Try again". Not tried.
11. **"Your votes and plans are safe." is also shown to a visitor who is not signed in.** `apps/mobile/src/features/plan/ui/LoadFailed.tsx:11`. They have none. Fix: leave the line out for them. Not tried.
12. **The vote and the result load in the shape of the plan page.** The hand-over says each page has its own shape. The result then turns from light to dark. Fix: a shape for each. Not tried.
13. **At 320 wide with normal letters, the end time in a plan's header is cut** ("7:30 – 10…"), because the tag stands beside it. Fix: put the tag under the name at that width, as is done with large letters. Not tried.
14. **`STATUS.md` does not join with today's main.** Everything else joins. Fix: the orchestrator settles it when landing.

On main too:

15. **Night page. Safety, minor.** The detail is with the owner.
16. **A called-off plan's night page still asks how long the way there takes**, and offers the home check and "Square up". `Night.tsx:317` and `415`. Fix: leave out what is about a night that will not happen. Not tried.
17. **The day after, the pages still speak as if the night is to come**: "It's on." on the result, "The table is booked. See you there." on the booking. Fix: past words once the plan is over. Not tried.
18. **An ask that waits for the venue: the plan's filled button says "See what won"**, not the answer the organiser still has to save. Fix: "See the booking". Not tried.
19. **With letters at twice the size**: "Tickets" and its price run into each other on an event, and at 320 the price is cut; the tabs of a place touch; a plan's name is cut to "Frida…" at 393. Fix: let them go under each other. Not tried.
20. **Two round buttons are 40 high**: "Close" on the result, and "Swipe through" on the vote. F22 asks 44. Fix: 44. Not tried.
21. **The names in the bottom bar are 10 high.** F22 asks 12 or more. The bar is outside this piece. Fix: 12. Not tried.
22. **The hand-over says 21 of the 35 tests in `takes.test.tsx` are red on the old code. It is 28.** They guard more than it says. Nothing to mend in the app.

## Each fault called closed

Looked at in the app's own web build, at 320 and 393 wide, light and dark, with normal letters and letters at twice the size.

| Fault | So? | What was seen |
|---|---|---|
| F4, no "Book" where none is taken | Yes for the organiser, a visitor and a member. Not for a friend's booking page (3) | WhatsApp, phone, own site, walk-in, tickets and unknown. It also took away the way to call (2) |
| F8, what is not known is left out | Yes | See 10 for ratings that fail |
| F10, Save once | Yes | One heart. "Write a Take" is in the Takes tab |
| F13, event | Yes | One filled button, "Get tickets" beside it. "Unconfirmed" was checked by its test only |
| F14, one tag on a plan | Yes | |
| F19, load failed | Yes | Plan, plans, place, event, night. See 11 |
| F20, loading shapes | Partly | Place, event, plan, plans and night: yes. Vote and result: no (12) |
| F21, small capitals | Yes | None left on these pages |
| F22, 12 and 44 | Mostly | Left: rows 1 and 2 of the open items, 20 and 21 here |
| F23, one step is "now" | Yes | "Closes at 5pm", then "The time to vote is up" |
| F24, empty plans | Yes | |
| F25, vote colours | Yes | In: green, 5.0 to 1. Maybe: light purple, 5.8 or more. Pass: grey, 5.0 or more. A tick on In |

## The questions asked

- **One clear thing to press?** Yes on nearly every page and in every state. The rest is in the findings.
- **Reached before, not now?** Calling and messaging a place (2). Nothing else.
- **A sentence about who sees what, money, consent or safety gone or weaker?** None. "Nothing is charged", "Plansy doesn't sell tickets or take a fee", "Kept on this phone only" and "Your crew sees only that you're home" all stand word for word.
- **Does anybody see more of anybody than on main?** No. No server, database or shared contract file changes. Somebody who is not in the plan, and somebody who is not signed in, see the same on both: nothing of the plan, on seven pages.
- **Slow and broken lines.** "I'm home" and "Ask the crew" say what is happening, say it when it failed, and work when pressed again.

## Tests: pass

```
apps/mobile, the whole app, once, at 44be49abd
 Test Files  208 passed (208)
      Tests  3523 passed | 2 skipped (3525)
packages/ui-native
 Test Files  34 passed (34)
      Tests  1436 passed (1436)
```

Types clean in both. Lint clean on the kit and on the four folders of this piece. The app has no size check of its own.

The new tests on the old code `0b18db0a8`:

```
plan/__tests__/takes     Tests  28 failed | 7 passed (35)
plan/__tests__/look      Tests  7 failed (7)
place/__tests__/book     Tests  28 failed (28)
night/__tests__/screens  Tests  4 failed | 117 passed (121)
```

For `takes`, the rule's own file was put into the old code first. Without it the file cannot start.

Older tests: none is weaker. Where one asks for something else, it is the new look or word, and the hand-over lists it.

Not checked:
- A real phone, a simulator, and a phone's own large letters. Letters were doubled in the browser.
- The real server. A made-up one, built from the repository's own test fakes, answered.
- An unconfirmed event in the web build: the made-up server does not serve one. Its test covers it.
- Notifications, and the web page a guest opens from a link. That page is not in this piece. In the app a guest is asked to sign in.

Verdict: may it land: **no**. Mend 1 and 2 first; they are new and both are small. 3 is one line and was tried. 4 to 8 are on main today, so they need not hold this piece back, but the safety ones should be next.

## Rows for docs/OPEN-ITEMS.md

```
| pxU2-rev, 30 Dec 2026, #1 | phone app, Home safe page | Safety, new with pxU2. The detail is with the owner. | before landing, major |
| pxU2-rev, 30 Dec 2026, #2 | `apps/mobile/src/features/place/PlaceScreen.tsx`, `plan/booking/PlanForm.tsx` | A place whose way of booking is not known has no way to call or message it. Put "Call" and "Message them on WhatsApp" next to the sentence when we have the number. | before landing, major |
| pxU2-rev, 30 Dec 2026, #3 | `apps/mobile/src/features/plan/booking/PlanForm.tsx` | A friend reads "The organiser calls or messages the place" where nobody can book. Show the place's own sentence first. | major, on main |
| pxU2-rev, 30 Dec 2026, #4 | `apps/mobile/src/features/night/screens/Night.tsx` | A friend is offered "Book it" and cannot book. Organiser only. | major, on main |
| pxU2-rev, 30 Dec 2026, #5 | phone app, night page (two), plan page, Home safe page | Safety, four majors. The detail is with the owner. | major, on main |
| pxU2-rev, 30 Dec 2026, #6 | `apps/mobile/src/features/place/PlaceScreen.tsx` | Late ratings push the page down 112; ratings that fail are left out without a word. | minor |
| pxU2-rev, 30 Dec 2026, #7 | `apps/mobile/src/features/plan/ui/LoadFailed.tsx` | "Your votes and plans are safe." is shown to a visitor who has none. | minor |
| pxU2-rev, 30 Dec 2026, #8 | `apps/mobile/src/features/plan` (vote, result) | F20: both load in the shape of the plan page. | minor |
| pxU2-rev, 30 Dec 2026, #9 | plan header; event tickets; place tabs | Words cut or touching at 320, or with letters at twice the size. | minor |
| pxU2-rev, 30 Dec 2026, #10 | night page, result, booking, plan bar | Words of a night to come on a plan that is called off or over; "See what won" while the venue's answer is owed. | minor, on main |
| pxU2-rev, 30 Dec 2026, #11 | result "Close", vote "Swipe through", bottom bar | F22: 40 high, and names 10 high. | minor, on main |
| pxU2-rev, 30 Dec 2026, #12 | phone app, night page | Safety, minor. The detail is with the owner. | minor, on main |
```
