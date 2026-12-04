Status: finished
Model and effort I ran as: sonnet, medium
What I did: Moved the v2 root (.p2) off the whole /explore route onto the new Explore only (ExploreView, through new ExploreTheme.tsx); the default place search has no .p2 again.
Added explore-theme.css: html[data-theme="dark"|"light"] sets all 35 kit roles and the depth roles on the Explore root (.p2.xpl-root), plus the tone variables v2 does not define (--success-soft, --warning-soft, --error-soft, --error-strong, --on-glass, --scrim, --glow-text, --badge-glow), so nothing comes from :root.
Corrected the layout.tsx comment; added tests (new explore-theme.test.tsx, updated layout.test.tsx, one new place-search test).
Files changed: apps/web/app/(consumer)/explore/ExploreTheme.tsx (new), explore-theme.css (new), explore-theme.test.tsx (new), layout.tsx, layout.test.tsx, ExploreView.tsx, places-explore.test.tsx, .handover/pui30-fix2.md
Wiring files touched: layout.tsx (now only loads v2.css and explore-theme.css and passes children through)
Tests run and result:
- install and builds of ui-web, geo, fixtures, payments: pass.
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/explore/vitest.config.ts"`: pass. "Test Files  6 passed (6)" and "Tests  143 passed (143)" (was 131; the why-sheet checks in explore.test.tsx are untouched).
- `pnpm --filter @tonightly/web typecheck`: pass (tsc --noEmit, no errors). It failed once on an array type in my new place-search test; fixed, rerun clean.
- `pnpm --filter @tonightly/web lint`: pass (eslint ., no output).
Self-check against the brief:
- Place search has no .p2: places-explore.test.tsx "is drawn with no v2 root" (list, search, map) plus the six saved page snapshots still match; layout.test.tsx checks the layout adds no .p2.
- New Explore inside .p2 with the root class and v2.css loaded: explore-theme.test.tsx (real page markup starts with `xpl-theme` > `p2 p2-system xpl-root`, contains the page and list) and layout tests (v2.css and explore-theme.css imports).
- dark and light mapping: explore-theme.test.tsx, one case each, every one of the 35 roles equals `var(--xpl-<theme>-<role>)`, plus color-scheme and the nine depth roles.
- mapping covers every variable the old kit's tones read: the test reads every var() in the `.tn-n-*` and `.tn-b-*` rules of kit.css and fails if any is in neither the role mapping nor the base rule.
- 143 explore tests pass; typecheck and lint pass.
Known limits: No browser check. Contrast of the notice and badge was reasoned from the variable pairing (both now come from the same theme), not measured. The tinted notice backgrounds are new mixes (14% of the tone over --bg) rather than the old kit's soft colours, and `.tn-b-success` and `.tn-b-warning` text uses the kit's *-text roles on Explore only.
What .p2 changes (for the record): it sets the v2 values of the CSS variables the old kit shares (--bg, --text, --surface, --primary, --warning, --glass and more), so old-kit parts inside are drawn in v2 Cobalt colours; and it sets the page font (system stack, 17px/22px, letter-spacing -0.43px) that elements without their own font inherit. The top bar, footer and tab bar outside .p2 keep the old palette.
What is left or risky:
- Minors 3 and 4 of round 2 (kit files `packages/ui-web/src/explore/ExploreParts.tsx` and `packages/ui-native/src/explore/ExploreParts.tsx`: literal sizes; radio group with nothing checked when `windows` leaves out the chosen pill) are left, as the brief says.
- The page's `page.tsx` header comment still says the place search is "unchanged"; that is true again now.
- The new Explore sits inside .p2 but the shell around it (top bar, footer) uses the old palette; they share the page theme through data-theme, so they now match in both themes, but the two palettes differ a little (Cobalt vs old violet).
Blocked on: n/a

## Founder said
nothing
