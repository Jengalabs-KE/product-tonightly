# Review: pui02 (web shell on the v2 kit: nav), round 2

Reviewed: the fix diff `d214e445..71c5e739` on `oracle/pui02` (part fix1). Reviewer: a fresh session, not the builder, not round 1, not the fixer. Report only; nothing was fixed.

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [low] apps/web/src/consumer/test/nav.test.ts:179 The guard "the shell does not ship the newer kit's icon map" flags only `Icon`, `ICONS`, `*` and `default` imported from `@tonightly/ui-web/v2`. Any other v2 component that draws an icon (for example `TabBar`, `SearchField`, `EmptyState`, `PlaceCard`) pulls in the same 50-icon map, and this test stays green. The test's name promises more than it checks; the real guard is still `weight.spec.ts`. Fix: say in the test that it checks direct icon imports only, or list the v2 value imports a consumer file may use (today only `TABS`) and fail on anything else.
Tests: pass
Verdict: minors only

## Round 1's findings

- **Finding 1 (major, page weight): fixed.**
  - `Nav.tsx` no longer imports from `@tonightly/ui-web/v2`. No consumer source file imports a v2 value except `TABS` in `lib/nav.ts`.
  - The built chunk that holds the shell ("Ask Tilly") is 5.5 KB raw and 2.3 KB gzip, back to the size round 1 gave for main's shell (about 2 KB). No chunk in `.next/static/chunks` holds `p2-icon`, `hands-clapping` or `HandsClapping`. `TABS` alone did not drag in the v2 icon map.
  - Weight, same method as round 1 and `weight.spec.ts`: production build, `next start` on port 5180, no API, Chromium, a new context with the cache off per page, CDP `encodedDataLength` (gzip, as sent), scripts only.

    | Page | Before fix1 (d214e445's `Nav.tsx` and `nav.ts`) | After fix1 (71c5e739) | Budget |
    | --- | --- | --- | --- |
    | `/` | 277.0 KB | 257.2 KB | 270 KB |
    | `/explore` | 273.6 KB | 253.8 KB | 270 KB |
    | `/events` | 270.7 KB | 250.9 KB | 270 KB |
    | `/ask?q=rooftop%20for%206` | 276.8 KB | 257.0 KB | 270 KB |
    | `/privacy` | 270.7 KB | 250.9 KB | 270 KB |

  - My numbers match the fixer's to the tenth of a KB, and my "before" reads about 10 KB lower than round 1's table for the same code, as the fixer said. So the scale differs between round 1's run and ours; the difference is the same either way. Each page lost 19.8 KB (round 1 put the cost at 21 KB). On round 1's scale the fixed pages are about 261 to 267 KB, which is main's own weight within about 1 KB and under 270 KB. I did not rebuild main's shell on my scale.
  - The test that guards it fails without the fix: with d214e445's `Nav.tsx` put back, 3 of the 6 new cases in `nav.test.ts` fail ("has no consumer file that imports Icon...", "draws the nav with the kit the shell already loads", "fills the Ask Tilly icon always..."). See finding 1 above for what that guard does not catch.
- **Finding 2 (minor, "/" in a field inside a web component): fixed.**
  - `isTillyShortcut` tests `event.composedPath?.()[0] ?? event.target`. The optional call keeps `this`, so it works on a real `KeyboardEvent`.
  - With d214e445's `tillyShortcut.ts` put back, 4 of the 6 new cases in `tilly-shortcut.test.ts` fail. So the test fails without the fix.
  - In Chromium on the built app, "/" pressed in an input inside an open shadow root typed "/" and fired no `plansy:tilly-open` event.

## Did the fix break anything (checked on the built app in Chromium, scratch scripts, not repo tests)

- Icons, phone width 390, on `/`, `/explore`, `/plans`, `/me`: the same five icons (house, compass, users-three, user-circle; sparkle in the top bar), each 26x26 inside a 64x44 link, wrapped in the old kit's `span.tn-icon` with `aria-hidden="true"`. The current tab's icon draws a different (filled) path from the same icon when not current, for all four tabs (compass checked on full markup, since its fill and outline paths start alike).
- Ask Tilly at 1440: sparkle 18x18, filled, colour `rgb(200, 36, 95)` (the accent text colour), link 109x46, as round 1 measured. `.c-ask-tilly svg` still matches the svg inside the new wrapper.
- Labels and links: Today `/` (current on `/`), Explore `/explore`, Plans `/plans`, Ask Tilly `/ask`. Unchanged.
- Focus by keyboard: Today, Explore, Plans and Ask Tilly each show a solid outline. Nav CSS was not touched by the fix.
- "/" key: one press on the page fired one event and the address did not change. "a/b" typed in the top ask field stayed "a/b" with no event. A textarea, a select, a `contenteditable` element and a `role="textbox"` element: no event. A button: one event.
- Listener removal: `bindTillyShortcut` is unchanged; the unbind tests still pass.
- The old kit's `Icon`: the only change is `House` in the import and `house: House` in `PHOSPHOR`. Nothing else in the repo iterates `ICON_NAMES` or `PHOSPHOR` but the kit's own index, `nav.ts` and `nav.test.ts`. The ui-web snapshot, a11y and behaviour tests pass and no snapshot changed.
- Earlier tests: no case was removed and no expectation changed in either test file. The test helper now fakes `composedPath` to return `[target]` when a test gives a target. That keeps the earlier "typing in a field" cases through `bindTillyShortcut` testing the same thing as before the fix (before, the code read `target`; now it reads `composedPath()[0]`, which is the same element). With no target given, Node's own `composedPath()` returns the dispatcher, which is also what `target` was. Not loosened.
- `navIcon()` throws at module load for a tab icon the old kit lacks. `Nav.tsx` is in the layout of prerendered pages, so `next build` would fail, as would `nav.test.ts`. Fine.
- `weight.spec.ts` is unchanged.

## Tests I ran

All in this cloud container, about six minutes of run time in all.

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass.
- `node_modules/.bin/turbo run typecheck --filter=@tonightly/web`: pass (5 tasks: four builds, the kit among them, then web typecheck).
- `pnpm --filter @tonightly/web exec vitest run src/consumer/test/nav.test.ts src/consumer/test/tilly-shortcut.test.ts`: pass (2 files, 80 tests).
- `pnpm --filter @tonightly/ui-web exec vitest run test/snapshots.test.tsx test/a11y.test.tsx test/behaviour.test.tsx` (the ui-web files that render the old `Icon`): pass (3 files, 120 tests).
- Mutation checks: the two new test groups each fail with the pre-fix file put back (above). Files restored after; the tree is clean.
- `pnpm --filter @tonightly/web run build` (`next build`): pass, on the fixed code and on the pre-fix code used for the "before" column.
- Not run: the full repo suite, lint, the e2e suite and `weight.spec.ts` itself (they need the fixtures database), any CI.

## Rules

- Only the seven files the fix hand-over lists changed. No workflow file, no `package.json`, no secrets, no personal data, no hard-coded machine path.
- No AI vendor named in code, comments or screens. The fixer's commit messages name none. The merge commit's subject carries the assigned branch name, which the brief says is not a finding.
- `main` is untouched.
- The servers I started on port 5180 were stopped through their own task ids.

## Notes that are not findings

- Main's shell itself sits close to the budget: on round 1's scale `/` and `/ask` were at about 267 KB, 3 KB under 270 KB. The next row that adds client code to every page will meet the budget. That was true before pui02.
- The old web kit now has "house" and `packages/ui-native`'s `Icon` does not. No test asks the two lists to match, and native does not draw this shell.
