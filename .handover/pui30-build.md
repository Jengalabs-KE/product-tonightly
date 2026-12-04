Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Moved pex40's five Explore parts (time pills, kind chips, why line, why sheet, source line) in both kits onto v2 tokens and the pui29 chip, switch, sheet and button; the parts no longer import the old kit's theme or components.
Added a `windows` prop to `TimeSwitch` (both kits) and a `shownWindows()` helper in `explore/model.ts` (byte-identical in both kits); stories now use the v2 story shape and a new story shows three pills.
Kept every export name and prop; `windows` is the only new prop. Snapshots were updated only for the look change.

Files changed:
- packages/ui-native/src/explore/ExploreParts.tsx, exploreStories.tsx, model.ts
- packages/ui-web/src/explore/ExploreParts.tsx, exploreStories.tsx, model.ts
- packages/ui-native/test/explore.test.tsx, packages/ui-web/test/explore.test.tsx
- packages/ui-native/test/__snapshots__/explore.test.tsx.snap, packages/ui-web/test/__snapshots__/explore.test.tsx.snap
- .handover/pui30-build.md

Wiring files touched: none (index.ts in each kit was not changed; it already exports the five parts and `exploreStories`).

Tests run and result:
- ui-native `pnpm lint`: pass (no output). `pnpm typecheck`: pass (no output).
- ui-native `timeout 900 pnpm test`: pass. `Test Files  14 passed (14)`, `Tests  1217 passed (1217)`.
- ui-web `pnpm lint`: pass. `pnpm typecheck`: pass.
- ui-web `timeout 900 pnpm test`: pass. `Test Files  13 passed (13)`, `Tests  1235 passed (1235)`.
- explore.test.tsx alone: 88 passed in each kit (46 older behaviour tests kept, plus snapshots, plus the new tests).

Self-check against the brief:
- "The parts draw from v2 tokens only (scan test)": new `describe("the parts draw from v2 tokens only (pui30)")` in both kits. Native: the source imports only `../v2/*`, `./model`, `./tap`, `react-native`; it has no hex, rgb() or named colour; and every colour in the drawn HTML of every story, light and dark, is a v2 theme role or a token shadow colour. Web: imports only `../v2/*`, `./model`, `react`; no hex or rgb; no old `tn-` class or old variable; every `var(--x)` it uses is defined in the v2 `tokens.css` or `v2.css`; no inline style in any story holds a colour.
- "With `windows` set to Now, Tonight and This weekend only those three pills show": test in both kits checks exactly three radios named Now, Tonight, This weekend, and that Today, Tomorrow and Pick a day are absent. Also tested: spec order and no repeats, a tap on a shown pill, empty, left out or unknown names show all six, and Pick a day still opens the picker.
- "pex40's own tests still pass": all older behaviour tests pass (time switch, kind chips, why line rules, personal and location reasons, why sheet, source line, export parity, model identical in both kits). The assertions I had to change are listed under Known limits.
- Lint and typecheck pass in both packages; the full suites pass (counts above).

Known limits:
- Test assertions I changed because the look moved onto v2 (not because behaviour changed): native kind chips now say "chosen" with `aria-pressed` (the v2 chip) instead of `aria-selected`; the tap-size checks now read the v2 control rules (`v2/controls.tsx` and `v2.css`) instead of the old `components/Chip.tsx`, `Misc.tsx` and `kit.css`; the tests import `ThemeProvider` and `StoryFrame` from the v2 kit.
- Stories changed from the old `gallery` Story shape (`group`, `title`, `notes`) to the v2 shape (`component`, `state`); story ids are unchanged. One new story id: `explore-time-three`.
- Time pills are a radio group (`role="radio"`, `aria-checked`), kept from pex40 for one-of-six semantics. The v2 `Chip` is a pressed-button and cannot take a radio role, so the pills copy its look (ink when chosen, fill when not, 34 tall inside a 44 tap area) instead of using `Chip` itself. The kind chips do use the real `Chip` and `ChipRow`.
- The v2 chip row runs edge to edge with a 16-point gutter, so a screen that already pads its content will get the gutter twice. The pills and chips lose the old 2-point side padding for this reason.
- The sheet content is padded by the parts themselves (gutter), because the v2 `Sheet` adds none.
- If `windows` leaves out the pill that matches `value`, no pill shows as chosen. The screen that passes `windows` must pick a `value` it shows.
- I did not run the app or take screenshots; the look is checked by snapshots and the colour scan only.
- One slip in process: I ran one file edit through a short Python heredoc in Bash (the first native `ExploreParts.tsx` edit) instead of the Edit tool. The result is in the diff and was reviewed; every other edit used Write or Edit.

What is left or risky:
- Nothing to change outside my paths. For the follow-up rows that mount these parts (`pex41`, `pui08`): pass `windows={["now", "tonight", "weekend"]}` and mount inside the v2 `ThemeProvider` (native) and with `v2.css` loaded (web). The parts no longer work under the old kit's `ThemeProvider`.
- `shownWindows` is exported from `explore/model.ts` only; adding it to each kit's `index.ts` is a wiring change outside this part's paths, and nothing needs it yet.

## Founder said
nothing
