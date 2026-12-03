Status: finished

Model and effort I ran as: fable, high

What I did:
- Both v2 kits now have a good-for chip row (`GoodForChips`, `GOOD_FOR`: 8 occasions, one selected look, a small stepper sheet for Groups) and three buzz parts (`BuzzPill`, `BuzzLine`, `BuzzSheet`), drawn with v2 tokens and exported from `v2`.
- Stories (`goodForBuzzStories`, 26 in each kit, same ids), tests (107 new in each kit) and screenshots of both kits in `.shots/pui04/`.
- No app screen uses the parts yet. The old buzz parts in `src/buzz/` are untouched.

Files changed:
- New, phone kit: `packages/ui-native/src/v2/goodFor.tsx`, `buzz.tsx`, `goodForBuzzStories.tsx`; `packages/ui-native/scripts/shots-pui04.mjs`; `packages/ui-native/test/goodFor.test.tsx`, `buzzV2.test.tsx`, `pui04Helpers.ts`, and their two new snapshot files.
- New, web kit: `packages/ui-web/src/v2/goodFor.tsx`, `buzz.tsx`, `goodForBuzzStories.tsx`; `packages/ui-web/scripts/shots-pui04.mjs`; `packages/ui-web/test/goodFor.test.tsx`, `buzzV2.test.tsx`, `pui04Helpers.ts`, and their two new snapshot files.
- New: `.shots/pui04/` (12 pictures, 2 measure files), `.handover/pui04-build.md`.
- Changed (wiring only): see the next line.

Wiring files touched:
- `packages/ui-native/src/v2/index.ts` and `packages/ui-web/src/v2/index.ts`: three export lines for the new parts, added at the end.
- `packages/ui-native/src/v2/base.tsx` and `packages/ui-web/src/v2/base.tsx`: one new icon, `ticket`, as the last entry in `ICONS` (and its import). No component changed.
- `packages/ui-web/src/v2/v2.css`: one new block at the end. Every class in it starts `.gf-` or `.bz-`.

Tests run and result:
- `pnpm install --frozen-lockfile`: FAILS in this container, before and after my change, with `ERR_PNPM_IGNORED_BUILDS` ("Ignored build scripts: esbuild@0.25.12, esbuild@0.27.7, esbuild@0.28.2, sharp@0.34.5 ... Run "pnpm approve-builds""). All 1192 packages are installed. `pnpm install --frozen-lockfile --config.strict-dep-builds=false` passes ("Done in 71ms"). I did not run `pnpm approve-builds`: it would change a file outside my list.
- `pnpm turbo run lint typecheck test --filter=@tonightly/ui-native --filter=@tonightly/ui-web`: FAILS to start in this container ("unable to spawn child process: Exec format error (os error 8)"). Cause: the container's pnpm 12.23.0 start file is a script with no first `#!` line, and turbo cannot start it. The same tasks started as `node_modules/.bin/turbo run lint typecheck test --filter=@tonightly/ui-native --filter=@tonightly/ui-web`: pass. `Tasks:    6 successful, 6 total`.
  - phone kit tests: `Test Files  10 passed (10)`, `Tests  775 passed (775)`
  - web kit tests: `Test Files  9 passed (9)`, `Tests  722 passed (722)`
- `pnpm --filter @tonightly/ui-web build`: pass. "Tokens are up to date. Wrote dist/tokens.css, dist/styles.css and dist/v2.css".
- `pnpm turbo run typecheck --filter=@tonightly/mobile` (started as `node_modules/.bin/turbo ...`, same reason): pass. `Tasks:    5 successful, 5 total`.
- Old buzz tests, phone kit, `pnpm --filter @tonightly/ui-native exec vitest run --config src/buzz/vitest.config.ts`: pass. `Test Files  1 passed (1)`, `Tests  8 passed (8)`.
- Old buzz tests, web kit, `pnpm --filter @tonightly/ui-web exec vitest run --config src/buzz/vitest.config.ts`: pass. `Test Files  1 passed (1)`, `Tests  9 passed (9)`.
- `git diff --stat 761daea1..HEAD -- packages/ui-native/src/buzz packages/ui-web/src/buzz packages/ui-native/gallery packages/ui-web/gallery`: prints nothing. No old buzz file and no gallery file changed.
- Both shot scripts ran with no page error and no network call outside the local server.

