# pft: premium feel tokens (M2-01 to M2-04)

Status: finished

22 Dec 2026. Row PF33, group T. Ran as: the model set in the brief, effort high. (Model names are left out of committed files; the model is given in the session's reply.) No helpers were started.

## What changed

- **M2-01.** New `snappy` and `smooth` springs. `slow` is 300 ms and `celebrate` is 350 ms (both were 240). Every spring now has a CSS `linear()` curve and a time, worked out from its numbers by `packages/tokens/scripts/spring.mjs`. Token build run.
- **M2-02.** `--motion-*` are the real names. `--duration-*` and `--ease-*` now point at them.
- **M2-03.** Both `MOTION` tables have the same names from the same tokens. Both `motion.ts` files export `useReducedMotion`. One rule, `MOTION.rule`: under Reduce Motion nothing moves, it is a 150 ms fade. In CSS, Reduce Motion turns every spring, `slow` and `celebrate` into the 150 ms fade.
- **M2-04.** New `design/MOTION.md`: which motion for which job, do and don't, and the haptic for each tap.

## New names, and when to use each

| Name | When |
| --- | --- |
| `MOTION.spring.snappy` | Under the finger: press scale, switch and segment thumbs, chips, map pins. |
| `MOTION.spring.smooth` | Content landing: a result, a new card or block, a toast, a thrown card settling. |
| `MOTION.spring.gentle`, `.pop` | Existing on the phone, new on the web. Sheets and pages; one-shot joy, never money or booking. |
| `MOTION.slow` (300) | A big move the eye must follow, such as a web card growing into its page. |
| `MOTION.celebrate` (350) | The one big moment, when it is timed. The longest there is. |
| `MOTION.rule(reduced, ms)` | Returns `{ moves, duration }` when you need the Reduce Motion rule as data. |
| `useReducedMotion` | The one way to ask. Already exported by both kits; now also from `motion.ts`. |
| `--motion-spring-<snappy/smooth/gentle/pop>` and `-duration` | Web CSS. Always use the pair. Write movement inside `prefers-reduced-motion: no-preference`. |
| `--motion-duration-*`, `--motion-easing-*` | Now also set by the older web kit's CSS. Use these, not `--duration-*` or `--ease-*`. |
| `tokens.motion.springCurve.<name>` | The raw web curve and time in the v2 token file. Screens should use `MOTION.spring` instead. |

No old name was removed or renamed.

## Files outside group T's list, and why

- `brand/v2/tokens.json`: this is where the token build reads motion. The `motion` block in `brand/tokens.json`, which the plan names, is overridden and unused. I added a one-line note there saying so. No group owns the v2 file.
- `packages/ui-web/scripts/sync-tokens.mjs` and `sync-v2-tokens.mjs`: they write two CSS files group T owns. No group owns them.
- `packages/ui-native/src/v2/tokens.ts` and `packages/ui-web/src/v2/tokens.ts`: generated copies, written by the token build.
- Tests in `packages/tokens`, `ui-native` and `ui-web`: new ones, and three old assertions of the old values updated. One snapshot updated.
- `STATUS.md` was not touched, because group T does not own it. Suggested line: "pft (M2-01 to M2-04, motion tokens and `design/MOTION.md`): finished; other premium feel groups can start."

## Tests run

Unit tests only. No database tests.

```
packages/tokens      Test Files  3 passed (3)      Tests  21 passed (21)        typecheck 0  lint 0
packages/ui-native   Test Files  16 passed (16)    Tests  1276 passed (1276)    typecheck 0  lint 0
packages/ui-web      Test Files  15 passed (15)    Tests  1303 passed (1303)    typecheck 0  lint 0
apps/web             Test Files  94 passed (94)    Tests  1698 passed (1698)    typecheck 0  lint 0
apps/mobile          Test Files  104 passed (104)  Tests  1698 passed | 2 skipped (1700)  typecheck 0  lint 0
apps/admin           Test Files  9 passed (9)      Tests  93 passed (93)        typecheck 0  lint 0
packages/geo         Test Files  7 passed (7)      Tests  122 passed (122)      (reads brand/tokens.json)
```

`pnpm turbo` could not start any task in this container ("Exec format error"), so each package's own scripts were run with `pnpm --filter`. The spring variables were also read back in headless Chromium, with Reduce Motion on and off.

## Done when, line by line

- **M2-01 passes its tests:** yes. Springs, times (all 350 ms or less) and curves are tested in `packages/tokens`.
- **M2-02 passes its tests:** yes. `packages/ui-web/test/tokens.test.ts` checks that no old name has a value of its own.
- **M2-03 passes its tests:** yes. Both kits test the springs, the rule and that the hook is one and the same.
- **M2-04:** written. It is a document, so no test covers it.
- **No screen changed by accident:** yes, as far as code search and tests show. The only values that changed are `slow` and `celebrate`. Only one screen style reads either: the guest page's moon rise (`apps/web/app/(guest)/_styles/guest.css`, line 208) now takes 350 ms, not 240. That is on purpose (M2-01); M8-12 replaces it anyway. No screenshots were taken.

## Known limits

- **One choice to confirm.** M3-06 says a `light` haptic on switch and segment. The 4 Dec spec says `selection`. `design/MOTION.md` says `selection`. If the plan should win, change one table row.
- Springs have not been felt on a real phone.
- Browsers without `linear()` (Safari before 17.2) show no motion where a spring variable is used. In `element.animate` an unknown curve throws.
- `scripts/design/check-taste.mjs` allows only 120, 150, 180 and 240 as written numbers. `MOTION.slow`, `MOTION.celebrate` and the variables pass it; a typed 300 or 350 would be flagged.
- Outside group T: the phone's first kit still asks through `theme.reduceMotion`, and `apps/mobile/src/shell/frame.tsx` has its own small `MOTION` table (group P2). The kits' motion galleries do not list the new names (P1, W1).
- `apps/site` and the design prototypes keep committed copies of the tokens. They were not regenerated.
- The assigned branch's name does not follow the repo's `cloud/tonightly-<task>` rule and names a vendor (decision 146). Rename it when landing.

## What is left

Nothing in M2. Land the branch (`main` is merged in). Then P1, P2 and W1 can start M3 and M4.
