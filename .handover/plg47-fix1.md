# plg47 fix1 hand-over

Status: finished

Model: sonnet, effort: medium.

## What I did

- Major 1: `holdOffer` now returns `too_late` when the table is less than 2 hours after K7 (`logic/loop.ts`). New test with the plan/12 1.6 worked example (made 1pm, 4pm, 6:30pm; table 8pm): Yes, Yes, No.
- Major 2: the confirm and release texts are now worded as plan/12 2.2 ("Confirming Amani's table for 6 ..., ref ...", "We no longer need the table held ..."). The stand-in reference now has the server's shape (`TNL-` plus four characters). The sheet no longer says "word for word": it says these are drafts and the reference and times are filled in when the desk sends them. Tests updated, including one that the confirm text starts with "Confirming".
- Major 3: the walk-in card (row 21) is no longer shown on a `booked` plan (`logic/cards.ts`). New test: `booked`, no booking view, 1 hour before the table, no walk-in card.
- Major 4 (web plan form): not built. It is outside this part. Web (Simple mode first, the plan card states, the hold sheet) is left for another part.

## Test lines

- `vitest run` in `apps/mobile`: 611 passed, 3 failed. The 3 failures are in `src/features/party/__tests__/screens.test.tsx`. They fail the same way on the tree without my changes (checked with a stash).
- `tsc --noEmit` and `eslint .` in `apps/mobile`: clean.
- `pnpm turbo run ...` fails here with "Exec format error" when it spawns the package builds. I built the four workspace packages with `pnpm --filter ... build` and ran vitest, tsc and eslint directly.

## What is left

- Web plan pages (major 4), for another part.
- The shared message templates in `packages/contracts` that both phone and server read (major 2's full fix) and taking the code from the booking. That needs files outside this part's list. Until then the sheet says "drafts".
- 3 failing party tests, not from this change.

## Founder said

(nothing)
