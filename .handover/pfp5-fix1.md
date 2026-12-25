# pfp5-fix1: plan screens, fix round 1, and three layout repairs

Status: finished

Ran as: the model the brief names, effort medium. No helper sessions.

Branch: the one assigned to this session, started from the plan-screens branch at 54426a4af, with origin/main (4db071e55) merged in without conflicts. The assigned name starts with an AI vendor's name, which the repo rules forbid; I used it because the brief says to push only there.

## The four majors

Files are under `apps/mobile/src/features/plan/`. New tests: `__tests__/pfp5fix1.test.tsx` (29).

| Major | Fix |
|---|---|
| 1. The moment said too much | It says "Everyone who voted is in for X." on the vote page and on the result page (`ui/deck.tsx`, one shared line). When it shows has not changed. The three cases of the finding are tested. |
| 2. "Time agreed" left standing | The time just confirmed lives in the page's own state. The shared copy is written only from the server's answer. After a refusal the plan is read again (minor 3). |
| 3. Calls without a limit | Time answer, Undo, "Let in" and "Confirm this time" have the votes' 15 seconds (`ask` in `data/usePlan.ts`, the limit from `data/outbox.ts`). Then the old state is back, with the reason, and the next time answer goes. A yes that comes later takes the reason away and the plan is read again. |
| 4. A refusal nobody hears | Kept per account and plan in `data/told.ts`, in memory, cleared with the person. An open page of that plan shows it at once, or the next one to open. It stays until it is tapped away or the same thing is tried again. Late votes now use the same store. |

A pitch that is refused after its page was left is told in the same way. A pitch has no limit, as "Adding…" is honest.

## One fault more, found while testing

The plan page showed a live "Ask Tilly" button while the plan was still loading. A sheet opened there vanished as the plan arrived. It came with pfp5: `ask/anywhere/__tests__/anywhere.test.tsx` ("plan home") passes on origin/main and failed at the branch point 54426a4af. Now the loading page keeps the button's room, so nothing moves, and the button comes with the plan (`ui/parts.tsx`, `screens/PlanHome.tsx`). That test passes again, and there is a new one.

## Minors

Done: 1, 2, 3, 4, 6, 7, 8, 9, 10 and 12. For 8, "Saving what they said…" in the booking form and the booking sheet is announced too.

Not done:
- 5: the search box is emptied when a pitch lands, also if a new word was typed since.
- 11: while a new word is looked up, the results block is not marked as busy.
- 13: leaving the page, a call that never answers and a refused "Confirm this time" now have tests. Reduce Motion on a changed block still has none.

## Open items

`docs/OPEN-ITEMS.md`: the row about `data/serverBookings.ts` begins with "BEFORE THE BOOKING SWITCH GOES ON:" and says "nor can it be cancelled there". The fault itself is not repaired.

## The three layout repairs (a commit of their own)

**a. "Send report" under Android's own buttons.** The cause is in a shared part: every sheet is its own window down to the very edge of the screen, and it left 24 points at the bottom whatever the phone keeps for itself. Android's three buttons take about 48. Mended in `packages/ui-native/src/v2/sheetFrame.tsx`: the app's root (`apps/mobile/src/shell/RootLayout.tsx`) says how much the phone keeps, and a sheet leaves that plus 8 points. It is outside the part that scrolls, so it also holds scrolled to the end. Over the keyboard, and where the phone keeps nothing, it is 24 as before. On an iPhone with a home line, sheets now leave about 42 in place of 24.

Every sheet in the app had this cause, and all are mended: activity; free-table alerts; Ask (feedback, poster, voice, Tilly from any page); Explore (filters, location, trending); test feedback; Me (people, profile); night and square up; onboarding needs; place (report, claim, pitch, Takes tab); plan (booking sheet, booking, members, new plan, plan page, plans, vote, "can't make it"); Plus; settings (data, notifications, privacy, consents, unsaved changes); Takes (write, view, report); things to do; Today (picks).

**b. Place page tabs.** The fault is in the app's shared tab control (`Segmented` in `apps/mobile/src/ui/index.tsx`): each tab got an equal share of the row, however long its word. With large text, tabs whose words do not fit now take two rows or more. On the place page that is two and two, each 44 high. At normal text nothing changes.

Screens that use it: place page and its Takes tab, event page, Takes feed and a place's Takes, plans, search, Explore and its trending row, Today, square up, onboarding (taste, needs), the Ask feedback sheet, and the example-data trending and event pages.

