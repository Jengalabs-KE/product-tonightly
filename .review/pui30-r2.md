Round: 2
Findings: 4
Blockers: 0
Majors: 1

Reviewed: `origin/oracle/pui30` at `02400807a4568d1b49fa6c3669df0dc27b2ebe67`. Fix diff read: `git diff da0cf006 origin/oracle/pui30` (4 files: `explore/layout.tsx`, `explore/layout.test.tsx`, `explore/explore.test.tsx`, `.handover/pui30-fix1.md`).
Reviewer: a fresh session that did not write this code and is not the builder, the fixer or the round 1 reviewer. Model opus, effort high.

## Round 1 blocker and major

1. [blocker, round 1] `/explore` never loaded `v2.css` or the v2 `ThemeProvider`. **Fixed.** `apps/web/app/(consumer)/explore/layout.tsx` imports `@tonightly/ui-web/v2.css` and wraps the route in `<ThemeProvider theme="system">`, so the pills, chips, `.sheet-wrap`/`.sheet`, the 44px "Not for me" button and switch row, and `.sr` text are all styled again. Round 1's attacks re-run by reading: the v2 sheet (`.p2 .sheet-wrap`, `position: fixed`, `z-index: 75`) sits above the old tab bar (`.c-tabs`, `z-index: 30`), and its `<li>` parent makes no stacking context; no app file outside `/explore` mounts `TimeSwitch`, `KindChips`, `WhyLine`, `WhySheet` or `ExploreSourceLine`; no class name the v2 CSS styles (`btn`, `chip`, `sheet`, `sr`, `c-muted`, ...) is used bare by the Explore files or the shared components they draw. Tests: `layout.test.tsx` (children inside `<div class="p2 p2-system">`, `v2.css` imported) and the 5 round 1 failures in `explore.test.tsx` now pass. But the fix brings in a new major (finding 1) and a minor (finding 2).
2. [major, round 1] The builder never ran the `apps/web` tests. **Fixed.** The fix hand-over pastes the `apps/web` Explore run (131 of 131), typecheck and lint. Rerun here, same results (see Tests).

## The test changes in `explore.test.tsx`

None weakens a check. (a) `parts()` now splits on `<div class="sheet-wrap"`, the v2 sheet's own wrapper; when it is missing the sheet is `""` and every sheet check still fails, which is how round 1's 4 sheet failures showed up, so the split is not vacuous. (b) The kind-chip regexes now need `><span>All kinds`, which is stricter than before. (c) "Not for me" now allows attributes on the inner span (`<span[^>]*>`), which the v2 button needs for its `t-headline` class; it still needs a button wrapping a span wrapping exactly "Not for me".

## Findings

