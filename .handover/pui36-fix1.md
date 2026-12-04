Status: finished
Model and effort I ran as: sonnet, medium
What I did: Checked the code against the real "Done when" (row 133.36's test column). Every line already has a passing test in both kits and the shots exist, so I changed no code and added no test.
Files changed: .handover/pui36-fix1.md only
Wiring files touched: none
Tests run and result:
- packages/ui-web `vitest run test/pickers.test.tsx`: pass. Test Files 1 passed (1), Tests 66 passed (66)
- packages/ui-native `vitest run test/pickers.test.tsx`: pass. Test Files 1 passed (1), Tests 60 passed (60)
- `pnpm typecheck` (tsc --noEmit) in ui-web and ui-native: pass, no errors
- `pnpm lint` (eslint .) in ui-web and ui-native: pass, no errors
Self-check against the brief (test names are in test/pickers.test.tsx of each kit):
- Day picker stories (today, picked, past refused), both kits: "stories" describe: "there is a story for every state the plan names", "the stories show what their names say", and one "draws its sheet and its rows" test per story and theme.
- Past day listed, says why, tap does not call onPick: "day picker": "lists every day it is given, in order, past days included" and "a past day is refused with a reason: no call, no tick, the reason is spoken, and the day stays in the list".
- Area picker stories (near me, an area, all of the city, location off), both kits: same "stories" describe.
- Location off: "area picker > location off > Near me says why and how to turn location on, and is refused" (plus "without onTurnOn there is no button, only the words").
- Web keyboard (Tab, arrows, Home, End, Enter, Space, Esc, focus return), web only: "keyboard": "every row is a real button, so Enter and Space choose it", "Tab enters a list once...", "the arrow keys, Home and End move the focus, wrap round...", "Esc closes the sheet, and focus goes into it when it opens and back to where it was when it closes".
- Shots: `ls .shots/pui36` shows light and dark shots for both kits: DayPicker (today, picked, past-refused, empty) and AreaPicker (near-me, area, all-of-the-city, location-off, location-ask, few-areas, search).
- Typecheck and lint: pass for both packages (above).
- Hand-over says Status: finished and is pushed: yes.
Findings: 1 (major, brief's "Done when" held the size 0.4): answered. The code was not at fault; checked against the row's real test column and all of it is already covered.
Known limits: I did not regenerate the shots; I only checked they exist. I ran only the picker test file in each kit, as the brief says, not the full suite.
What is left or risky (findings 2 to 9, not fixed, as the brief says):
- 2 (minor): web tab stop is an index set once at mount; it does not follow a search, a changed value or location, or a Safari click. Fix: hold the stop as a row id, fall back to the first row, test a search with a chosen area.
- 3 (minor): area search is a plain lower-case substring match; "langata" and a curly-apostrophe "Lang’ata" do not find "Lang'ata". Fix: strip apostrophes, punctuation and accents on both sides, with tests.
- 4 (minor): which day is today in Nairobi, and which days are past, is left to each screen. A shared helper with midnight, month-end and other-time-zone tests is needed, in a later row or in the pex41 and pex42 briefs.
- 5 (minor): `pickerStories` is not spread into the gallery `stories` in either kit, so the 11 stories are not in the gallery. Needs the `v2.test.tsx.snap` snapshot files, which are not on this part's list.
- 6 (minor): the refusal notice sits above the list and pushes every row down about 85 points, so a quick second tap can land on another row (often "Today"). Fix: show the reason in place or reserve its space.
- 7 (low): tapping "Near me" with location off gives no feedback for a screen reader user; move focus to the note or announce it.
- 8 (low): on the phone the "Areas" label is plain text, not a heading; pass the kit Text's `heading` prop.
- 9 (low): arrow keys move focus without checking the row, so screen readers say "not checked" at each step; note it in a comment or use listbox and option semantics.

## Founder said
nothing
