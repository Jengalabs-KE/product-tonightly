Check: 2
Fixed: 1
Still open: 0
Tests: pass

1. fixed: the new Explore now follows the page's theme (`<html data-theme>`), and the place search has no `.p2`. Measured in headless Chromium, not only reasoned: on a light device with dark chosen, and on a dark device with light chosen, the Explore root, the top bar and every notice and badge take one theme, and the lowest contrast is 4.62:1.

Reviewed: `origin/oracle/pui30` at `75005075`. Fix diff read: `git diff f37bc162 75005075 -- apps` (7 files under `apps/web/app/(consumer)/explore/`).
Reviewer: a fresh session that did not write this code and is not the builder or the fixer. Model opus, effort high.

## Round 2 major 1: fixed

What changed, with lines:
- `explore/layout.tsx:12` now returns `<>{children}</>`. It still loads `@tonightly/ui-web/v2.css` (`:8`) and `./explore-theme.css` (`:9`). So the place search (`places-explore.tsx`) has no `.p2`.
- `explore/ExploreView.tsx:21,51` wraps the whole new Explore in `ExploreTheme`. That draws `<div class="xpl-theme" style="--xpl-light-*; --xpl-dark-*">` around `ThemeProvider theme="system" className="xpl-root"` (`ExploreTheme.tsx:20-25`). The values come straight from the kit's `tokens.theme.light` and `.dark` (`ExploreTheme.tsx:11-18`), all 35 roles.
- `explore/explore-theme.css:6-53` (`html[data-theme="dark"] .p2.xpl-root`) and `:54-100` (`html[data-theme="light"] .p2.xpl-root`) map every role, plus the 9 depth roles the kit changes at night, and `color-scheme`. `:105-115` (`.p2.xpl-root`) builds the tone variables (`--success-soft`, `--warning-soft`, `--error-soft`, `--error-strong`, `--on-glass`, `--scrim`, `--glow-text`, `--badge-glow`, `--on-badge-glow`) from those roles. `:117-118` uses the kit's `--success-text` and `--warning-text` for the old badges.

The tests that pin it (`explore/explore-theme.test.tsx`):
- "the layout loads v2.css and explore-theme.css, and draws no .p2 of its own" (`:41`); `layout.test.tsx` checks the same.
- "the new Explore is drawn inside the .p2 root with the Explore root class" (`:49`): the page starts with the root and ends with it, so the controls, the loading state and the why sheet are inside.
- "the root carries both themes' colours, straight from the kit's tokens" (`:58`).
- "the default place search has no .p2 anywhere" (`:70`), plus `places-explore.test.tsx:87`, which renders three addresses (`{}`, `q=test`, `view=map`) and finds no `p2` class and no `xpl-`.
- `<html data-theme="%s"> sets every role of the kit on the Explore root`, for light and dark (`:77`). This is the test pinning both theme cases.
- `<html data-theme="%s"> also sets the depth roles the kit changes at night`, for light and dark (`:83`).
- "the page's choice beats the device's" (`:92`), and "every variable the old kit's tones read is set on the Explore root, so none comes from :root" (`:99`).

These tests read the CSS text; none renders a page in a browser. The headless run below fills that gap for this check.

### Attacks, each checked

- **Dark chosen on a light device.** `html[data-theme="dark"] .p2.xpl-root` has specificity (0,3,1). The kit's light values sit on `.p2` (0,1,0); its device rule `@media (prefers-color-scheme: dark) { .p2.p2-system }` is (0,2,0) and does not apply on a light device anyway. So the dark values win. `:root[data-theme="dark"]` in the old `styles/tokens.css:169` makes the top bar dark too. Measured: top bar `#F4F1F7` on `#1C1A21`, Explore root `#F3F4F6` on `#17181C`, both dark.
- **Light chosen on a dark device.** The kit's device rule `.p2.p2-system` (0,2,0, `v2/tokens.css:158`, `v2.css:41`, `v2.css:494`) loses to `html[data-theme="light"] .p2.xpl-root` (0,3,1), whatever the file order. The old `:root:not([data-theme="light"])` device rule (`styles/tokens.css:131`) is switched off by the same attribute. Measured: both light.
- **No `data-theme` (follows the device).** The root layout sets the attribute only when `tn.theme` is `light` or `dark` (`app/layout.tsx:40`). With no attribute neither mapping rule applies; `.p2-system` follows the device, and the old `:root` follows the device through the same media query. They agree. Measured on both devices.
- **Every variable the old kit's tones read.** I listed what `.tn-n-*` and `.tn-b-*` read (`styles/kit.css:143-152`, `:195-199`): `--accent`, `--on-accent`, `--badge-glow`, `--on-badge-glow`, `--primary-soft`, `--primary-text`, `--success-soft`, `--success`, `--warning-soft`, `--warning`, `--error-soft`, `--error-strong`, `--glass`, `--on-glass`, `--surface-2`, `--text-muted`, `--text`, `--text-2`, `--color-neutral-ink`. Each is a mapped role or set in the base rule, except `--color-neutral-ink`, which is a fixed palette colour. The old-kit names the fix does not set (`--glow-soft`, `--flare-soft`, `--on-success`, `--whatsapp`, `--on-whatsapp`) come from `:root`, which now follows the same choice as the Explore root in all three cases above, so they cannot mix themes.
- **Specificity of the base rule.** `.p2.xpl-root` (0,2,0) beats the kit's own `--success-soft`, `--warning-soft` and `--error-soft` on `.p2` (0,1,0, `v2.css:489-491`). It ties with `.p2.p2-system` in the media rule but that rule sets none of these names.
- **The why sheet is inside the root.** `WhySheet` is drawn inside `ExploreCard` inside `Results` inside `ExploreView`; the test at `explore-theme.test.tsx:49` checks the page ends with the root's closing tags. `ExploreLoading` is drawn by `ExploreControls`, also inside. No `loading.tsx` or `error.tsx` sits in the route that could draw a v2 part outside the root.
- **The place search has no `.p2`.** `layout.tsx` draws only a fragment; `places-explore.tsx` imports no `ThemeProvider` or `ExploreTheme`. Checked by the two tests above.
- **`v2.css` still loads.** `layout.tsx:8`, checked by `layout.test.tsx` and `explore-theme.test.tsx:41`.