1. [major] `apps/web/app/(consumer)/explore/layout.tsx:9` (with `packages/ui-web/src/v2/tokens.css:2` and `:158`). On `/explore` the app's own theme choice is ignored, and some old-kit text becomes unreadable when that choice differs from the device. The old kit and v2 use the same CSS variable names (`--bg`, `--text`, `--surface`, `--primary`, `--warning`, `--glass` and more). `.p2` sets the v2 values for its whole subtree, and `.p2-system` picks light or dark only from `prefers-color-scheme`; it never reads `<html data-theme>`, which the root layout sets from the Me page's theme switch (`localStorage "tn.theme"`). Variables v2 does not define (`--warning-soft`, `--success-soft`, `--error-soft`, `--error-strong`, `--glow-text`, `--scrim`, `--on-glass`) still come from `:root`, which does follow `data-theme`. So on `/explore` one old-kit part can take its background from one theme and its text from the other. Real cases on the live default page (the place search, `places-explore.tsx`, which the layout now wraps too although it uses no v2 part): (a) dark chosen in the app on a light device: the main area is drawn light under a dark top bar and footer; the "We can't reach our listings right now" notice (`places-explore.tsx:101`, `TrendingSection.tsx:32`, `ExploreView.tsx:56`; `.tn-n-warning` = `--warning-soft` #3D2E14 behind `--text` #17181C) is about 1.4:1, and the "Closed" badge on a place tile (`cards.tsx:24`; `.tn-b-warning`, #A85700 on #3D2E14) about 2.5:1. (b) light chosen on a dark device: the main area turns dark under a light top bar, and the same notice is #F3F4F6 on #FFF1D6, about 1.0:1, so the text cannot be seen. Before this fix the place search had no `.p2` and followed `data-theme` throughout, so this is new with the fix; the fix hand-over names the dark-on-light half as a known limit. Rated major: a real setting gives a wrong and unreadable result on a main page. Fix: map `html[data-theme="dark"|"light"]` onto the `.p2` root on Explore, as `plan.css` does for `.p2.plw-root` (or move that mapping into the kit so every `.p2` root gets it), and draw `.p2` only around the new Explore (`ExploreView`), not around the place search; add a test that pins both theme cases (for example, that the Explore root carries the class the mapping keys on, and that the mapping file covers every variable the old kit's tones read).
2. [minor] `apps/web/app/(consumer)/explore/layout.tsx:4`, `.handover/pui30-fix1.md` (finding 1 line). The comment and hand-over say the old-kit parts "use the tn- classes, which .p2 does not touch". They are touched, through the shared variable names above: on both `/explore` pages every old-kit part (buttons, the search field, chip links, place and event tiles, notices, badges) is now drawn in v2 Cobalt colours (`--primary` #2457F5 instead of #5B2EDB, `--bg` #F5F6F8 instead of #FAF7F2), while the top bar, footer and tab bar outside `.p2` keep the old palette. `.p2` also sets `font: 400 1.0625rem/1.375rem` with the system font stack and `letter-spacing: -0.43px`, which every element without its own font inherits (text in old-kit parts that set no font, and `c-` classes from `consumer.css`). Box sizing does not change (`globals.css` already sets `border-box` on everything). Latent: `.p2` sets `--glass` to a light see-through surface while `--on-glass` stays white, so a `tn-ibtn-glass` or `tn-b-glass` part placed on `/explore` would be white on near-white; none is there today. The place-search page comment (`page.tsx:2`) still promises that page "unchanged". Fix: keep `.p2` off the place search (finding 1's fix), and correct the comment and hand-over to say what `.p2` changes.
3. [minor] `packages/ui-native/src/explore/ExploreParts.tsx:4,55`, `packages/ui-web/src/explore/ExploreParts.tsx:4,20`. Carried from round 1 finding 3, left on purpose: literal sizes in the parts; the header overstates what the scan test proves. Not changed by the fix.
4. [minor] `packages/ui-web/src/explore/ExploreParts.tsx:49`, `packages/ui-native/src/explore/ExploreParts.tsx:48`. Carried from round 1 finding 4, left on purpose: when `windows` leaves out the chosen pill, the radio group shows with nothing checked. Not changed by the fix.

## Other checks

- No secrets, personal data or hard-coded local paths in the fix diff. No `main` change; no workflow change. The diff stays inside the four files named above.
- `layout.test.tsx` checks the `v2.css` import by reading the source text, not by behaviour. Acceptable for an import, but it cannot catch finding 1.
- Not viewed in a browser. Findings 1 and 2 are read from the CSS (`v2/tokens.css`, `v2/v2.css`, `styles/tokens.css`, `styles/kit.css`, `consumer.css`, `globals.css`, `plan.css`) and the drawn markup; the contrast figures are worked out from the hex values.

## Tests

Run here on `02400807`, after `pnpm install --frozen-lockfile --config.strict-dep-builds=false` and building `@tonightly/ui-web`, `@tonightly/geo`, `@tonightly/fixtures` and `@tonightly/payments`, each wrapped in `timeout`:

- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/explore/vitest.config.ts"`: `Test Files  5 passed (5)`, `Tests  131 passed (131)` (includes `layout.test.tsx` and `explore.test.tsx`).
- `pnpm --filter @tonightly/web typecheck`: pass (`tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/web lint`: pass (`eslint .`, no output).
- Not run: the kit package tests (the fix did not touch the kits), the full suite, any database test (none touched), and any browser or look check.

Tests: pass
Verdict: fix needed
