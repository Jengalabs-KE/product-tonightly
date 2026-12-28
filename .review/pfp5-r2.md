# pfp5: second check of the plan screens, and the three layout repairs

Round: 2

Reviewed commit: 3aa19c043f8a215f9fef3106dd843b368d7dc623, what was added since 54426a4af and what it reaches (it holds main 4db071e55)

Blockers: 0

Majors: 1

Minors: 9

Plan paths are under `apps/mobile/src/features/plan/`. "Tried" means a throw-away test, or a drawing in a desktop browser, on the reviewed commit showed it. None of that is committed.

## Major

1. **A kept refusal can say "wasn't saved" about something that was saved.** `data/usePlan.ts:206` (told without looking at newer tries), `:200` (only a late yes takes it back), `:311` (votes), `data/told.ts:22`.
   The new line is kept per change, but nothing ties it to the newest try or to what the plan now holds. It stays until it is tapped away. Tried, five ways, each with the right state on the same page:
   - **Time answer.** An older call gives up after a newer one was saved. The page says "Your time answer wasn't saved." The button says "Works for me, your answer", and the server has it.
   - **Let in.** The same: "… wasn't let in." The person is in.
   - **Vote.** A refused vote is told. The person votes again and it is saved. "Your vote wasn't saved." stays, because `vote` never clears its own line. `told.ts` promises that a new try does.
   - **Undo.** Two calls for one pitch: the first lands, the second is refused because the pitch is gone. The page says the place "is still in the plan". It is not.
   - **Lost answer.** The server saved the time answer but its reply never came. The next read shows the answer as given, with "wasn't saved" beside it.

   Why it is a major: after a person leaves and comes back, the page shows the old state while the first call is still out. Tapping again is then the normal thing to do. Main never told such a line, so this is new.
   Smallest fix, three parts:
   - Give each try of a change a number in `data/told.ts`, per account, plan and change. Only the newest try may tell. A try that is saved clears the line.
   - `vote` clears the "vote" line when it starts, as `ask` does.
   - After a refusal or the limit, wait for the read that already follows. Tell only if the plan does not hold the change. If that read fails too, say what is known: "We couldn't check if your time answer was saved."

   Add a test for each of the five.

## Minors

1. `screens/Members.tsx:164`: two people let in, both past the limit, then a late yes for one. The reason goes for both, as the words are the same, and the other person is back at "Let in" without a word. Tried. Fix: keep the reason per person.
2. `screens/Pitch.tsx:116`: Undo past the limit, tapped again at once, both reach the server. The pitch goes, and "You have no such pitch in this Plan." stays in red. Tried, with the server's own rule. Fix: a refused Undo whose pitch is gone after the read is a success.
3. `screens/Pitch.tsx:92`: the same place pitched again from a reopened page, while the first call is out, tells "… wasn't pitched. Someone already pitched that." It was this person, and it is in the list. Tried. The fix for the major covers it.
4. `screens/Members.tsx:162`, with `apps/api/src/modules/plans/routes.ts:595`: "Let in" tapped again after the limit is safe for the list (one row, tried), but the server writes the "you're in" notice twice. Read, not tried. Fix, on the server: write it only when the person was not in yet.
5. `ui/parts.tsx:265` (`NoteLine`): only a screen reader hears "Tap to dismiss". Nothing shows it to the eye. Fix: a small x at the right.
6. `ui/parts.tsx:265`, in the bottom bar: with the smallest phone and the largest text the line takes the page. At 320 by 568 with text at 2 and 48 points kept at the bottom, one line leaves 121 points to scroll in on the plan and people pages, and 23 on the vote page. Two lines leave none, and "Open the plan" slips under the phone's own buttons. One tap on the line gives it all back, so nobody is stuck for good, but see minor 5. At text 1 and 1.5, and at 390 wide, there is room. Fix: put the line in the part of the page that scrolls.
7. `data/told.ts:34`: two kept lines repeat the same "We can't reach Plansy right now…". Fix: say the shared reason once.
8. `apps/mobile/src/ui/index.tsx:126`: the estimate of word widths is a little small for numbers in a wide font. With Inter, 390 wide, text at 1.5, the spend tab "2–4,000" breaks after the dash. With Roboto it does not. Fix: count digits as 0.64.
9. Left from round 1 and still open: minor 5 (the search box is emptied though a new word was typed), minor 11 (results not marked as busy) and no Reduce Motion test on a changed block.

## What was tried and holds

**1. The four old majors, by their own triggers**
- **The moment:** a late joiner, a person who dropped out, a guest who said maybe. The line says only "Everyone who voted is in for …", and that was true each time. My vote taken back removes it. A closed vote with one person against does not show it, nor does one where a person took their vote back.
- **"Confirm this time" refused:** the question comes back with the reason and one error haptic. With the page left it is never shown as agreed, also with no internet.
- **A call that never answers:** the old state is back after 15 seconds, the next answer goes, and a late yes takes the reason away.
- **Page left, then a refusal:** told on the next page of the same plan, and at once on one already open.

