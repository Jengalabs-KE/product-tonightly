# pdes13, targeted check c1 (after round 1)

Checked: `git diff 0cab6cb0..11c2aae8` on `oracle/pdes13` (tip `11c2aae8`). The fix is commit `c3d2bfea` (fix1). Reviewer
ran as opus, high, on a Mac seat; a fresh session that did not write the fix. Report only.

```
Round: 2
Findings: 2
Blockers: 0
Majors: 0
1. [low] packages/ui-web/src/tokens/extra.json and packages/ui-native/src/tokens/extra.json The `$bridge` note does not mention the new `button-dark` and `on-button-dark` keys (disclosed in the fix1 hand-over). Fix: add one line saying the dark button lifts to grey-200 in dark because v2's dark `bg` equals `ink`.
2. [low] packages/ui-web/test/__snapshots__ The web gallery snapshot has no dark-variant button, so on the web only the token test and the contrast pair guard the change (native has a snapshot line). Fix: add a dark-theme `tn-btn-dark` to the web gallery snapshot when pdes01 next touches it.
Tests: pass
Verdict: minors only
```

## Earlier blockers and majors

| # | Round 1 finding | Now | Evidence |
| --- | --- | --- | --- |
| 1 | [major] In dark theme the "dark" button ("I'll book myself") fills with `ink` = dark `bg` `#17181C`, so it vanishes; no 3:1 pair guards it | Fixed | New keys `button-dark` / `on-button-dark` in both kits' `extra.json`: light `{color.neutral.ink}` (`#17181C`) with `#FFFFFF`, as before; dark `{color.neutral.grey-200}` (`#D3D6DC`) with `{color.neutral.grey-950}` (`#17181C`). Web `kit.css:65` `.tn-btn-dark { background: var(--button-dark); color: var(--on-button-dark); }`; `tokens.css` sets both in `:root`, the dark media query, `.tn-dark` and `.tn-light`. Native `Button.tsx:43` `dark: { bg: c["button-dark"], fg: c["on-button-dark"] }`. New pair "Dark button fill on page" (`ui`, 3:1) in both `pairs.ts`; dark row 12.18:1, light 16.40:1. The "Dark button" text pair now reads the keys (dark 12.18:1). Both `CONTRAST.md`: 170 checks, all pass. Native snapshot changes only the dark "I'll book myself" button. Nothing hard-codes the old fill any more (`grep` for `neutral-ink); color: #fff` and `bg: ink, fg: "#FFFFFF"` in both kits prints nothing) |

## Round 1 minors, still open (not in fix1's scope)

- 2 [minor] Dark primary button is Cobalt 300 with dark text, not Cobalt with white (founder or designer call; pdes01).
- 3 [minor] Figtree is not loaded on the web.
- 4 [low] The dependents' load failures were not compared with `main` (server).

## What was checked

- Only the 15 files in the fix1 stat changed; no pair, threshold or test was removed or weakened. The one edited pair
  ("Dark button") moved from fixed colours to the new keys, which hold the same light values.
- Light theme looks as before: light `button-dark` is `ink` and `on-button-dark` white, pinned in both `tokens.test.ts`.
- Generated files are in step: `node scripts/sync-tokens.mjs --check` prints "Tokens are up to date." in both kits.

## Tests (Mac, lean install of the two kits only, load under 30)

- ui-web `vitest run test/tokens.test.ts test/contrast.test.ts test/snapshots.test.tsx`: "Test Files 3 passed (3)", "Tests 241 passed (241)"
- ui-native same three files: "Test Files 3 passed (3)", "Tests 240 passed (240)"
- `pnpm typecheck`: ui-web exit 0, ui-native exit 0
- Not run here: the other kit test files and lint (the builder pasted full runs: ui-web 996/996, ui-native 1128/1128, lint pass).
