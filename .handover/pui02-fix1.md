Status: finished
Model and effort I ran as: fable, medium
What I did: The shell now draws its five nav icons with the old kit's `Icon`, which every page already loads, and "house" was added to that kit. The "/" key now reads the first element of the composed path, so it does nothing in a field inside a web component. Each consumer page sends about 20 KB less JavaScript and is back under the 270 KB budget.

Files changed:
- apps/web/src/consumer/components/Nav.tsx
- apps/web/src/consumer/lib/nav.ts
- apps/web/src/consumer/lib/tillyShortcut.ts
- apps/web/src/consumer/test/nav.test.ts
- apps/web/src/consumer/test/tilly-shortcut.test.ts
- packages/ui-web/src/components/Icon.tsx
- .handover/pui02-fix1.md (new)

Wiring files touched: packages/ui-web/src/components/Icon.tsx (two words: `House` in the import, `house: House` in the `PHOSPHOR` map).

Tests run and result:
- `node_modules/.bin/turbo run lint typecheck test --filter=@tonightly/web --filter=@tonightly/ui-web`: pass.
  - `@tonightly/ui-web:test: Test Files 7 passed (7)`, `Tests 615 passed (615)`
  - `@tonightly/web:test: Test Files 22 passed (22)`, `Tests 285 passed (285)` (273 before; nav.test.ts 51 tests, tilly-shortcut.test.ts 29 tests)
  - `Tasks: 10 successful, 10 total`
- `pnpm --filter @tonightly/web run build` (`next build`): pass.
- No snapshot changed. Adding "house" did not touch the old kit's snapshot files.
- Not run: CI, any e2e script, `weight.spec.ts` itself (it needs the fixtures database).

Page weight (Step 5). Production build, `next start` on port 5180, no API, Chromium, a new browser context with the cache off for each page, bytes as sent (gzip), scripts only. Budget 270 KB.

| Page | Before this part (oracle/pui02) | After | Budget |
| --- | --- | --- | --- |
| `/` | 277.0 KB | 257.2 KB | 270 KB |
| `/explore` | 273.6 KB | 253.8 KB | 270 KB |
| `/events` | 270.7 KB | 250.9 KB | 270 KB |
| `/ask?q=rooftop%20for%206` | 276.8 KB | 257.0 KB | 270 KB |
| `/privacy` | 270.7 KB | 250.9 KB | 270 KB |

- All five are under 270 KB. Each page lost 19.8 KB.
- "Before" is my own run of the same script with the base's `Nav.tsx` and `nav.ts` put back in the working tree (not committed), then rebuilt. The fixed files were restored after; the tree is clean.
- My script reads about 10 KB lower than the review's table for the same code (the review had 281 to 288 KB for the base, I get 271 to 277 KB). I do not know why; a different Chromium build or how response headers are counted are the likely causes. If the review's scale is the right one, the pages after the fix are about 261 to 267 KB, which is main's own weight and still under the budget.
- The server was stopped through the two background tasks I started. Nothing is left on port 5180.

Findings:
- 1 (major): fixed, option (b). `Nav.tsx` no longer imports from `@tonightly/ui-web/v2`. It draws with the old kit's `Icon`: `weight="fill"` for Ask Tilly, `weight={on ? "fill" : "regular"}` for the tabs. "house" is in the old kit's `PHOSPHOR` map. `lib/nav.ts` still takes labels and icon names from the v2 `TABS`; its icon type is now `NavIconName = Extract<v2 IconName, old kit IconName>`. `TABS` is typed with the wide v2 icon name, so each tab icon goes through `navIcon()`, which checks the name against the old kit's `ICON_NAMES` and throws with a clear message if it is missing. There is no `as` cast. `weight.spec.ts` is untouched.
- 2 (minor): fixed. `isTillyShortcut` tests `event.composedPath?.()[0] ?? event.target`.
- 3 to 6: not touched, as the brief says.

Self-check against the brief:
- No non-test consumer file imports `Icon` from `@tonightly/ui-web/v2`: the new case "has no consumer file that imports Icon, the icon map or the whole kit from the newer kit" in `nav.test.ts` walks every `.ts` and `.tsx` under `apps/web/src/consumer` except `test/` and `e2e/`. It also fails on `ICONS`, a namespace import, a dynamic import and a re-export. A case beside it proves the import reader on eight sample lines. Type-only imports are allowed, since they add no bytes.
- Same five icons, filled where they were filled: the case "has every nav and Ask Tilly icon in that kit" pins house, compass, users-three, user-circle, sparkle and checks each is in `ICON_NAMES` and `PHOSPHOR`. Fill props, checked three ways: (1) the case "fills the Ask Tilly icon always, and a tab's icon only when it is the current tab" reads the two `<Icon>` lines in `Nav.tsx` and fails if a bare `fill` prop is left on an `Icon` (the old kit has no such prop, so it would draw an outline in silence); (2) typecheck passes, and the old `Icon` has no `fill` prop, so a leftover would not compile; (3) on the built app in Chromium at 390 wide, the current tab's icon had a different (filled) path than the same icon when not current, on `/` and on `/explore`, and screenshots showed Today filled and the other three outlined; at 1440 the Ask Tilly sparkle is filled and in the accent colour. Sizes are as before: tab icons 26 by 26, sparkle 18 by 18, the Ask Tilly link 109 by 46 (the review measured 109 by 46).
- Five pages under 270 KB: the table above.
- "/" does nothing when the composed path starts at an input inside a web component: the new group "/ in a field inside a web component" in `tilly-shortcut.test.ts` (six cases; one goes through `bindTillyShortcut` and checks nothing opens and the key's default is kept).
- Earlier nav and shortcut tests still pass; labels and links unchanged: the turbo command. No earlier test case was removed or loosened.
- `weight.spec.ts` unchanged: `git diff --stat d214e44..HEAD` lists the seven files above and not that file.
- Hand-over says `Status: finished` and is pushed: this file.

Known limits:
- The icons are now inside the old kit's `<span class="tn-icon">` wrapper, where before the `<svg>` sat in the link itself. Sizes, colours and positions measured the same. I did not compare pixel by pixel against the old build.
- `lib/nav.ts` now imports `ICON_NAMES` from the old kit at run time. Only `Nav.tsx` (a client file that already loads that kit) and tests import `lib/nav.ts`, so no page gains weight; the numbers above include it.
- If a later row gives a tab an icon the old kit lacks, `navIcon()` throws when the module loads. `nav.test.ts` and `next build` both fail first, so it cannot reach users quietly. The fix then is one line in the old kit's `Icon.tsx`.
- The test helper `keydown()` in `tilly-shortcut.test.ts` now also fakes `composedPath` to start at the faked target. Node's own composed path holds only the object that dispatched the event, so without this the earlier "typing in a field" cases through `bindTillyShortcut` would have tested nothing real. No expectation in those cases changed.
- The shadow DOM fix was tested with fake events, not in a browser, because no consumer page has a field inside a web component today. A closed shadow root hides its inside from `composedPath()`, so a field in a closed root is still seen as its host. The review asked only for the open case.
- Weight was measured with no API, as the review did. With real data pages may load more code, on main and here alike.

What is left or risky: nothing in this part. Review findings 3 to 6 are still open for their own rows.

## Founder said
nothing
