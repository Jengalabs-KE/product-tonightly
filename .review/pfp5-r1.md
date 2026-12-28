# pfp5: first check of the plan screens (premium feel, group P5)

Round: 1

Reviewed commit: 54426a4af6b0fef50138ce022a7749d578a2fe82, against origin/main ec4f8a8b2

Blockers: 0

Majors: 4

Minors: 13

All paths are under `apps/mobile/src/features/plan/` unless said. "Tried" means a throw-away test on the reviewed commit showed it. Where it says "on main", the same test ran on ec4f8a8b2. The throw-away tests are not committed.

## Majors

1. **"Everyone's in for X" can be untrue, with the success haptic.** `screens/Vote.tsx:114-119`, `logic/agreed.ts:11-15`.
   The screen compares a count of voters with a count of people. The two counts do not cover the same people, or the same moment. Tried, three ways, each time with someone who had not voted:
   - A person votes, then says they can't make it. The server keeps their vote in the totals (`supabase/migrations/20261204130000_g2_01_group_loop.sql:181`, and `setMyState` removes no vote). The screen leaves them out of the people it waits for. So their vote stands in for someone who has not voted.
   - A person joins while the page is open, then I vote last. My vote reads the totals again, not the members. The line stays until the next full read (15 seconds, or 60 when live).
   - A guest who said maybe is not in the people the screen waits for.
   Smallest fix: say only what the totals prove, "Everyone who voted is in for X." (`ui/deck.tsx:38`). To keep the stronger words, show them only when the server says everyone has voted, read together with the totals. Add a test for each of the three cases.

2. **"Time agreed" can stay on screen after the server refused it.** `screens/PlanHome.tsx:274-291`, `data/usePlan.ts:115`.
   The tap writes the agreed time into the plan's shared copy in memory. The way back is the same `patch`, and `patch` does nothing once the page has closed. Tried: tap "Confirm this time", go back, the save fails, open the plan with no internet. The page says "Time agreed: 7:30 – 10pm." The server has no agreed time, and nobody is told. On main the page still asks. With internet the wrong line goes at the next good read. Until then the invite and booking pages read the same copy.
   Smallest fix: keep the shown time in the screen's own state, as "Let in" does, and write the shared copy only from the server's answer.

3. **A new time answer can be shown as given and never sent.** `screens/PlanHome.tsx:248-272`.
   Answers wait in one line, and a call has no time limit. If the first answer never comes back, every later one waits for ever. Tried: tap "Works for me" with no answer from the server, then "Can't make it". The screen says "Can't make it, your answer". Only the first answer was sent, and there is no word about it. On main both were sent.
   The same missing limit leaves Undo (`screens/Pitch.tsx:108`), "Let in" (`screens/Members.tsx:157`) and "Confirm this time" showing a result the server never gave, with no sign that it is still on its way. "Adding…" on a pitch is honest.
   Smallest fix: give these calls the limit the votes already have (15 seconds, `data/outbox.ts`), then put the old state back with the reason. A timed-out answer must also let the next one go.

4. **A refusal that comes after the person left the page is never told.** `screens/PlanHome.tsx:263-271`, `screens/Members.tsx:157-171`.
   Tried for the time answer and for "Let in": tap, go back, the server refuses, open the page again. The old state is there, which is right, but nothing says why. Main did not tell it either, but main never showed the answer as given before the server spoke. Now it does ("Works for me, your answer", "In"), so leaving at once is the normal thing to do, and the action is lost without a word.
   Smallest fix: keep the reason in the plan's shared store (the `note` line that late votes use), cleared with the person, and show it when a page of that plan opens next.

## Minors

