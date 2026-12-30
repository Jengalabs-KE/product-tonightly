# pxU2-fix1: repair of round 1, the phone's pages of a place, an event, a plan, the vote and the night

Status: finished

Model and effort: the ones the brief sets (effort medium), no helpers. The name is left out because this repository does not name tools.
Base: `origin/oracle/pxU2-line` at `cf6fcff1f`, joined with `origin/main` at `c4c1100f9` (it had moved). No conflict.
Report: `.review/pxU2-r1.md`, copied in. Last code commit: `7a7f8feb7`. This hand-over comes after it and changes words only.

## Founder said

Nothing typed in this session beyond the brief.

The orchestrator's session sent one more point while this ran: the rule for a plan that ends in the day. Done, see below.

## What a person sees now

- **Home safe.** "Call 999" and "Call 112" stand right under the header from the first drawing on, in every phase, and never move. What stands under them takes no tap for a moment (0.6 seconds) when it changes. "I'm home" is there all night, asked or not. After 6am it is still there, quieter. Somebody who said it on another phone or on the website is not asked again.
- **The night lasts from its start until 6am**, as on the website. The planned end only changes which button leads.
- **Night page.** "We're here" is filled, with "I'm home safe" right under it, both before anything else. Once it is said, or from the planned end, "I'm home safe" leads. "That's a wrap", "Square up" and "How was…" come from 6am.
- **Plan page.** While the night is on, the filled button is "Open the night". On its day and after 6am the button is there, not filled.
- **A plan that ends in the day** (known end from 6:00, before 18:00) is spoken of in the past from its planned end: "It was on.", "Who was in", "You had a table." The ways home, "I'm home safe" and the call for help stay until the next 6am.
- **A place with no "Book"** has "Call", "Message them on WhatsApp", "Open their website" and "Message them on Instagram", those we have, beside its sentence: on its page, the plan's result, the booking page and the sheet. Also for walk-in and ticket places. Not for a place that is shut or held back.
- **A friend** reads the place's own sentence first and is never offered "Book it": "The organiser books it. You'll see it here."
- **A venue with only WhatsApp** has "WhatsApp" on the night page where "Call" stands.
- **Small ones.** Late ratings keep their room, and failed ones say so with "Try again". A visitor is not told that their votes are safe. The vote and the result load in their own shape. The tag goes under the name at 320 and with large letters. A called-off night has no way there, home check or "Square up". Past words after 6am. "See the booking" while the venue's answer is owed. The ticket price and the place's tabs go under each other with large letters. "Close" and "Swipe through" are 44.

## Findings

