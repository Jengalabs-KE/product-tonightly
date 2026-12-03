# pdes13, review round 1

Round: 1
Findings: 4
Blockers: 0
Majors: 1
1. [major] packages/ui-web/src/styles/tokens.css:196 (and :251; native `packages/ui-native/src/tokens/generated.ts:41` `ink` vs `:172` dark `bg`) In dark theme the "dark" button variant ("I'll book myself", a booking-path action) loses its shape. The kit fills it with `ink` (native `Button.tsx:43` `dark: { bg: ink }`, web `.tn-btn-dark`), and v2 made dark `bg` the same `#17181C` as `ink`. Compare `.shots/pdes13/before-buttons-dark.png` (a visible lifted pill) with `after-buttons-dark.png` (bare white text on the page: it reads as a label, not a button). The contrast suite passed only because it has no 3:1 pair for a button fill against the page. Fix: give the dark button a lifted fill in dark (a dark-theme value that is not `bg`, e.g. v2's raised surface), and add a non-text pair "dark button fill on page, 3:1" to `pairs.ts` in both kits so it cannot come back. If the kit change has to wait for pdes01, do not ship the bridge to the dark theme without it.
2. [minor] packages/ui-web/src/tokens/extra.json (dark has no `primary` map) The goal's look-for says filled buttons are Cobalt with white text in light and dark. Dark gives Cobalt 300 `#93B2FF` with dark text (`after-buttons-dark.png`, "Start a plan"). The builder records why (one kit `primary` role also drives toggle, focus ring and slider marks, which fail 3:1 on full Cobalt). v2 already names the split this needs: `primary-fill` Cobalt and `on-primary-fill` white (`brand/v2/tokens.json:150-151`, dark). Fix: founder or designer call; then use v2's `primary-fill`/`on-primary-fill` for button fills in the kit (pdes01), leaving `primary` for marks.
3. [minor] packages/ui-web/src/tokens/generated.ts (typography `fontFamily`, Figtree first) The v2 type tokens now name Figtree first for web, but neither the kit gallery nor `apps/web` (outside the guest pages' `guest-v2.css`) loads Figtree, so the web falls back to system fonts. The shots were taken with that fallback, so they do not show the intended type. Fix: load Figtree where the web kit is used (or record that the system stack is the intended web font), and re-shoot.
4. [low] .handover/pdes13-build.md (Tests) The six `apps/web` and nine `apps/mobile` test files that fail to load ("Failed to resolve entry for package @tonightly/analytics") were not compared with an unchanged tree, so it is not shown that they fail the same way on `main`. Fix: run the dependents once where `@tonightly/analytics` builds (server).
Tests: pass
Verdict: fix needed

## What was checked

- Branch `oracle/pdes13` at `0cab6cb0`, against `main` at `ad6fffae` (`git diff ad6fffae...0cab6cb0`).
- Round 1 was earned: the build hand-over has a definition of done, a self-check, the test and lint results and the
  known limits. Turbo could not start there; it ran each package's lint, typecheck and test instead and said so.
- Goal met in substance: both kits read `brand/v2/tokens.json` (`sync-tokens.mjs` in both); `brand/v2/tokens.json` is
  not in the diff; `pairs.ts` is not in the diff, and both `CONTRAST.md` still say 168 checks, all pass (168 before).
  No threshold or pair was removed or weakened. The test edits only move pinned values to v2 (`#2457F5`, `#17181C`,
  radius 16).
- Role maps checked against v2: `cobalt-400` is `#6690FF` and `#4F7DFF` is v2's `gradient.cobalt` first stop; v2's
  `moon` is an alias of `gradient.cobalt`, so mapping the role (not the test) is fair. `applyRoles` throws on an unknown
  path or a non-token; `resolveExtra` reads only `light` and `dark`, so the new `roles` and `$bridge` keys do not leak
  into the generated extras.
- Native fonts: `typeStyle` picks the display or body font map by whether the variant's first family equals
  `font.family.display[0]` (Figtree). Only `display-xl` and `display` match, so headings still use the loaded
  Bricolage faces and body text the loaded Plus Jakarta faces. No unloaded font name reaches React Native.
- Shots (`.shots/pdes13/`): light "Start a plan" is Cobalt with white text; light and dark otherwise readable; the
  orange glow is gone; the huddle vote and plan card read well in dark. Finding 1 is the one broken-looking element.
- Rules: no secrets, personal data or hard-coded paths; no workflow files; no AI mention in the branch's commits.

## Tests

See the hand-over `.handover/pdes13-rev1.md` for the count lines.
