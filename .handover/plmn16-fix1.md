Status: finished

Model: sonnet, effort: medium. Task plmn16, part fix1, attempt 1.

## What I did
Checked each finding against `main`. Fixed the three that live outside the "rules" block shared with ui-native (#8, #9, #10), each with a test. Left the rest, because the block between the two "rules" markers must be the same text in both kits (a test in `exploreCard.test.tsx` checks it), and `packages/ui-native` is not on my file list. I tried the fixes first: the parity test failed, so I reverted them.

| # | Result |
|---|---|
| 1 | Not done. Rules block (needs ui-native too). Fix designed: keep the `onNotForMe` the card held when Not for me was chosen, and call that one. Note the existing test "the latest callbacks are the ones called" asserts the opposite and would need to change. |
| 2 | Not done. Rules block. Fix designed: `undo()` returns if the timer already fired. Hard to test through the UI, since the Undo button is removed when the timer fires. |
| 3 | Not done. Rules block. Fix designed: a `pagehide` listener that tells the app once. Needs a native equivalent (app state change), so it is a product choice for the native kit. |
| 4 | Not done. Rules block, and the words for an unknown warning ("Check before you go" was my draft) are copy the founder should pick. An existing test asserts no tag. |
| 5 | Not true any more on `main`. `isPersonalReason` in `explore/model.ts` now uses a list of public codes; every other code is personal. |
| 6 | Not done. Rules block. Fix designed: treat a line with faces as personal even when `personal: false`. |
| 7 | Not done. Rules block. Fix designed: draw no rating when rating is 0 and the count is empty. |
| 8 | Fixed (web). The Undo button leaves when its 5 seconds end, so focus fell to the page. Focus now moves to the "Hidden." row when focus was lost. The existing behaviour (focus on Undo after Not for me) is kept. I read the finding this way; it is short. |
| 9 | Fixed (web). The "fired" mark now clears itself 400 ms after the press ends if no click follows, so the next click or keyboard press is not swallowed. |
| 10 | Fixed (web only). A card with a menu but no `onClick` now opens the menu on a long press and on right click. The native kit (ui-native :367) is not touched. |

## Files changed
- packages/ui-web/src/v2/exploreCard.tsx
- packages/ui-web/test/exploreCard.test.tsx
- .handover/plmn16-fix1.md

## Tests run
- `pnpm exec vitest run test/exploreCard.test.tsx` (in packages/ui-web): Test Files 1 passed (1), Tests 165 passed (165)
- `pnpm exec tsc --noEmit` (in packages/ui-web): no errors
- Not run: other packages, ui-native, full suite, CI (not allowed).

## Self-check
- Only files on the list changed. The rules-block parity test passes.
- New tests: focus moves to "Hidden." when the time ends; a long press with no click after it does not swallow the next click; a menu-only card opens on long press and right click.

## Known limits
- #8 is my reading of an unclear finding.
- #10 and #9 are web only; ui-native has its own copies of the press code.

## What is left or risky
- #1, #2, #3, #4, #6, #7: need a follow-up part that may touch `packages/ui-native/src/v2/exploreCard.tsx` as well, with the parity test passing. Decision needed from the founder on the words for #4 and on #3's native behaviour.
- The #1 fix has one more limit: the card still keeps its hidden state when the app reuses it for another item; only the callback is pinned.

## Blocked on
Nothing.

## Founder said
(nothing yet)
