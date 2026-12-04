Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Built the day picker sheet (`DayPickerSheet`, behind "Pick a day") and the area picker sheet (`AreaPickerSheet`, behind "Westlands · change") as kit parts in both kits. They fetch nothing: the screen passes in the days, the areas and the location state.
A past day stays in the list with "Already passed" and a tap on it is refused with a reason. "All of the city" is always offered. With location off, "Near me" says "Location is off" and a note says why and how to turn it on, with a "Turn on" button.
Added 11 stories (`pickerStories`), 60 native tests and 66 web tests (incl. keyboard), and 44 shots (390 wide, light and dark, both kits).

Files changed:
- packages/ui-native/src/v2/pickers.tsx (new)
- packages/ui-web/src/v2/pickers.tsx (new)
- packages/ui-native/src/v2/index.ts
- packages/ui-web/src/v2/index.ts
- packages/ui-native/src/v2/stories.tsx
- packages/ui-web/src/v2/stories.tsx
- packages/ui-native/test/pickers.test.tsx (new)
- packages/ui-web/test/pickers.test.tsx (new)
- .shots/pui36/** (44 pngs and `shots-pui36.mjs`, the script that makes them)
- .handover/pui36-build.md

Wiring files touched: packages/ui-native/src/v2/index.ts, packages/ui-web/src/v2/index.ts (one export block each, `// the day picker and the area picker`).

Tests run and result:
- packages/ui-native `pnpm lint`: pass (no output).
- packages/ui-native `pnpm typecheck`: pass (no output).
- packages/ui-native `timeout 900 pnpm test`: pass. `Test Files  15 passed (15)` / `Tests  1267 passed (1267)`.
- packages/ui-web `pnpm lint`: pass (no output).
- packages/ui-web `pnpm typecheck`: pass (no output).
- packages/ui-web `timeout 900 pnpm test`: pass. `Test Files  14 passed (14)` / `Tests  1291 passed (1291)`.
- Turbo does not start here ("Exec format error"), so I ran each package's own scripts, as the brief allows. No CI, no `gh workflow`.
- Shots: `node .shots/pui36/shots-pui36.mjs native` and `... web`: 22 shots each, no page errors, no network call.

Self-check against the brief:
- "0.4" (the plan row's Done-when number; the row's own test line is: stories for day picker (today, a picked day, a past day refused) and area picker (near me, an area, all of the city, location off); keyboard test on the web; shots of each). Each is true:
  - Stories: `DayPicker-today`, `-picked`, `-past-refused`, `-empty`; `AreaPicker-near-me`, `-area`, `-all-of-the-city`, `-location-off`, `-location-ask`, `-search`, `-few-areas`. A test per kit checks the id list, that each draws in light and dark with the right row count, and that each shows what its name says.
  - No data fetching: the sheets take `days`, `areas`, `location` as props and call `onPick` once; tests drive them with hosts that hold the choice, as a screen would.
  - Past day refused with a reason, not hidden: tests check all 12 days are listed, the past rows read "Already passed", a tap gives no `onPick` call, no tick, and a warning notice "Thu 3 Dec is over / That day has passed. Pick today or a later day." (the reason text can be set by the screen). A later good tap clears the notice. A past day given as `value` is not shown as chosen.
  - "All of the city" always offered: tests with no areas, with location off, with a search that finds nothing, and with no city name ("All of the city" instead of "All of Nairobi").
  - Location off: "Near me" reads "Location is off", is refused (no `onPick`), is never shown as chosen, and a note says why ("Location is off, so Near me has nothing to go on") and how (the `howToTurnOn` words, default "Turn it on in your phone's Settings, under Plansy, then Location. Or pick an area."), with a "Turn on" button that calls `onTurnOn` (no button if the screen passes none). A third state, `ask` (not asked yet), lets the tap through so the screen can show its consent card (Kenya Data Protection Act: contacts and location need explicit consent). The kit never asks for location itself.
  - Web keyboard test: one tab stop per list (on the chosen row, else the first choosable one), arrow keys / Home / End move focus and wrap and stay inside their own list, past days are reachable so the reason can be heard, rows are real buttons so Enter and Space choose, Esc closes, focus goes into the sheet and back to the opener, typing in the search box does not choose anything.
  - Shots: 22 per kit in `.shots/pui36/` (`native-<Component>-<state>-<light|dark>.png`, `web-...`), 390 wide, 2x. I looked at two of them (native location-off light, web past-refused dark).
- Kit look and rules: tests check the part files hold no hex colour, raw palette token, px font size or numeric radius; rows are at least 44 high; text, hints and the tick pass the contrast rules in both themes (4.5:1); both kits export the same names, props, words, fixtures and story ids (a parity test reads both); the phone part uses no web-only prop; the fixtures hold no person, phone number or contact (only made-up days and Nairobi area names).
- Every older test in the packages still passes (1267 and 1291 above, including the new ones). Lint and typecheck pass.
- The hand-over says `Status: finished` and is pushed.

Known limits:
- Web styling is inline, using the kit's CSS variables and the existing `.callout` class. `v2.css` is not in my file list, so I added no rules to it. A test checks every variable the part names is defined. Because of that the focus ring on a row is the kit's global `:focus-visible` outline; it is not clipped because the card does not hide overflow.
- On the phone kit, `aria-disabled` on a refused row is set in the code (a test checks the source), but react-native-web overwrites it with `disabled` and so does not print it in the preview/tests. I did not use `disabled` because that would block the tap that explains why. The label still says the reason ("Thu 3 Dec, Already passed", "Near me, Location is off"). On a real phone React Native honours `aria-disabled`. Untested on a device (no simulator here).
- The refusal notice is a warning notice (role alert); on iOS it is not also spoken with `announceForAccessibility` (that helper is private to `controls.tsx`, which is off limits).
- In the web shot of the day picker the last day is cut off at the sheet's 94% height. That is the kit Sheet's own scroll, not a fault of the part. The blue ring at the top of the web shots is the kit Sheet's own focus ring on open.
- Shots are from the web previews (react-native-web for the phone kit), not from a phone or simulator.
- "Pick a day opens on tomorrow" after 17:00 (spec 20) is not built in the kit: the screen can pass `value` or leave it empty; on the web, the tab stop starts on the first day that can be chosen.

What is left or risky:
- `pickerStories` is exported from `stories.tsx` but is NOT added to the `stories` array on purpose: every story in that array is snapshotted in `packages/*/test/__snapshots__/v2.test.tsx.snap`, which is not on my file list. To show them in the gallery, spread `...pickerStories` into `stories` and run `pnpm test:update` in both packages so the snapshot files take the 22 new entries.
- `pex41` and `pex42` mount the sheets: `<DayPickerSheet open onClose days value onPick />` and `<AreaPickerSheet open onClose areas value onPick location onTurnOn city="Nairobi" />`. They work the days out in city time, keep the choice, and map `{kind:"near"|"area"|"city"}` to the Explore request. `LargeTitleHeader`'s `onSubtitlePress` / `onSubtitleClick` opens the area sheet; the Explore time switch's "Pick a day" opens the day sheet.
- The words (`PICKER_COPY`) are mine where the plan gives none ("Pick an area", "Already passed", "Closest to where you are", "Plansy asks you first", "Everything, wherever it is"). The plan's own words are used where it gives them ("Pick a day", "All of Nairobi", "Location is off ... Turn on"). Nilay may want to change them.
- `packages/ui-native/src/v2/pickers.tsx` and the web file use "set state while drawing" (`if (!open && refused !== null) setRefused(null)`) to forget a refusal or a search when the sheet closes, because the repo's lint forbids setState in an effect.

Blocked on (only if blocked): n/a

## Founder said
nothing