| Finding | State | Held by |
|---|---|---|
| 1, home safe | Closed | `night/__tests__/screens` (each phase), and the browser proof below |
| 2, ways to ask a place | Closed | `place/__tests__/book`, `plan/__tests__/takes` |
| 3 and 4, a friend | Closed | `plan/__tests__/takes`, `night/__tests__/screens` |
| 5 to 8, the night | Closed | `night/__tests__/stage`, `night/__tests__/screens`, `plan/__tests__/nightWay` |
| 9, 10, 11 | Closed | `place/__tests__/book` |
| 12, 13, 17, 18, 20 | Closed | `plan/__tests__/nightWay` |
| 14, `STATUS.md` | Joined with today's main | |
| 15, 16 | Closed | `night/__tests__/screens` |
| 19 | Closed | `place/__tests__/book`, `plan/__tests__/nightWay`, the kit's `controls` |
| 21, bottom bar | A row in `docs/OPEN-ITEMS.md` (#1) | |
| 22 | The old hand-over was wrong: 28 of the 35 tests in `takes` are red on the old code, not 21 | |

## The rule

`apps/mobile/src/features/night/logic/stage.ts`, written for the phone and not imported from the website. One table of 47 moments holds the rule and the night page's own phases (`stage.test.ts`). When the website's `lib/night.ts` is in the repository, the same table runs on it too. It is not in this branch, so those 47 are skipped here. I put the website's newest file (`51afa33d1`) in for one run: 95 of 95 passed. Then I took it out.

A table booked for later than the plan's start: the night is on from the plan's start, so the plan page and the night page agree.

## Browser proof, home safe

The app's own web build, with a made-up server from the test fakes, on a slow line. At each frame of the loading, a grid of points over the page was asked which button a tap would press. A fault is a point that changes from one button to another within half a second, or an emergency number that moves.

320, 360, 393 and 430 wide; letters normal and double; 11 states (a day before, its day, close to the start, on, on and asked, on and already said, after the planned end, the morning after, days later, a plan that cannot be read, a lunch that has ended).

- Now: 88 loads, 0 faults, 0 moves.
- The same check on the old code, one state, 8 loads: 8 with a fault. So the check does find it.
- Night page at 320: "I'm home safe" ends at 176 of 740 high, 252 with double letters. Both buttons are in the first view and never cross. Tiles further down do move: row #2. Looked at before the rule for the day was added; those two buttons were not moved by it.

## Tests

On the last code commit:

```
apps/mobile, half 1
 Test Files  105 passed (105)
      Tests  1577 passed (1577)
apps/mobile, half 2
 Test Files  105 passed (105)
      Tests  2046 passed | 49 skipped (2095)
packages/ui-native
 Test Files  34 passed (34)
      Tests  1437 passed (1437)
```

Of the 49 skipped, 47 are the website's half of the table and 2 were there before. Types and lint are clean in both.

New tests on the old code (`cf6fcff1f`), before the rule for the day was added: 74 red.

```
night: screens and stage         32 failed | 143 passed | 29 skipped (204)
plan: nightWay, takes; place     41 failed | 60 passed (101)
kit: controls                     1 failed | 133 passed (134)
```

New tests that are green there too stand as guards: moments where the old code was right already, "no I'm home before the night", and the tag beside the name at 393. The tests for the day, on the commit before that rule: night 5 red of 6, plan 5 red of 7. The two that hold "on" and "over" were right already. The table of moments cannot run there, because it asks for two new names.

The first full run had one failure: a saved picture of the event page's markup. The ticket row may wrap now. It was looked at, saved again, and the half was run again.

Older tests that ask for something else, none weaker:
- "before the night they are at the end": now at the top, in seven phases, from the first drawing.
- "without an ask, Home safe shows no check card": "I'm home" is there, "Not yet" is not.
- "a plan that has not happened has no album": it looks for "Square up", which is there from 6am.
- F19, a page that failed: a member still reads "Your votes and plans are safe."; a visitor does not.
- The event page: also asks that the ticket row may wrap.

## Sentences about home safe

The alert logic, who is told and when, and the held sentences are as they were. I found none that the new places of the buttons make untrue. One new line stands on the night page's "Home safe check" row, after 6am only: "Not said yet that you're home? You can still tell your crew." Please look at it with the held piece.

## Done when

- 1, findings 1 and 5 to 8, and 15: closed with tests. Yes.
- 2, finding 2: closed with tests. Yes.
- 3, findings 3 and 4: closed with tests. Yes.
- 4, the minors: closed with tests; 21 is a row; 22 is said above. Yes.
- Counts are here. Yes. Pushed. Yes. No test or server runs any more. Yes.
- The booking switch is off. No server file, database step or new package. Nobody sees more of anybody.

## Pictures

`.handover/pxU2-fix1/`: 18 pictures, each at 320 and 393, light and dark. Made-up people and places.

## Known limits

- No real phone and no simulator. Letters were doubled in the browser.
- The real server was not used.
- The list of plans has no hours from the server, so a lunch where somebody said "We're here" stays "On now" there until 6am (row #4).
- When a plan cannot be read and no copy is on the phone, Home safe has the numbers and "Try again", not "I'm home" (row #3).

## What is left

Rows pxU2-fix1 #1 to #4 in `docs/OPEN-ITEMS.md`. All minor.
