# pxclosed: a place that is closed for the plan, and a vote that was called off

**This branch lands only after pf20 is on main.** It starts from pf20 (`claude/pf20-fix3-4oxzai`) with `origin/main` (`b6934a8d4`) merged in.

Status: finished
Branch: `claude/pf20-merge-main-b9ycot`
Model and effort: opus, medium

## What changed

**A closed place in a vote plan**

- The card says "closed at the plan's time" when no opening hours overlap the plan. It says "closed for part of the time" only when the place is open for some of it.
- "Lock it now" names each place and why it can't win. It says closed, too small, "doesn't fit everyone's needs", turned down, or "got Passes and nobody in". No person's need, budget or name is said.
- It then gives a way out that is on the web: "Pitch a spot", and "take your pitch back" first when the list is full. The organiser is also told to agree another time, while no time is agreed and no event sets it. It no longer says "Just pick".
- "Just pick" and "Pick another" on a closed place now say it is closed.
- Two result lines said the organiser "can just pick". They now say "add another place".
- Guests see "Closed at the plan's time" or "Closed for part of the time" first on the place's line.

**"I decide"**

- The plan carries a new optional field, `closed` ("all" or "part"). It is left out when the place is open or its hours are not known.
- The organiser sees a warning just above "It's on", and still after it. The button still works, because the choice is theirs.
- Members and guests see one line that the place is closed then.
- A place marked closed (for now or for good) also gets the warning.

**Called off**

- A guest link to a called-off vote plan opens "This plan was called off". It works until two days after the plan's end. The card holds no places, counts, names or organiser.
- A join, vote, answer or new name gets 409 with the same words. So does a signed-in person who tries to join.
- The link picture and the Plans list line say it too.
- An expired, reset or switched-off link is still "expired". Reading the album or the bill of a called-off plan is still 404.

## How the merge was settled

- By `.review/pf20-c2.md` and `.review/pf35a-r1.md`: one count field, `coming`. pf20's `going` is gone from the code and its tests.
- `STATUS.md` has main's entries, then pf20's. I added none.
- The U23 test changed. pf20 expected an empty taste row after a "no", but main now deletes the row, so the test expects no row.
- Eight web snapshots changed in the merge, only in head counts, table size, "1 maybe" and "1 invited".
- pf20's own open findings are not touched.

## Old tests changed on purpose

- Tests that expected 404 `link_gone` on a called-off vote plan now expect the called-off card or 409 `plan_closed`: `guest-routes`, `guest-rules`, `my-data`, `plans-i-decide`.
- `my-data`: a browser that is not on a called-off plan now gets 401, not 404, because the link still opens.
- `screen-claims` U8 and `pf27` have the new words.
- Nine "I decide" web snapshots changed only in generated field ids. Three are new.

## Tests run (changed files and those beside them only)

After the change:

- `huddle-engine`: Test Files 20 passed (20), Tests 272 passed (272)
- `contracts`: Tests 347 passed (347)
- API, new `plans-closed-place.test.ts`: Test Files 1 passed (1), Tests 11 passed (11)
- API guests, album, slots, seats and hidden votes: Test Files 10 passed (10), Tests 152 passed (152)
- API SC-19, shapes B and C, card, coming, re-pick asks, age: Test Files 6 passed (6), Tests 71 passed | 4 expected fail (75)
- API plan rules, screen claims, age, lock line, guests, cancel, restore, ps34, pb5 Tilly: Tests 1 failed | 128 passed (129). The failure was "Too many tries" (the rate limit) while three runs shared one database. `plan-rules` alone: Tests 23 passed (23).
- API `plans-i-decide`: Tests 28 passed (28)
- Scenarios SC-11 to SC-20: Tests 28 passed | 3 expected fail | 10 todo (41)
- Web guest and night: Test Files 35 passed (35), Tests 421 passed (421)
- Web plan views after the snapshot update: Tests 301 passed (301)
- Web "I decide", pf27 and called-off: Tests 38 passed (38)
- Web `pf27fix`: one test failed once in a parallel run. Alone: Tests 49 passed (49)
- Phone `src/features/plan`: Tests 165 passed | 2 skipped (167)
- Types: api, web and phone clean. Lint: clean on the changed api and web files, `huddle-engine` and `contracts`.

On the merge, before the change:

- `services/agents`: Test Files 6 passed (6), Tests 247 passed (247)
- Phone night and plan: 1 failed | 374 passed | 2 skipped (377). The failing file alone: Tests 96 passed (96)

Not run: the full suite, the browser journeys, the page weight check. I did not open the pages in a browser. The web checks read the drawn markup.

## Done when

- **The refusal names the real reason and a way out that exists on the web:** done. A test follows both ways out (another place, another time) to a locked plan, and one follows the full list.
- **"I decide" warns about a closed place:** done on the web, for the organiser, members and guests.
- **Guests read that it was called off:** done for the page, the picture and every change they try.

## Known limits

- People can still vote for a closed place. The card and the guest page now say it is closed.
- The hours are the ones we hold. Hours we don't have give no warning.
- A place marked closed after it was added to a vote plan is not caught unless its hours say so. "I decide" does catch it.
- The phone's "I decide" screens do not show the warning yet. The field is sent.
- A chat app may keep an old link picture for a while.
- An old-style plan (not on the group loop) that is called off still reads as expired on its page.
- `/plans/[id]` may be over the 300 KB first-screen limit once pf20 and main are together. That is pf20's open finding. This change adds a few lines to that page, not measured.

## What is left

- Land pf20 first, then this branch.
- The phone's "I decide" warning.
