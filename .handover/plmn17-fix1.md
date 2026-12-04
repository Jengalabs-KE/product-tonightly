# plmn17-fix1 hand-over

Status: finished

Model: sonnet, effort: medium. Attempt 1.

## What I did
Checked all 10 findings against `main` (b93662a). Fixed the one that can be fixed inside the file list: #10.

- **#10 fixed (phone).** A card with a menu but no `onPress` now draws a `Pressable` group with `onLongPress`, so a long press opens the menu. Test first: "a long press opens the menu, with or without onPress". It failed without `onPress`, then passed.

## Findings not done, and why
The rules block of `exploreCard.tsx` (between the two "rules" markers) must be the same text in the phone and web kits. A test in `exploreCard.test.tsx` ("the rules ... are the same text in both kits") checks this byte for byte. The web file `packages/ui-web/src/v2/exploreCard.tsx` is outside my list. A change to the block on the phone side alone breaks that test and splits the two kits. So these need a change in both kits in one part:

- #1, #2, #3: `useNotForMe` timer (called callback, Undo at the edge of 5 seconds, page or app going away). Still true on main. Needs both kits.
- #4: `cardTag` and an unknown warning value. Still true. Needs both kits.
- #6, #7: `shownSocial` and `socialSpoken` (`personal: false`, rating 0 with count 0). Still true. Needs both kits.
- #5: personal-reason code families. Lives in `explore/model.ts`, which must be byte-identical in both kits and is outside my list. Needs both kits.
- #8, #9: web only (`packages/ui-web`), outside my list.
- #10 web side: the same long-press gap on web (`ui-web` :393) is outside my list.

## Files changed
- packages/ui-native/src/v2/exploreCard.tsx
- packages/ui-native/test/exploreCard.test.tsx
- .handover/plmn17-fix1.md

## Tests run
- `pnpm exec vitest run test/exploreCard.test.tsx` in packages/ui-native: Test Files 1 passed (1), Tests 162 passed (162).
- `pnpm exec tsc --noEmit` in packages/ui-native: no errors.
- Not run: full suite, web kit tests (no web files changed), any CI.

## Self-check against "Done when"
- Every finding fixed with its test or named: yes (1 fixed, 9 named above with why).
- No file outside the list changed; targeted tests and typecheck pass: yes.
- Hand-over pushed: yes.

## Known limits
The long-press test uses simulated mouse and pointer events on react-native-web in jsdom, not a real device.

## What is left or risky
A follow-up part that may touch `packages/ui-web/src/v2/exploreCard.tsx`, `packages/ui-web/src/explore/model.ts`, `packages/ui-native/src/explore/model.ts` and both exploreCard tests, to fix #1 to #9 and the web side of #10 in both kits together.

## Blocked on
Nothing.

## Founder said
(nothing said in this session)