1. `screens/PlanHome.tsx:265`: with two fast answers, the first one's error stays under the second one after the second is saved. Same on main. Fix: only the newest tap may set the error, and a saved answer clears it.
2. `screens/PlanHome.tsx:263`: when an answer is saved but the read after it fails, the mark goes away and the old answer shows, without a word. Same on main, but the mark now appears first. Fix: patch the answer in after the save, as pitch, undo and "Let in" do.
3. `screens/PlanHome.tsx:279`: a read that lands between the tap on "Confirm this time" and its answer shows the question again, then "Time agreed" once more. A refusal also writes the old time over whatever that read brought. The fix for major 2 covers both. Read the plan again after a refusal.
4. `screens/Pitch.tsx:58`: while an Undo is on its way, the same place can be pitched again. The server says "Someone already pitched that." and the Undo then lands, so the place is gone. Fix: keep the button off until the Undo is answered.
5. `screens/Pitch.tsx:97`: when a pitch lands, the search box is emptied, also if the person has typed a new word since the tap. Same on main. Fix: empty it only if the word has not changed.
6. `screens/Booking.tsx:72`: a table booked earlier, whose first read failed, gets the settle and the success haptic when the next read works. The words are true. Fix: count it as arrived only from a known booking state, or from the saved mark.
7. `ui/deck.tsx:18`: a screen reader meets "Next: …" before the card in hand. Fix: hide the strip from screen readers.
8. `ui/deck.tsx:38`, `screens/Booking.tsx:178`: "Everyone's in…", "Saving what they said…" and "You're booked." are not announced. Fix: announce them once, as `features/night/ui/spoken.ts` does.
9. `screens/Result.tsx:46-50`: the offline line sits inside a block with its own spoken label, so a screen reader never reads it. Fix: move the line out of that block, or add it to the label.
10. `screens/NewPlan.tsx:285` and `:324`: one event being loaded is announced twice. At `:288-293` the crew shape sits inside a button that still says "Who: pick a crew". Fix: hide the second shape, and say "Loading your crew" in the button's label.
11. `screens/Pitch.tsx:173`: while a new word is looked up, the old results stay and nothing is spoken. Fix: mark the block as busy.
12. `screens/Result.tsx:219`: "Everyone picked the same place." means everyone who is in. Invited people who never answered are not counted. The page already said "Everyone voted" in that case. Fix: use the same words as in major 1.
13. `__tests__/premiumFeel.test.tsx`: no new test covers leaving the page before the answer, a call that never answers, "Confirm this time" refused, or Reduce Motion on a changed block. The first three hid majors 2, 3 and 4.

## What was tried and holds

- **Put back while the page is open:** pitch, undo, time answer and "Let in" go back to the old state, with the reason and one error haptic.
- **Booking:** nothing says "booked" before the server does. A second tap, or a tap on the other answer, sends nothing more: one request for three taps. The sending words live in the open tracker and the saved mark is kept per plan, so one plan's message is not shown on another (read, not tried).
- **Votes before your own:** no totals line and no "Everyone's in" before my own vote. Hidden votes, a closed vote and the join-and-pitch time show no such line (read). My vote taken back removes the line at once.
- **Kept in memory:** `justBooked` and `sharedTitle` are both cleared when the person leaves, and the title is also tied to the account that tapped it. The store list test names both.
- **Reduced motion:** with it on, a changed block fades in and does not travel. With it off, it moves. The result reveal uses the same part, the title does not travel, and presses keep only the dim.
- **Keyboard:** the bottom bar is inside the part of the page that makes room for the keyboard, and `Screen` was not changed. The add-people sheet still shows its own error.
- **What landed before:** keyboard room, one account's pages, "I decide" and the vote totals rule are unchanged, and their tests pass.
- **Existing tests:** none is weakened. The changed line in `screens.test.tsx` is a comment. `onePersonStores.test.ts` gains two lines and loses none. `e2e/walk.mjs` no longer waits for the deciding words, which is right, as they may not show; it still waits for the winner.

## Tests

Run in `apps/mobile` on the reviewed commit. The full suite and GitHub Actions were not run.

`vitest run src/features/plan`:

    Test Files  17 passed (17)
    Tests  266 passed | 2 skipped (268)

The app tests named in the hand-over (`shell/__tests__` onePerson*, arrival, signOut, sessionEnd, frame, made-up-gate, plansy-build, phone*; `ui/__tests__`; `features/u1`):

    Test Files  16 passed (16)
    Tests  324 passed (324)

Together 33 files and 590 passed, the same as the hand-over says.

Type check (`tsc` with `tsconfig.json` and with `tsconfig.node.json`): exit 0, no errors. Lint on `src/features/plan` and `src/shell/__tests__`: exit 0, no errors.

## Needs a phone

- The title moving from its row to its page, and back.
- The feel of presses, haptics, fades, and the result and booking springs.
- Reduce Motion switched on in the phone's settings.
- The vote list with many places: scrolling, reuse of cards, and a vote drawn on the right card. The tests use a plain stand-in for the list.
- The next card's strip on small and large screens.
- The size of each loading shape against what lands.
- The bottom bar with a warning, an error and the button together, with the keyboard open, on a small phone.
- VoiceOver and TalkBack: where the focus goes when a tapped button disappears ("Let in", "Undo").

Verdict: not clean. Four majors to fix, then a second check. No blocker.
