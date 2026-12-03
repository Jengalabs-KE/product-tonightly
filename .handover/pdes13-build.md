# pdes13-build hand-over (attempt 1, token bridge)

Status: finished

Model: sonnet, effort: high

Branch: claude/pdes13-build-a1-wc0sq3

## What was done

Both v1 kits (`packages/ui-native`, `packages/ui-web`) now read `brand/v2/tokens.json`. The contrast gate passed after three role maps, so the bridge ships. No threshold, pair or test was removed or weakened. `brand/v2/tokens.json` is untouched.

- `scripts/sync-tokens.mjs` (both kits): `source` points at `brand/v2/tokens.json`; header comments updated. New `applyRoles()`: `loadTokens()` of the brand file also applies the `roles` block of `extra.json` before aliases resolve, so the existing token tests keep calling `loadTokens()` unchanged.
- Generated files rebuilt: both `generated.ts`, web `tokens.css`. `sync-tokens.mjs --check` passes in both kits.
- Both `CONTRAST.md` regenerated: 168 checks, 0 fail (same 168 as before, both kits).

## Roles mapped in extra.json (each one failed a contrast test on the plain v2 value)

Same in both kits, except the last row.

| Role | v2 value gave | Mapped to | Result |
| --- | --- | --- | --- |
| `color.brand.flare` (role) | Flare stamp: ink on Jacaranda `#9B3CD9` = 3.41:1 (light and dark) | Jacaranda 300 `#D585F5` (v2's own `flare-300`) | passes |
| `color.gradient.moon` (role) | Glow button: ink on gradient end `#1E4FE6` = 2.80:1 (light and dark) | Cobalt 400 `#6690FF` to `#4F7DFF` (v2 gradient's own first stop); ink 4.84:1 or more at the darker end | passes |
| `success` (light theme only) | Success badge and Freshness pill: `#1A7F46` on `#DFF3E7` = 4.35:1 | `{color.status.success-700}` `#136B3A` (v2's `success-text`) | passes |
| `shadow-glow` (web only, light and dark) | not a contrast failure: v2 uses no coloured glows, and `kit.css` falls back to an orange shadow under the Glow button | `0 0 0 0 #00000000` | shadow gone |

Why `roles` exists: the two failing glow and flare pairs read `tokens.color.*` straight from the brand tokens (`pairs.ts`, `kit.css`), not from the theme colours that `extra.json` could already override. `pairs.ts` and `kit.css` are outside this part's file list, so the only way to map those roles was a small `roles` block in `extra.json`.

Token test pins moved to the v2 values (same assertions, new source): web `primary` `#5B2EDB` to `#2457F5`, dark `bg` `#1C1A21` to `#17181C`; native `radius.lg` 20 to 16. Native snapshots updated (64): colours, v2 radius, and the v2 type scale (fonts and weights); no markup or structure changes. Web snapshots needed no update.

## Tests (run in this container)

- Before: ui-native 13 files / 1125 tests pass; ui-web 11 files / 993 tests pass.
- After: ui-native 13 files / 1125 tests pass; ui-web 11 files / 993 tests pass.
- `tsc --noEmit` clean and `eslint .` clean in both kits.
- `sync-tokens.mjs --check`: "Tokens are up to date" in both.
- Contrast: 168 checks, 0 fail in both kits.
- `pnpm turbo run lint typecheck test --filter='...[origin/main]'` could not run: turbo fails to start tasks here (`Exec format error (os error 8)` on `@tonightly/analytics#build`, `ui-web#build`, `ui-web#lint`). I ran each package's lint, typecheck and test script directly instead (results above).
- Dependents (diff scope): `apps/web` 183 tests pass, `apps/mobile` 240 tests pass. Six web and nine mobile test files fail to load: "Failed to resolve entry for package @tonightly/analytics" (its build cannot run here). That is not caused by this change, but I did not check it against an unchanged tree.

## Shots (`.shots/pdes13/`, 390 wide, 2x, web kit gallery stories)

`before-*` and `after-*` for `buttons`, `plan-card`, `huddle-vote`, light and dark. Native app screens were not shot (no simulator here); the native kit gets the same tokens.

- Light: the filled "Start a plan" button is Cobalt `#2457F5` with white text. Page is paper-cool grey `#F5F6F8` (v2 bg).
- Dark: the filled button is Cobalt 300 `#93B2FF` with Grey 950 text, not white. See known limits.

## Self-check

- Both generated token files come from the v2 source and `--check` passes: yes.
- Contrast passes with no threshold or pair removed: yes (168 = 168).
- Cobalt filled button with white text, light: yes. Dark: no, by v2's own rule (below).
- Never edited `brand/v2/tokens.json`; touched only files on the list.
- Slip: one Bash call chained several commands with `&&` (the brief says one command per call). No effect on the result.

## Known limits

1. **Dark filled button is Cobalt 300 with dark text, not Cobalt with white text.** That is v2's own rule (BRAND-V2: "Don't put white text on Cobalt 300 in dark"). I tried mapping dark `primary` to full Cobalt with white text (v2's `primary-fill`/`on-primary-fill`, which the done-when wants). It failed three dark pairs at 2.85:1 against 3:1: Toggle on (track vs page), Focus ring on card, Slider handle ring. The kit uses one `primary` role for the button fill and for those marks, so only an invented hex (not in v2) would pass. I reverted the attempt and shipped nothing for it. Decision for Nilay/designer: accept Cobalt 300 in dark, or split the role in the kit (pdes01 kit work).
2. **The Glow button is now soft blue with dark text**, not Cobalt with white text. The kit hard-codes ink text on it (`kit.css` `.tn-btn-glow`, native `Button.tsx`), and ink on Cobalt 500 is about 3.97:1. Only the `primary` variant gives Cobalt with white text.
3. **Dark `dark` button variant ("I'll book myself") has no visible shape in dark theme.** It fills with `ink` `#17181C`, which v2 made the same colour as the dark page background. Text is still readable and the contrast test passes (white on ink), but the pill disappears. Fix belongs in the kit (use a lifted grey fill in dark): pdes01.
4. **v2 type and shape come along**, because they are in the same token file: web fonts become Figtree plus system stacks, headings and weights change, `overline` is no longer uppercase, `radius.lg` is 16. The app must load those fonts: native expects `PlusJakartaSans_400Regular` and `_600SemiBold` per the generated type tokens (I did not check the mobile font loader), and the web kit gallery does not load Figtree, so it falls back to a system font in the shots.
5. Avatar colours (`lib/format` `AVATAR_COLORS`) and the plan-card night hero use fixed v1 hexes, not tokens: they stay purple/orange, as in the plan-card shot.
6. `plan-card` is a night hero in both themes, so its light and dark shots look alike.

## What is left

- Designer review of the shots (decision 144 caps), then "Mac merge seat Plansy".
- Founder call on limit 1 (dark button colour) and limit 3.
- Run turbo on a machine where it starts, and the `apps/*` tests once `@tonightly/analytics` is built.

## Founder said

(nothing typed in this session)
