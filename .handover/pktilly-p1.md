# pktilly-p1: Tilly sheet on the phone, links and sending

Status: finished

Seven of the review's faults are fixed in the kit. **#1 is backed out** (the app relies on the old behaviour), **#8 and #11 are not done** (other files), and the app needs a small offline change before or with this merge.

Run: pktilly-p1-a1. Model: Sonnet 5.6 (claude-sonnet-5-6), effort medium.

## Founder said

(nothing from Nilay)

Orchestrator messages, both followed: run heavy tests through `after-landing.sh` (order 56); look every 30 seconds, commit, write this and finish.

## What changed

All in `packages/ui-native/src/v2/tilly.tsx`. None of these faults was already fixed on main (pfp1 did not touch them).

| pui05 round 1 | What a person gets now | Test file in `packages/ui-native/test/` |
|---|---|---|
| #6 | Closing brackets, quotes, "…" and "'s" are not part of an address; "https://-" is not one | `tillyMarks` |
| #2 | Every address is reported, each once | `tillySeveral` |
| #3 | A paste is told from what changed; a keyboard suggestion no longer reports half an address | `tillyPaste` |
| #4 | An edited or typed address reports at the space typed after it, or at send | `tillyEdit` |
| #5 | Close and reopen reports nothing twice | `tillyReopen` |
| #7 | The same text is not sent twice | `tillyTwice` |
| #9 | Mic 40 points (was 34) in a 44 point field (was 40) | `tillyMic` |

`tillyDone` is the order's "done when" test; `tillyHelpers` is shared by these files. Ten `TillySheet` snapshots were updated: only the field, text box and mic sizes and 1 point of padding differ.

Two new rules in the kit's props, both optional: `onSend` may answer `false` (nothing was sent) and `onPasteLink` may answer `false` (address not taken). The kit then allows the send, or reports the address, again.

One choice to know: what was reported is forgotten when the field holds no address at all, not the moment one address changes. Without that, deleting a letter and typing it back reported the same address twice.

## #1: fixed, then backed out

The fault: an address the app takes out of the field is not reported when pasted again. Since the review, the app's sheet was built and now takes a link out of the field once it has a card. Its test `links-cards.test.tsx` "each paste is read once" expects one card for a second paste. With the fix that test failed (2 cards, 1 expected), so people would have seen the card twice.

To take it up, make both changes together:
1. `shared/useLinksAndPosters.tsx`, `add`: skip a `link` whose `url` already has a card (as it already does for `sign-in` and `note`).
2. `tilly.tsx`, `change`: add `forgetIfNone(webLinks(text));` before `forgetIfNone(links);`. Its test, `tillyForget.test.tsx`, is in commit 5e1d0496a.

## Before this reaches people: the app needs a small change (not made, other files)

1. `apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx`, `onSend`: `if (offlineRef.current) return;` should be `return false;`. **Without it, a tap on send while offline locks that text: back online, send does nothing until the text is edited.**
2. Same file, `onPasteLink`: return `false` when `shared.onPasteLink(url)` does. Without it, an address pasted offline is not reported again, so it gets no card.
3. `apps/mobile/src/features/ask/anywhere/shared/links.ts`: `linkIn` still trims the old way. After "…" or "'s" the field is not emptied and the mark goes to Tilly. `wordsWithoutLinks` takes out only the first address, though each now gets a card. Best: use the kit's `findWebLink` in both.

## Not done: needs files another task owns

- **#8, the box scrolls away (not fixed).** It cannot be fixed inside `tilly.tsx`. `Sheet` (`structure.tsx`) and `SheetFrame` (`sheetFrame.tsx`) need a `footer?: ReactNode` slot outside the scroll view (also in the `inline` branch), keyboard avoidance, and `keyboardShouldPersistTaps="handled"`. Then `TillySheet` passes its composer as `footer`.
- **#11, Close on the left (not done).** `Sheet` needs `closeSide?: "left" | "right"` to swap the spacer and the Close button; `TillySheet` passes `"left"`.
- #10 (low): needs an icon colour on `GlassButton` (`base.tsx`) and a v2 chip.

Looks, listed only: #12 (prompts wrap to three lines, "Ask Tilly…" wording, camera for plus, grey field) and #13 (sizes typed as numbers). The chip "×" and the prompts are still 36 high.

## Limits that remain

- A paste that differs by one character, or a longer address that starts with the old one, waits for a space or send.
- A keyboard correction of two or more characters inside an address can report it before it is finished.

## Lines for STATUS.md and docs/OPEN-ITEMS.md (not edited)

- STATUS.md: "Tilly message box (pktilly): addresses are reported once each, the same text is not sent twice, the mic is bigger. The box still scrolls away; the app needs a small change for offline."
- OPEN-ITEMS rows that can be deleted: "pui05 round 1" #2, #3, #4, #5, #6, #7, #9.
- Keep: #1, #8, #10, #11, #12, #13.
- New row: "pktilly, TillyAnywhere.tsx onSend and onPasteLink must answer false when offline; links.ts should use the kit's findWebLink."

## What needs a real phone

- Paste from the menu, the clipboard suggestion and over selected text; keyboard suggestions and autocorrect while typing an address (iPhone and Gboard).
- Two quick taps on send, and the keyboard's send key.
- Close and reopen the real sheet with a draft.
- The mic: a tap near its edge presses the mic; the look of the 44 point field.
- The keyboard over the message box (#8, still open).

## Tests

Each fix's test failed before the fix. All runs went through the heavy gate (after order 56, through `after-landing.sh`).

| Done when | Proof |
|---|---|
| Types, pastes, edits and sends several addresses, each reported once, nothing sent twice | `tillyDone.test.tsx`, passing |
| Type check clean | `pnpm turbo run typecheck lint --filter=@tonightly/ui-native --filter=@tonightly/mobile --continue`: `Tasks: 8 successful, 8 total` |
| What needs a real phone is listed | above |

- ui-native `vitest run test/tilly test/v2.test test/a11y.test test/systemRules test/snapshots.test`: `Test Files 13 passed (13)`, `Tests 484 passed (484)`.
- mobile `vitest run src/features/ask/anywhere`: `Test Files 8 passed (8)`, `Tests 248 passed (248)`.
- One script copy of `after-landing.sh` was changed while my run waited on it; that run ended without running tests and was started again. No test was skipped.
- Full suites not run (test only the diff).

Main has moved in `packages/ui-native` since this branch started (pkcardc, pvmot, pkbuzz; other test files and snapshots, not `tilly.tsx`). Not merged, as the brief says. `v2.test.tsx.snap` is changed here: check it at merge.
