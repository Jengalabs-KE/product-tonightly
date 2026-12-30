# pxU1-fix1: the web pages of a plan and the night are true while the night is on

Status: finished
Run as: model opus, effort medium by the brief (the session's own effort setting was low for the last part).
Branch: `claude/pxu1-fix1-p686nk`. It starts from 7dc144644, which already holds `origin/main` (ac1681562). Nothing on main, no pull request, no workflow started. No server file and no new package.

## What a person gets

- **A night is on until 6am.** Every page now says so in the same way: the plan, its tag and steps, the night page, the list of plans, the guest's link and its line in Activity.
- **While it is on, the plan page leads to the night** for everybody. "Square up" leads from 6am.
- **The night page's buttons have an order and fixed places.** The order is in the table below.
- **A plan that was called off says "Called off"** on its night page.
- **The organiser is told why** the page can not say if anybody has voted.

## The one rule

`apps/web/src/consumer/lib/night.ts`, `nightStage()`: before, the day, on, late (the planned end has passed), over (from 6am). The server calls a plan "happened" from the first "We're here", so that word alone never means over.

Test: `night-moments.test.tsx`. It draws each page at 16 moments, for the organiser, a friend, a friend who said maybe, and a guest.

## The one filled button

| Page | When | Button |
|---|---|---|
| Plan, voting, organiser | somebody else has voted and the plan can be locked, or the time is up | Lock it now |
| | before that | Share on WhatsApp |
| Plan, decided | before the day | Book the table (organiser, if it can be booked), else Directions |
| | its day, before the start | Book the table (the same), else Open the night |
| Plan, night on, until 6am | everybody | Open the night |
| Plan, from 6am | everybody | Square up |
| Night, before | | Directions |
| Night, on | until you have said "We're here" | We're here, with "I'm home safe" right under it |
| | after that, or from the planned end | I'm home safe |
| | once you are home | Ask the crew, while somebody is not |
| Night, from 6am | | Square up |
| Guest link, voting | | I'm coming |

## Points

1. **One rule: done.** Majors 1, 2 and 6, minors 6 and 13. The guest's card carries the date or the hours, so the guest's page can know 6am. A card with neither says "The night has started.", true in both cases: row #2.
2. **Majors 3 and 4: done.** Once decided no step is the current one, unless a table is being asked for. `vote-first`, the case "Booked is ticked when booked…", asked for the wrong words and follows. No older test held the words of major 4.
3. **Safety, by page: done.** Plan page: major 2. Night page: major 5, minors 1, 2 and 3. Tests on order and state in `night-buttons.test.tsx`; on view, size and place in a real browser in `e2e/specs/night-view.spec.ts`, at 320, 360, 393 and 1440.
4. **The minors.**
   - 4: with no connection the box says "Connect to tell your crew."
   - 5: "Lock it now" is filled once somebody else has voted and the plan can be locked. The server gives no count before the organiser votes, so the page says: "You see if anyone else has voted once you've voted yourself." Row #3.
   - 7: "Saved. Only you see these". 8: "You said the time works".
   - 9: a chosen Maybe in dark was 4.15 to 1. It is now 4.6 or more on the three dark surfaces, by calculation in a test.
   - 10: Square up and a decided plan stay inside the page at 320 with letters twice the size. The phone's tab bar does not: row #4.
   - 11: after "We're here", "I'm home safe" and "Ask the crew" the keyboard goes to the line that says it went.
   - 12: "Share my plan" speaks of the past from 6am.
   - 14: the table in `.handover/pxU1.md` is put right.
   - 15 keeps its own row (pxU1, #3).

Also found by looking and repaired: from 6am the plan's header says "2 in", no longer "2 coming".

No sentence on who sees what, on money, consent or safety is gone or weaker.

## Tests

At the end, alone, once: `pnpm test` in apps/web (every test, then the size check):

```
 Test Files  254 passed (254)
      Tests  3527 passed (3527)
First screens: 67 measured, 0 over 300.0 KB; biggest /plans at 298.9 KB.
```

Types and lint of the whole web app: clean, both exit 0.

In a real browser, a production build with made-up answers (`night-view.spec.ts`):

```
  39 passed (14.1s)
```

That run used the browser of this machine, with a settings file that is not in the repository.

**Red without the change.** The new tests on the sources of 7dc144644:

- `night-buttons`, `night-moments`, `vote-first` and `night-order`: `98 failed | 107 passed (205)`. Those that pass there are moments at which the old page was right, older cases, and the rule's own cases: its file is new, so there is no old code to run them on. The line on "2 coming" was added after this run and was not run on the old code.
- `night-view.spec.ts` on a build of the old sources: `26 failed`, `13 passed`.

**Older tests that changed.** None is weaker.

- New words or order: `vote-first`, `night`, `night-order`, `time-line`, `selectors`, `views` and its snapshot (29 views, four wordings; one new view), and the journey `f04-group-plan`.
- A fixed clock, as the pages now look at the day: `album.test.ts`, `closed-place`, `guest-words-after`, `why-once`.

## Pictures

`.handover/pxU1-fix1/`, 393 wide, light and dark side by side, each under 150 KB. Made-up people and places. In the guest's pictures the bill and the album say that they did not load: the made-up server does not answer those two.

## Done when

- 1 to 4 closed with tests or in true rows: yes.
- The counts are in this file: yes.
- Pushed, and no test or server runs any more: yes.

## Known limits

- The journey `f04-group-plan` was not run: there is no database here. Only its words were changed.
- Not looked at on a real phone or with a real screen reader.
- /plans has 1.1 KB of room left under its limit.
- After 6am a plan nobody said "We're here" on still shows the three answers (I'm in, Maybe, Can't make it), as before.
- When a night starts, or a friend is the first to say "We're here", while the page is open, the page changes to its layout for the night.

## What is left

Four rows in `docs/OPEN-ITEMS.md`, "pxU1-fix1, 30 Dec 2026", #1 to #4. Row #3 is the owner's choice.

## Founder said

Nothing typed in this session beyond the brief.
