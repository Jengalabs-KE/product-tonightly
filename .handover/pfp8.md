# pfp8: premium feel, phone Ask and onboarding (PF33, PF34, group P8)

**This branch lands only after pf20 is on main.**

Status: finished

Ran as: effort high, model as the brief set for this row (the model name is given in the session reply, not kept in the repo).

## Where it starts

- pf20's third fix, merged with `main` at `11a3e8cd`. `main` had not moved when this was finished.
- Another row (pxclosed) had the same start point and had already pushed a settled merge (`2e845d16d`). I read its conflict
  choices and took that one merge commit, not its later work, so the two branches do not settle the same files two ways.
  It applies the steps in `.review/pf20-c2.md`, uses `main`'s one head count (`coming`) in place of pf20's `going`, and updates
  the two browser journeys (that review's finding 3). No pf20 finding 1 or 2 was touched.
- I did not run the tests of the merged pf20 files. Only the type check covers them here.

## What changed, item by item

None of the five was on `main` already. All five are done. Every file is in `apps/mobile/src/features/`.

| Item | Fix | Test |
| --- | --- | --- |
| M3-03: onboarding slides even with Reduce Motion on | `onboarding/Layout.tsx`: under Reduce Motion (the phone's setting or the app's switch) every step is a 150 ms fade | `onboarding/__tests__/premium.test.tsx`, "M3-03" |
| M3-17: taps that show nothing | The kit's shared `Pressable` on Skip, choice card, allergen tile, tick box, taste tile, text links, "Me" rows, first open, the question pill, the poster link and option cards; also "Show more" and "Wrong or missing". A selection tick on the tiles, the card and the box (none on a choice already made) | the same file, "M3-17"; `ask/__tests__/premium.test.tsx`, "M3-17" (no screen in either folder draws the plain one) |
| M8-07: first open holds 1.6 s | `FirstOpen.tsx`: 600 ms; `Layout.tsx`: welcome arrives with one fade; a tap still goes on at once | onboarding `premium.test.tsx`, "M8-07" |
| M8-08: turns snap in, header swaps | Each new turn fades and rises 8 px (`AskScreen.tsx`, `TillyAnywhere.tsx`). New `ask/components/CrossFade.tsx` cross-fades the header in a box at least 44 high. Opened with a question, the header shows it from the first frame | ask `premium.test.tsx`, "M8-08" |
| M9-08: spinner, then the answer pushes in | New `ask/components/skeletons.tsx`. Thinking and searching hold a card (big on a results page, a row in chat); a link and a poster hold their answer's shape; content fades in over `state` with no movement. No spinner left on these | ask `premium.test.tsx`, "M9-08"; one added check in `anywhere.test.tsx` |

## Shared lines for whoever merges

- `STATUS.md`: one entry at the top.
- `apps/mobile/src/features/me/__tests__/__snapshots__/reskin.test.tsx.snap` (group P7's folder): 2 lines. The "Me" row without an
  account now has a clear background for its press highlight. The onboarding snapshot changed the same way. Nothing looks different at rest.
- No other file outside `features/ask/` and `features/onboarding/` changed, apart from the merge described above.

## Tests run

Only the files changed and those beside them, not the full suite.

`vitest run src/features/ask src/features/onboarding src/ui/__tests__/screens.test.tsx src/features/me/__tests__/reskin.test.tsx src/shell/__tests__/plansy-build.test.tsx` (in `apps/mobile`):

```
 Test Files  27 passed (27)
      Tests  560 passed (560)
```

- ESLint on the two folders: clean.
- Not run: `src/shell/__tests__/api.integration.test.ts` (needs a database), GitHub Actions.
- A browser build of the phone app with the made-up Tilly, at 390 wide, motion on and reduced: first open went to welcome about
  0.8 s after it showed (hold plus fade), the header was 44 high, the skeleton held the card's place. This is not a phone.

## Done when

- **Each item listed with its fix and its test:** yes, the table above.
- **Type check clean:** clean for mobile, web, API, admin, site, the packages and the services. The `tests` package gives 5 errors in
  `services/agents/src/live/config.ts` and `model/config.ts`. A clean copy of `main` gives the same 5, and this branch changes neither file.
- **What needs a real phone is listed, not claimed:** below.

## Needs a real phone (and a new app build from the earlier phone-kit work)

- The press: size and speed on each tile, link and card.
- The selection tick on tiles, cards and the tick box.
- First open: does 0.6 s feel right, and is the hand-over one fade on iOS and Android.
- Onboarding under iOS Reduce Motion and Android "Remove animations".
- Turns rising and the header cross-fade: smooth, with no dropped frames.
- The step from skeleton to real card, and the header at the largest text sizes.
- TalkBack and VoiceOver: the header swap and the loading lines.

## Known limits

- A skeleton is about the size of what lands, not exact. A card with warnings is taller, Tilly's sentence lands above the card (about
  24 points down in the browser), and a short reply with no cards replaces a card-sized shape with one bubble.
- While a web search runs under results already shown, the line has a still icon, not a spinner.
- The header's 44 points is a floor. At very large text the Tilly shape may be taller than the question shape.
- In onboarding, the main buttons, Back and the budget and area chips come from the Me kit and still lack the shared press. That is M3-07 (group P7).
- One merge commit's subject carries the branch name this session was given. It was already pushed, so it was not rewritten.

## Left

- Review, then landing after pf20. No migration, no new library, nothing to deploy.