Self-check against the brief (the test names are `describe` names; each exists in both kits unless said):
- stories: `stories` in `goodFor.test.tsx` and `buzzV2.test.tsx`. `goodForBuzzStories` has the same 26 ids in the same order in both kits, each renders in light and dark, and the list fits the kit's `Story` type.
- nothing without a label: `nothing without a label`. With no text, an empty pill or a held state, the pill, the line and the sheet draw nothing.
- pri tone, never Jacaranda: `pri tone, never Jacaranda`. The pill is the kit's `primary-soft` fill with `primary-text`; no buzz story draws an accent, error, warning or Jacaranda colour, in either theme.
- spoken: `spoken`. A screen reader hears `text.spoken` for the pill, not the short label.
- line opens: `line opens`. The line is a button named with the spoken text plus "Where this buzz comes from"; a tap calls `onOpen` once.
- sheet: `sheet`. Tested for hot, selling-fast and saved: title, pill, one row per family, sources with their age, footer, Done, and "Get tickets" only with a ticket line and a web link.
- safe links: `safe links`. Only `http` and `https` links are drawn. `javascript:`, `data:`, `tel:` and the rest of the bad list give a credited source with no link. The fetch spy is never called.
- eight occasions: `eight occasions`. Dates, Groups, Kids, After work, Sundowners, Birthdays, Outdoors, On a budget, in that order.
- toggle: `toggle`. A tap adds the occasion, a second tap removes it, and `onChange` gets the full new list.
- one selected look: `one selected look`. Every selected chip is the same: ink fill, light text, a tick.
- groups stepper: `groups stepper`. A tap on Groups opens "How many of you?" and changes nothing until Done. Starts at 4, stops at 2 and 20, the chip then reads "Groups of 6". A tap on a selected Groups chip takes it off.
- tap size: `tap size`. A browser measured, in both kits at 390 wide: chip 44 high (the narrowest is 58.1 wide), the drawn pill inside it 34 high, stepper buttons 44 by 44, buzz line 44 high, "Open source" 90 by 44, "Get tickets" 132 by 44, Done 50 high. On the web the browser was also asked what sits under each chip's top and bottom edge: 0 chips are cut by the scrolling row (4 checked at 390, 19 at 1440). The numbers are in `.shots/pui04/native-measures.json` and `web-measures.json`.
- keyboard (web only): `keyboard` in the web `goodFor.test.tsx`. Tab reaches every chip, Space and Enter toggle, Esc closes the sheet, and focus goes back to the Groups chip.
- contrast: `contrast` in all four test files. Text on its background is 4.5:1 or more in both themes, for unselected and selected chips, the stepper, the pill, the line, the sheet text and the links.
- parity: `parity`. Both kits export the same names, the same prop names and the same story ids.
- Old buzz parts unchanged and passing: the diff under `src/buzz/` is empty, and the old tests pass (8 and 9).
- Kit tokens only: `kit tokens only` in the tests, and this search over the four part files prints nothing:
  `grep -nE "#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|color\.(brand|neutral|status)|--color-" packages/ui-native/src/v2/goodFor.tsx packages/ui-native/src/v2/buzz.tsx packages/ui-web/src/v2/goodFor.tsx packages/ui-web/src/v2/buzz.tsx`
  The same search over `v2.css` gives no line at or after line 402, where the new block starts. Its only hits in the two story files are the dark block behind the on-photo pill (`tokens.color.neutral["grey-800"]` and `var(--color-neutral-grey-800)`), which is a kit token used as a stand-in for a photo.
