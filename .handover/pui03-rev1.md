# pui03 review, round 1: hand-over

Status: finished

- Session: pui03-rev1-a1 (a fresh reviewer; did not write this code).
- Model: fable. Effort: high.
- Branch: `oracle/pui03-rev1-a1` (commits only; this session does not push, as its brief says).
- Started 3 Dec 2026, 18:42 EAT. Finished 18:51 EAT.
- Code under review: `oracle/pui03` (tip `c3aaff2d`) against `main` (base `761daea1`).
- Report: `.review/pui03-r1.md`.

## Result

- Round 1. 16 findings: 0 blockers, 0 majors, 13 minors, 3 lows.
- Tests: pass. Verdict: minors only.
- Report only. Nothing was fixed. Only the report and this hand-over changed.

## The findings in one line each

1. Not for me: if another item is drawn in the same mounted card during the 5 seconds, the wrong item is reported.
2. Not for me: an Undo tap right at 5 seconds can call `onUndo` after `onNotForMe`.
3. Not for me: `onNotForMe` is never called if the page or app goes away inside the 5 seconds.
4. An unknown warning draws no warning tag and can still show "New this week". Judged not safe enough.
5. Personal reasons are found by three code families only; another family with no flag shows on a shared card.
6. A faces line marked `personal: false` puts friends' names on a shared card.
7. A rating of 0 with no ratings is drawn as "0.0".
8. Web: keyboard focus is lost when Undo goes away at 5 seconds.
9. Web: after a touch long press with no click, the next mouse click or Enter on the card is swallowed.
10. A card with a menu but no `onPress` / `onClick` does not open the menu on a long press.
11. The phone kit has no long press test.
12. Phone: the broken-photo check uses a second fetch and never retries.
13. The "Sold out" story has a Get tickets button under it.
14. (low) Block elements inside the web card's main button.
15. (low) Web: the photo error listener is lost if `onClick` appears or goes on a mounted card.
16. (low) The contrast test types two colour formulas by hand.

## Tests run and output

Both through the heavy-test gate, each wrapped in `timeout 900`.

```
$ pnpm --filter @tonightly/ui-web exec vitest run test/exploreCard.test.tsx
 RUN  v5.1.2 /home/ubuntu/Work/state/wt/pui03-rev1-a1/packages/ui-web
 Test Files  1 passed (1)
      Tests  158 passed (158)
   Duration  5.43s

$ pnpm --filter @tonightly/ui-native exec vitest run test/exploreCard.test.tsx
 RUN  v5.1.2 /home/ubuntu/Work/state/wt/pui03-rev1-a1/packages/ui-native
 Test Files  1 passed (1)
      Tests  157 passed (157)
   Duration  29.92s
```

- `pnpm install --frozen-lockfile` ran once. It exits 1 with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp), as the builder reported; the packages install and the tests start with `pnpm ... exec`.
- Not run: the full suite, lint, typecheck, build, CI. The brief allows only the two test files.
- No existing snapshot changed. `git status` was clean after both runs.
- Both `explore/model.ts` files have blob id `6217e3821747e4c5e9b04cd070d031b03ab910fd`.

## Known limits of this review

- Most findings come from reading the code, not from a run. No extra test was written.
- Nothing was tried in a real browser or on a real phone.
- The Explore spec (`docs/product/20-explore-and-things-to-do.md`) is not on this branch or on `main`, so the full list of reason codes could not be checked.

## Founder said

Nothing. Nilay typed nothing in this session.