**2. The store of refusals**
- Gone after sign-out, also when the same person signs in again. A refusal that comes after sign-out is not kept.
- It is kept per account and plan. Another plan did not show it, and the right one showed it once. The key holds the account, so another account cannot read it (read); a real second account was not signed in.
- What it says can be untrue: the major above.

**3. Trying again after the limit**
- Time answer, "Let in" and "Confirm this time", each sent twice with both landing: one answer, one row for the person, one agreed time. No error stayed, and the state after the next read was the server's.

**4. The shared sheet**
- Drawn before and after: the report sheets for a Take and a place, claim, filters, a long and a short sheet, "another time", "can't make it", private needs, lock, join with a code, pick a crew. 320 by 568 and 390 by 844; text at 1 and 2 for all, and at 1.5 for half of them; 0, 24 and 48 points kept (24 on the wide phone for half of them); keyboard down, up and down again.
- The last button always ends above the phone's own strip. On main it lay under it at 48 points.
- Nothing kept at the bottom: every number is the same as on main. That is also the web in a normal browser.
- Keyboard up: the same room for content as on main. The six v2-kit sheets come back to exactly the same place when it closes.
- A sheet that has to scroll loses 8 points of content room at 24, and 32 at 48. The least left with the keyboard down is 145 points (320 wide, text at 2), and it scrolls to the end.
- All sheets go through this one part. The other sheets were not drawn one by one.

**5. Tabs and title bar**
- 384 drawings of every tab row in the app and the longest titles: 320 and 390 wide, text from 1 to 2, light with Roboto and dark with Inter.
- One broken word (minor 8). Nothing cut, nothing off the screen, every tab at least 44 high.
- One title drawing ran under its button: a made-up 14-letter word beside "Reset" at text 2, 320 wide. The app has no such title.
- At normal text: tabs are the same as on main, except that a two-line label is now centred. Titles sit within a pixel of where they were. Only titles that were cut take a second line.
- Each tab still has its role, its name and "selected", inside a named tab list. What is spoken needs a phone.

**6. No test weakened**
- The two stored pictures change only in the title bar.
- `screens.test.tsx`: one comment. `onePersonStores.test.ts`: lines added, none taken out. `e2e/walk.mjs` no longer waits for the deciding words, which may rightly not show; it still waits for the winner. It was read, not run.
- `premiumFeel.test.tsx`: two expected texts follow the new words. `refuse` in the stand-in server gained a count; without one it works as before.

## Tests

The whole run, on the reviewed commit in a clean copy. The app ran in six parts, two at a time, with the kit beside them. No failure, so nothing was run again on main.

App, `vitest run --shard=n/6`:

    1/6  Test Files  30 passed (30)   Tests  339 passed (339)
    2/6  Test Files  30 passed (30)   Tests  471 passed (471)
    3/6  Test Files  30 passed (30)   Tests  477 passed (477)
    4/6  Test Files  29 passed (29)   Tests  439 passed (439)
    5/6  Test Files  29 passed (29)   Tests  543 passed | 2 skipped (545)
    6/6  Test Files  29 passed (29)   Tests  447 passed (447)

Together 177 files, 2716 passed, 2 skipped. The two skipped only make pictures, and were skipped before.

Kit, `vitest run`:

    Test Files  30 passed (30)
         Tests  1401 passed (1401)

Type check: app, the app's node config, and kit: exit 0. Lint: app and kit: exit 0.

A first start of this run failed because the shared packages were not built yet in the clean copy. That was my set-up. They were built, and everything was run again from the start.

GitHub Actions and the rest of the repository's suite were not run.

## Needs a phone

About ten minutes. An Android phone with three buttons, then an iPhone.

1. Place page, "Report": scroll to the end. "Send report" is clear of the phone's buttons.
2. The same with the keyboard up, then closed. The sheet does not jump, and the button can be reached.
3. Switch Android to the thin line at the bottom and repeat step 1.
4. Open a sheet, close it with the keyboard still up, and open it again.
5. Largest text: the place page tabs stand two and two, with no broken word. The same for the spend tabs in the taste questions.
6. Largest text and bold text: "Privacy and consents" shows whole.
7. iPhone: sheets leave a little more air at the bottom than before (about 42 points for 24). Does it look right?
8. iPhone: open a sheet with a text field. Is the button reachable over the keyboard? This was so before and was not changed here.
9. TalkBack and VoiceOver on the place tabs: "tab 1 of 4", and which one is selected.
10. Plan page: tap a time answer and go back at once, on a weak connection. Come back and read what it says.

Verdict: do not land it yet; one major is left, the kept line that can say "wasn't saved" when it was, and the three layout repairs are ready to land as they are.