**c. "Privacy and consents" cut with dots.** The fault is in the shared title bar (`NavBar` in `packages/ui-native/src/v2/kit3.tsx`): a fixed height and one line. The title now takes a second line and the bar grows. With large text the title also gets the empty room at the sides.

Screens that use it: consents, appearance, Takes feed, Explore's inner pages (filters, map, area), and the example-data pages.

Two stored pictures of the kit changed (`kit3.test.tsx.snap`), only in the title bar.

**How it was looked at.** The real parts were drawn in a desktop browser at 320 and 390 wide, text at 1, 1.5 and 2, light and dark, with 48 points kept at the bottom: 36 pictures. No word broke inside itself, no title was cut, all four tabs were on the screen and 44 high, and "Send report", scrolled to the end, ended 8 points or more above the strip. Whole pages were not drawn, only these parts.

## Tests run

Final code, no failures:

| What | Count lines |
|---|---|
| Plan folder and `onePersonStores` | Tests 64 passed (64); 74 passed, 2 skipped (76); 86 passed (86); 87 passed (87) |
| Kit: new test, kit3, v2, touch, a11y, snapshots, keyboardRoom, pxlook2, behaviour, settle | Test Files 10 passed (10), Tests 536 passed (536) |
| Shared tab control, `sheetRoom`, Ask from any page, settings | Test Files 19 passed (19), Tests 377 passed (377) |
| Me, Takes, feedback, onboarding, Plus, activity, night, place | Test Files 17 and 30 passed, Tests 288 and 483 passed |
| Explore, u1, search, things to do, Today | Test Files 14 and 27 passed, Tests 188 and 318 passed |
| App tests named in `.handover/pfp5.md` | Tests 199, 36, 41 and 79 passed (this time with the new `segmented` tests) |
| Type check: app, app's node config, kit | no errors |
| Lint: app's plan, ui and shell folders; kit's v2 and the new test | no errors |

The two skipped tests were skipped before.

Before the last small change to the plan page's loading state, on the same layout work or an earlier step of it:

- A wide run of every screen that uses a shared part (rest of Ask, and the shell's own layout tests): 404 passed, 1 failed; 412 passed, 1 failed; 480 passed; 578 passed. The two failures: "plan home", mended above, and Explore's "keeps the pitch warning private to the pitcher", which failed once with four runs side by side, then passed alone twice and in the last run above.

The full suite and GitHub Actions were not run.

## Done when

- Each major has a test that failed before and passes now, also with the page left and with a call that never answers: yes. The new plan tests on the plan code of 54426a4af: 27 failed, 2 passed (29). The two that pass guard what was already right: "Confirm this time" asks again on a page that stays open, and kept refusals go with the person. Each major has several among the 27.
- Plan tests, the app tests named in `.handover/pfp5.md`, type check and lint green: yes, counts above.
- Layout repairs in a commit of their own, with the tests of the files they touch and of the screens that use a shared part: yes, counts above. On the old code: tab control and `sheetRoom` 10 failed, 4 passed (14); kit 16 failed (16). The kit's four sheet tests fail there because the new part does not exist yet, so for repair a the real proof is `sheetRoom`.

## Only a real Android phone can show

- That the phone reports the right height for its own buttons inside a sheet, with three buttons and with the thin line, and after turning between them.
- A sheet closed and opened again with the keyboard up.
- Where words wrap with the phone's own font. The tab control works from an estimate of letter widths, a little on the wide side; a phone with a wider font, or with bold text switched on, could still break a word.
- How two rows of tabs and a two-line title look on the whole page at 1.5 and 2.
- What TalkBack and VoiceOver really say for the new announcements.

## Known limits

- A time answer that never came back can still reach the server after a newer one. The page then shows what the server holds, which may be the older answer.
- If a time answer is refused because the plan has just closed, the time block leaves the page together with its reason. It was so before.
- A vote refused after the page was left is now told, but the plan's shared copy keeps that vote until the next read. It was so before.
- The booking page does not show a kept refusal; the plan, vote, pitch, people and result pages do.
- With text at 2 on a 320 wide phone, a title of one long word beside a word button (such as "Reset") just fits. A longer one could break.

## Shared lines outside the plan folder

- `apps/mobile/src/shell/__tests__/onePersonStores.test.ts`: three lines for `data/told.ts` in the list of things kept in memory. Nothing was taken out.

## What is left

- A second check of the plan screens, the phone checks above, and minors 5, 11 and the Reduce Motion test.
- `STATUS.md` was not edited. Suggested line: "Premium feel P5 (plan screens): fix round 1 done on its branch, with three layout repairs; waiting for the second check."