- Screenshots: `ls .shots/pui04` gives
  `native-buzz-dark.png native-buzz-light.png native-goodfor-dark.png native-goodfor-light.png native-measures.json web-buzz-dark-1440.png web-buzz-dark-390.png web-buzz-light-1440.png web-buzz-light-390.png web-goodfor-dark-1440.png web-goodfor-dark-390.png web-goodfor-light-1440.png web-goodfor-light-390.png web-measures.json`
- Against the prototype, buzz sheet (`design/prototype-v2/shots/buzz-light.png`): the prototype titles the sheet "Why Kanzi Rooftop is buzzing", shows icon rows that end in "Open ›" and a filled "Add to a plan" button. Ours takes its title from the data ("Where this buzz comes from"), groups the sources under each family with an "Open source" link, adds the "Venues cannot pay for this" footer, and ends in a tinted "Done".
- Against the prototype, pill (`explore-up-light.png`): same soft Cobalt pill. The prototype shows a trend-up icon and "150+ mentions"; ours shows a flame, ticket or bookmark icon by buzz kind and the label from the data ("120+ this week").
- Four test commands pass: only the web build passes exactly as written. Install and the two turbo commands do not start as written in this container. Each passes in the form given under "Tests run", which runs the same tasks on the same files.
- Hand-over pushed with `Status: finished`: this file.

Known limits:
- Selected look. KIT.md and the UI plan differ. KIT.md says ink fill, light text and a tick. The UI plan says "Cobalt soft fill, Cobalt text, check icon". I followed KIT.md, as the brief says.
- `pnpm install --frozen-lockfile` and `pnpm turbo ...` do not run as written in this cloud container (see "Tests run"). This is the container's pnpm set-up, not the repo. On the server they should run as written; I could not prove that here.
- On a phone 844 high, the hot and rising buzz sheets are longer than the kit's medium sheet (55% of the screen). The sheet scrolls and "Done" sits below the fold; the close button in the header is always in view. The web 390 pictures show this.
- The on-photo pill uses the kit's glass tag. White text on the glass passes 4.5:1 over dark photos, and falls below it on photo areas lighter than about #C5C5C5. The screen that uses it should keep the pill on the photo's scrim.
- Stepper edge. The brief asks for a control edge of 3:1 on the stepper buttons. KIT.md's stepper has no ring on its buttons, so I tested the glyph against the fill instead (ink when it can be used, muted at a limit).
- Extras beyond the brief's list: a prop `initialSheetOpen` (both kits), so stories and tests can show the stepper sheet open; exported types `GoodForId` and `GoodForOption`.
- The stories file declares its own `Story` type (same shape as the kit's), so the web build does not pull `stories.tsx` into `dist`. A test checks it fits the kit's type.
- I did not rebuild either kit's `gallery/` folder, as the brief says. The new stories are not in the galleries until someone adds them to `stories.tsx`.

What is left or risky:
- Putting the v2 `BuzzPill` into pui03's Explore card is a later step. So are the screens that use the chip row and the buzz sheet.
- Merge: `index.ts`, `base.tsx` (`ICONS`) and `v2.css` each got lines at the end. Other pui parts add at the same place, so expect simple conflicts there: keep both sides.
- Whether the buzz sheet stays in the medium sheet or gets a taller one is a design call for the screen that uses it (see the third limit above).

## Founder said

- 2026-12-03 14:41 UTC, typed in the session (it reads like the kit's own check, not signed): "Kit check: no new commit on your branch for 10 minutes. Push your work and your hand-over now (Status: finished or blocked), then, if your brief has a Next: list, go on with its next item."
  What I changed because of it: I committed and pushed the tests, screenshots and scripts at once (commit 12fa57b), before the last checks, instead of in one commit at the end. My brief has no "Next:" list, so there is no next item.