### Contrast, measured

I loaded the built `dist/styles.css` (old tokens and kit), `dist/v2.css` (v2 tokens and kit) and `explore-theme.css` into headless Chromium. The page had the real `xpl-theme` wrapper, with the variables taken from the built kit tokens, and the `p2 p2-system xpl-root` root. I read the computed colours and blended any see-through background with what is behind it. Six runs: device light or dark, times `data-theme` dark, light or unset. Script: the session scratchpad (`measure.mjs`); not committed, as this part may touch only two files.

| Part | Dark page theme (any device, or unset on a dark device) | Light page theme (any device, or unset on a light device) |
|---|---|---|
| Notice, warning (`tn-n-warning`), the "can't reach our listings" notice | `#F3F4F6` on `#372E22`, 12.11:1 | `#17181C` on `#EAE0D5`, 13.62:1 |
| Badge, warning (`tn-b-warning`), "Closed" | `#FFB547` on `#372E22`, 7.58:1 | `#8A4600` on `#EAE0D5`, 5.45:1 |
| Notice, success / error / dusk / plain | 12.35 / 13.20 / 13.31 / 9.58 | 13.63 / 13.24 / 14.46 / 7.59 |
| Badge, success / error / dusk / glow | 7.15 / 5.25 / 7.01 / 7.01 | 5.05 / 5.11 / 6.02 / 6.02 |
| Badge, glass / new / promo | 15.00 / 7.18 / 5.45 | 17.30 / 5.20 / 4.62 |
| Page text / muted text on the root | 16.12 / 6.93 | 16.40 / 5.00 |

The two dark-theme runs (dark chosen on a light device, dark chosen on a dark device) gave the same colours, so the page's choice wins over the device. The same is true of the two light-theme runs. Every pairing is at least 4.62:1; round 2's 1.0:1 and 1.4:1 notices are gone.

## New issues from the fix

No new blocker or major. Low, for the record, not counted:
- `explore-theme.css` does not map `--seg-track`, which the kit sets per device (`v2.css:491-495`). With a choice that differs from the device, a `.seg` control would use the other theme's mix (9% or 12% of the text colour), but still the right text colour. The new Explore draws no `.seg` (`ExploreParts.tsx` uses `.chips` and `.chip`), so nothing shows today.
- The dark mapping uses `--color-neutral-grey-950` (`#17181C`) where the kit's own dark rule uses `#000` for `--dim` and the large shadow. A slightly lighter scrim when dark is chosen than when the device is dark. Cosmetic.
- The buzz badge on an Explore card (`ExploreCard.tsx:42`, `tone="glow"`) changes colour: the base rule sets `--badge-glow` to the v2 primary soft and `--on-badge-glow` to the primary text, so it is now blue (`#1B46D1` on `#DFE8FF` light, `#93B2FF` on `#1D2747` dark) where before fix2 it took the old orange `#FFB54F` from `:root`. Readable (6.02:1 and 7.01:1) and in line with v2's Cobalt palette, but it is a look change the fix hand-over should name. Low.

Round 2 minor 2 (the comment) is fixed too: `layout.tsx:1-7` now says what `.p2` changes and that the place search has none. Minors 3 and 4 were left on purpose, as stated.

## Tests

Run here on `75005075`, after `pnpm install --frozen-lockfile --config.strict-dep-builds=false` and building `@tonightly/ui-web`, `@tonightly/geo`, `@tonightly/fixtures` and `@tonightly/payments`, each wrapped in `timeout 900`. (`pnpm turbo run build` could not start its tasks in this container, "Exec format error"; the same four builds ran with `pnpm --filter ... run build` and passed.)

- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/explore/vitest.config.ts"`: `Test Files  6 passed (6)`, `Tests  143 passed (143)`. This includes `explore-theme.test.tsx`, `layout.test.tsx` and `places-explore.test.tsx`.
- `pnpm --filter @tonightly/web typecheck`: pass (`tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/web lint`: pass (`eslint .`, no output).
- Also run: the headless Chromium contrast check above (6 runs).
- Not run: the full suite, kit package tests (the fix did not touch the kits), database tests (none touched).

Verdict: clean. No blocker or major left from round 2, and the fix brought in none.
