# pfp1-fix1: the review fixes to the phone component kit

Status: finished

Ran as: the model set in the brief, effort medium. (Model names are left out of committed files; the session's reply gives it.) No helpers were started.

Branch: `claude/pfp1-fix1-g9vw25`, the branch this session was given. Its name breaks the naming rule in `CLAUDE.md`, so rename or squash it when landing.

Start: `origin/claude/tonightly-scores-doc-ftbvpu` (ac684e03), then `origin/main` merged (up to 8f6c21c1). Main already holds pfp2, so `oracle/pfp2` was not merged. Merge conflicts: `.handover/pfp2.md` (main's copy), `RootLayout.tsx` (main's), `apps/mobile/vitest.config.ts` (pfp1's, which has the kit's test setup).

## Founder said

Nothing was typed by Nilay in this session.

## How each finding was closed

Paths are under `packages/ui-native/src/`. Tests are in `packages/ui-native/test/touch.test.tsx` unless said.

| # | Finding | Fix | Test |
|---|---------|-----|------|
| 1 blocker | A sheet closed under a finger stayed and froze the app | `v2/sheetFrame.tsx`: a `going` flag, set when the screen closes it. A cancelled touch no longer sends it back | The gesture stand-in now cancels the live touch when a gesture is turned off. Finger still and dragging, with and without Reduce Motion |
| 2 major | Swiped vote sent late, could be lost or replaced | `components/Huddle.tsx`: sent when the card is past the screen edge; a pending vote is sent if the card is taken down; round buttons and screen reader actions leave a flying card alone | Sent at the edge and only once; sent on unmount; caught card sends nothing; round button ignored |
| 3 major | A flick voted short of the line | `v2/settle.ts`: only past the line, and not when flicked back | `settle.test.ts`, and a 29 point flick on the card |
| 4 major | A cancelled swipe still deleted; a second touch ran it twice | `v2/swipeRow.tsx`: only a swipe that ends normally runs it, and not again until the row is back | Cancel, end without a drag, a tap and a swipe right after |
| 5 | Sheet growing under a finger stayed cut off | Its place is worked out again on release | Grow while held |
| 6 | Two shared `Pressable`s | `"dim"` added to the kit's; `apps/mobile/src/ui/press.tsx` deleted; imports moved. The kit's already keeps a caller's `opacity` and `transform` | Kit: dim, and the existing keeps-its-own test. Phone: `@/src/ui` `Pressable` is the kit's |
| 7 | A closed sheet blocked taps for 0.6 s | `v2/move.ts`: a leaving spring ends within about 1% of the way | Gone within 450 ms |
| 8 | Reduce Motion: a voted card could not be caught | A touch stops the fade too | Catch while fading |
| 9 | Cancelled swipe left the stamp | Stamp cleared | Cancel |
| 10 | A new `detent` while open did nothing | The sheet follows it | medium to large |
| 11 | Browser: page would not scroll from the card | `touchAction="pan-y"` on card, slider, swipe row, press menu. A press in a closing sheet now does nothing (the double Enter) | Card's setting; press in a closing sheet |

No minor was left.

## Tests

18 of the new tests (and the tightened `detent` one) fail on the old source; all pass now.

```
packages/ui-native  Test Files  19 passed (19)    Tests  1342 passed (1342)
apps/mobile         Test Files  110 passed (110)  Tests  1755 passed | 2 skipped (1757)
typecheck           kit: passed; phone app and its server tests: passed
lint                kit: passed; phone app: passed
web export          expo export --platform web: exit 0
Android export      expo export --platform android: exit 0 (no account, no native build)
```

`pnpm turbo run` did not start in this container ("Exec format error"), so the same scripts were run with `pnpm` in each package, after building the phone app's workspace packages. No database tests: no database code changed. The later merge of `main` touched nothing under `apps/` or `packages/`.

## Done when

- Start branch plus current main, pfp2 included: done.
- Review copied to `.review/pfp1-r1.md`: done.
- Findings 1 to 4 fixed: done.
- Finding 6, one `Pressable` with `dim`, imports and tests moved: done.
- Minors 5 and 7 to 11: all done.
- A test for each fix, finding 1 with a stand-in that cancels: done.
- Kit and phone tests, typecheck, lint, web and Android bundles: done.
- This hand-over: done.

## Known limits

- Not tried on a phone, and not driven in a real browser this round. The review's browser checks of findings 1, 2 and 4 are worth repeating in the check round.
- The round buttons know a flying card by its place name. For a place with no name (`Vote.tsx` passes "this place" to the buttons and "No longer listed" to the card) they are not held back.
- A tap on a round button while a card is flying (about 0.2 s) is ignored, not passed to the next card.
- `ui-web` has its own swipe card and was not changed.

## Left

A short check round, then landing. A new app build is still needed (from pfp2's native libraries).
