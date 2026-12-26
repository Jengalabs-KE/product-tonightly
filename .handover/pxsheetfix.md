# pxsheetfix

Status: finished, not landed. From main 98a91454c. Last commit that changes code: 0ae9e0f4b.

## What was wrong, and the repair

1. **"Join the plan" lost its last 8 points.** Nothing cut the button: it was covered. Under every sheet lies a strip in the sheet's colour, for when it is pulled past its top. It was placed at `top: "100%"`. On a phone that percentage leaves out the panel's own padding, so in the older sheet, which has 8 points of padding at the top, the strip began 8 points too high. It is now placed from the panel's bottom (`sheetFrame.tsx`). All sheets share it, so every plan sheet of the older kit is repaired. The earlier 8 points of extra room (`tail`) treated the wrong cause and are taken out, with their test.
2. **"Paste a link" closed with the keyboard up left the keyboard, typing into the Ask box.** The sheet is its own window. The Ask box kept the focus of the page's window and brought the keyboard back when the sheet had gone. A sheet that opens now takes the focus from the field behind it. Not in a browser, which gives the focus back itself.
3. **The booking panel, no plan yet, a place with no number, booking switch off:** it now says "We don't have a number for X. Walk in, or ask them another way." and "We don't have a way to book this place yet. You can plan with friends and pick another spot."

## Tests

- Each repair has a test that failed on the old code and passes now: `ui-native/test/pxbookwordsKeys.test.tsx`, `plan/__tests__/bookingWords.test.tsx`.
- `packages/ui-native`: a whole run gave 1412 passed and 2 failed. The two were the tests of the removed `tail`; after taking them out, the three sheet test files passed (65).
- Phone app, only `plan`, `place`, `ask` and `shell`: 1191 passed, 2 skipped. The rest of the phone app was not run.
- Types clean in both packages; lint clean on the changed files.

## Seen on an emulator (Android 16)

The same walk on main 98a91454c and on 0ae9e0f4b, at normal and 2 times text: 8 of 18 checks passed before, 18 of 18 after. No crash.

| | Before | After |
| --- | --- | --- |
| "Join the plan", keyboard down and up, both sizes (judged by the picture) | cut flat at the bottom | whole |
| "Keep the plan" in "Call the plan off?", normal text | cut the same way | whole |
| "Paste a link" closed with the keyboard up, opened with the Ask keyboard up or down, both sizes | keyboard stays, words typed land in the Ask box | no keyboard, nothing lands there; a tap on the Ask box brings it back |
| Booking panel, no plan, no number, both sizes | "Call them or message them yourself", "Try calling on the day" | the new words |

## Left

- With the booking switch on, the panel's words are as before (`docs/OPEN-ITEMS.md`).
- `BookSheet` in `place/sheets.tsx` also says "Try calling on the day". No page of the app opens it.
- Not seen: an iPhone, a real phone, other plan sheets at 2 times text.
- A page's keyboard now closes whenever a sheet opens over it.
