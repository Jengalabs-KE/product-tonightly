Status: finished
Model and effort I ran as: fable, high

What I did: The web's top bar and phone tab bar now read one list made from the v2 kit's tab set: Today, Explore,
Plans, Me, in the phone's order. The top bar has an "Ask Tilly" link to `/ask` with a "/" key cap, and "/" on any
consumer page fires one event (`plansy:tilly-open`) that opens nothing yet. Nav links, tabs and Ask Tilly show a focus ring.

Files changed:
- `apps/web/src/consumer/lib/nav.ts` (new): the nav list, `section(path)`, `topBarCurrent(path)`, the Ask Tilly item.
- `apps/web/src/consumer/lib/tillyShortcut.ts` (new): `isTillyShortcut`, `bindTillyShortcut`, `TILLY_OPEN_EVENT`.
- `apps/web/src/consumer/components/TillyShortcut.tsx` (new): binds the key on `window`, fires the event, draws nothing.
- `apps/web/src/consumer/components/Nav.tsx`: `TopBar` and `BottomTabs` read `lib/nav.ts`; tab icons are the v2 kit's.
- `apps/web/app/(consumer)/layout.tsx`: mounts `TillyShortcut` once.
- `apps/web/src/consumer/consumer.css`: Ask Tilly item, key cap, focus ring.
- `apps/web/src/consumer/test/nav.test.ts` (new, 45 tests), `apps/web/src/consumer/test/tilly-shortcut.test.ts` (new, 23 tests).
- `.shots/pui02/` (new): 18 shots and `shoot.mjs`, the script that took them.
- `.handover/pui02-shell.md`.

Wiring files touched:
- `apps/web/app/(consumer)/layout.tsx`: one import and one `<TillyShortcut />` line. The skip link and page order are unchanged.
- `apps/web/src/consumer/consumer.css`: the `.c-top-links` rules, plus new `.c-ask-tilly`, `.c-kbd` and one `:focus-visible` rule. Nothing else in the file changed.

Tests run and result:
- `pnpm install --frozen-lockfile`: installed all 1192 packages, then exit 1 with `ERR_PNPM_IGNORED_BUILDS` ("Ignored build
  scripts: esbuild@0.25.12, esbuild@0.27.7, esbuild@0.28.2, sharp@0.34.5"). pnpm 12 refuses to skip build scripts quietly and the
  repo lists no approved builds. This is the base, not this part; the fix is in `pnpm-workspace.yaml`, which is not my file.
  `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass ("Done in 185ms using pnpm v12.23.0").
- `pnpm turbo run lint typecheck test --filter=@tonightly/web`: cannot start in this cloud container, before and after my
  change: "unable to spawn child process: Exec format error (os error 8)". Cause: the downloaded pnpm 12 launcher is a
  script with no first line, which turbo cannot start, and its own build script (which swaps in the real binary) was skipped.
  Same turbo, same tasks, called directly: `node_modules/.bin/turbo run lint typecheck test --filter=@tonightly/web --force`: pass.
  ```
  @tonightly/web:test:  ✓ src/consumer/test/nav.test.ts (45 tests)
  @tonightly/web:test:  ✓ src/consumer/test/tilly-shortcut.test.ts (23 tests)
  @tonightly/web:test:  Test Files  22 passed (22)
  @tonightly/web:test:       Tests  273 passed (273)
   Tasks:    7 successful, 7 total
  Cached:    0 cached, 7 total
  ```
  The 7 tasks are the four dependency builds (the kit's `dist` among them), then web lint, typecheck and test. On the
  untouched base the same command gave 20 files, 205 tests, all passed. No base failure.
- No CI, no `gh workflow`, no `e2e` script was run.

Self-check against the brief:
- Labels are the phone's (Today, Explore, Plans, Me, in order, equal to the kit's; no "Tonight"): `nav.test.ts`, "the web
  nav's labels are the phone's" (4 tests). `lib/nav.ts` imports `TABS` from `@tonightly/ui-web/v2` and types no tab label.
  The test also reads `packages/ui-web/src/v2/structure.tsx` as text and checks it equals the imported `TABS`.
- Top bar and bottom tabs read one list: `nav.test.ts`, "one list feeds the top bar and the phone tabs" (4 tests): both
  exports hold the very same objects as `NAV_ITEMS`; `Nav.tsx` holds no tab label. Grep, no output:
  `grep -nE '"(Today|Tonight|Explore|Plans|Activity|Me|Events)"|>(Today|Tonight|Explore|Plans|Activity|Me)<' apps/web/src/consumer/components/Nav.tsx`
- Every item points at a real page; Activity is left out: `nav.test.ts`, "every nav item points at a page that exists"
  (2 tests) checks each path, and `/ask`, for a `page.tsx` under `apps/web/app/(consumer)/`, and that `/activity` has none.
  Why it is out: the web has no Activity page, and a link to a missing page is worse than no link.
- `section(path)`: `nav.test.ts`, "section(path) marks the right tab" (28 tests): `/` Today; `/explore`, `/places/x`,
  `/events`, `/ask` Explore; `/plans/x` Plans; `/me`, `/sign-in` Me; 11 unknown paths mark none.
- "Ask Tilly" in the top bar, linking to `/ask`: `nav.test.ts`, "the Ask Tilly item" (3 tests); `home-1440-light.png` shows it.
- "/" fires the hook once and stops the default: `tilly-shortcut.test.ts`, "calls onOpen once for a plain / and stops the
  key's default" (Node's `EventTarget`, a fake key event).
- "/" does nothing while typing, with Ctrl, Meta or Alt, or on a repeat: `tilly-shortcut.test.ts`, one test each (input,
  textarea, select, editable element, Ctrl, Meta, Alt, repeat), in `isTillyShortcut` and again through `bindTillyShortcut`.
- The returned function removes the listener: `tilly-shortcut.test.ts`, "stops listening when the returned function runs".
- The hook opens nothing: the only uses of the event in `apps/web` and `packages` are the constant, the dispatch and the test.
  ```
  $ grep -rnE "tilly-open|TILLY_OPEN_EVENT|addEventListener\(\"plansy" apps/web packages --include=*.ts --include=*.tsx --include=*.mjs --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=dist
  apps/web/src/consumer/components/TillyShortcut.tsx:2:// Mounted once in the consumer layout: the "/" key on any consumer page fires TILLY_OPEN_EVENT on window.
  apps/web/src/consumer/components/TillyShortcut.tsx:5:import { bindTillyShortcut, TILLY_OPEN_EVENT } from "../lib/tillyShortcut";
  apps/web/src/consumer/components/TillyShortcut.tsx:8:  useEffect(() => bindTillyShortcut(window, () => window.dispatchEvent(new CustomEvent(TILLY_OPEN_EVENT))), []);
  apps/web/src/consumer/test/tilly-shortcut.test.ts:2:import { bindTillyShortcut, isTillyShortcut, TILLY_OPEN_EVENT, type ShortcutKeyEvent } from "../lib/tillyShortcut";
  apps/web/src/consumer/test/tilly-shortcut.test.ts:114:  it("has the name later rows listen for", () => expect(TILLY_OPEN_EVENT).toBe("plansy:tilly-open"));
  apps/web/src/consumer/test/tilly-shortcut.test.ts:119:    expect(src).toContain("window.dispatchEvent(new CustomEvent(TILLY_OPEN_EVENT))");
  apps/web/src/consumer/lib/tillyShortcut.ts:2:// tells the caller; what opens is up to whoever listens for TILLY_OPEN_EVENT.
  apps/web/src/consumer/lib/tillyShortcut.ts:5:export const TILLY_OPEN_EVENT = "plansy:tilly-open";
  ```
  Also checked in a real browser on the running app (`/`, `/explore`, `/plans`, `/ask`, `/me`): one "/" press gave one
  event, Ctrl+"/" gave none, "/" typed in the top ask field typed "/" and gave none, the address did not change and no
  dialog opened. That check was a scratch script, not a repo test.
- Focus ring on nav links, tabs and Ask Tilly: `nav.test.ts`, "keyboard focus shows on the nav" (4 tests) finds a
  `:focus-visible` rule for `.c-top-links a`, `.c-ask-tilly` and `.c-tabs .tn-tab` that draws with `var(--primary)`.
  Shots: `focus-link-1440-*.png`, `focus-ask-tilly-1440-*.png`, `focus-tab-390-*.png`, each reached with the Tab key.
- Kit tokens only: no hex colour, raw palette token, px font size or px radius on any line I added outside tests. No output:
  `git diff -U0 2de7710..HEAD -- <the six files outside tests> | grep -E '^\+' | grep -nE '#[0-9a-fA-F]{3,8}\b|font(-size)?:[^;]*[0-9]px|radius:[^;]*[0-9]px|--color-(neutral|status|brand)-'`
  The grep is over added lines because `consumer.css` already held hex colours on lines this part did not touch.
- Shots at 1440 and 390, light and dark:
  ```
  $ ls .shots/pui02
  explore-1440-dark.png   explore-1440-light.png   explore-390-dark.png   explore-390-light.png
  focus-ask-tilly-1440-dark.png   focus-ask-tilly-1440-light.png
  focus-link-1440-dark.png   focus-link-1440-light.png
  focus-tab-390-dark.png   focus-tab-390-light.png
  home-1440-dark.png   home-1440-light.png   home-390-dark.png   home-390-light.png
  plans-1440-dark.png   plans-1440-light.png   plans-390-dark.png   plans-390-light.png
  shoot.mjs
  ```
- Lint, typecheck and tests pass: the count lines above.
- Hand-over says finished and is pushed: this file.
- Contrast (computed from the kit's token values): focus ring 6.87:1 light and 6.56:1 dark on the page, 7.35:1 and 5.88:1 on
  the tab bar; link text 8.75:1 and 11.28:1; current item 6.87:1 and 6.56:1; tab labels 5.42:1 and 6.3:1; Tilly's mark
  5.07:1 and 7.06:1; key cap 8.09:1 and 8.77:1. All text at least 4.5:1, the ring at least 3:1.
- Touch: top bar links are at least 44 by 44 (`min-width` and `min-height` 2.75rem); the tabs already were. No icon-only button was added.
- Old pages unchanged: full-page shots before and after, compared pixel by pixel. At 1440 only the top bar's nav strip
  differs. At 390 only the first tab differs (Tonight became Today, with the kit's house icon).

Compared with `design/prototype-v2/shots/web-home-*.png`: the labels and order now match (Today, Explore, Plans). What
differs: the prototype also shows Activity, shows one "Ask Plansy" search pill where the web has the "Ask Tilly" item
beside the old ask field, and is drawn in the v2 look (Cobalt, Plansy wordmark) while these pages keep the old look.

Known limits:
- Activity is not in the web nav, because `apps/web/app/(consumer)/` has no `activity` route. When the page lands, add
  one line to `TAB_PATHS` in `lib/nav.ts` and both bars pick it up.
- "Events" left the top bar. The phone has no word for it as a tab, so it could not pass the label rule. `/events` is
  still reached from the footer, the home page's "See all events", and marks Explore as its tab.
- On `/ask` the top bar marks "Ask Tilly" as the current page, not Explore, so only one item is marked. The phone tab
  bar, which has no Tilly item, marks Explore, as the brief says. `section("/ask")` is Explore.
- The "/" key cap shows from 1100 wide. Pressing "/" does nothing a user can see yet; that is the brief. I left
  `aria-keyshortcuts` off the link until the key really opens Tilly, so screen readers are not told of a key that does nothing.
- Shots were taken on `next dev` with no API (the cloud has no database), so pages show "We can't reach our listings
  right now". The shell is what the shots are for. The script hides Next's own dev badge, which sat on the first phone tab.
- `apps/web/src/consumer/e2e/shots.mjs` could not be used: `node src/consumer/e2e/shots.mjs <dir> / /explore /plans` fails
  with "browserType.launch: Executable doesn't exist at /opt/pw-browsers/chromium_headless_shell-1255/..." (the repo pins a
  Playwright whose browser is not in this container), and it draws the phone at 393, not 390. `.shots/pui02/shoot.mjs`
  uses the same settings at 1440 and 390 and takes a browser path: `SHOT_CHROMIUM=/opt/pw-browsers/chromium node .shots/pui02/shoot.mjs`.
- `lib/nav.ts` imports the kit's index, which pulls in React hooks. Import it from client components and tests only.
- The tab icons are the v2 kit's `Icon`; the tab bar, buttons and avatar are still the old kit's.

What is left or risky:
- The consumer pages are NOT on the v2 `ThemeProvider` and `v2.css` (step 6). I tried it and took it out, because old
  pages changed. What clashed, on `/`, `/explore` and `/plans`:
  - `.p2 button { background: none; border: 0; padding: 0 }` strips the old kit's `.tn-btn` buttons: the hero's "Ask Tilly"
    button vanished and the top bar's "Ask" button became bare text.
  - `.p2 { --primary, --bg, --surface, --text, --radius-md ... }` re-colours every old component inside it: "Sign in" and
    "Get the app" turned Cobalt and the page background turned grey.
  - `.p2 { font; letter-spacing: -0.43px }` changes body text to the system font and tightens all text.
  - `.p2 h1, .p2 h2, .p2 h3, .p2 p { margin: 0 }` closes up the old pages' spacing (the home hero lost 34px of height).
  - Also: the kit's `ThemeProvider` cannot be imported in `layout.tsx` at all. Next stops with "You're importing a module
    that depends on `createContext` into a React Server Component module" (`packages/ui-web/dist/v2/theme.js` has no
    "use client"). The fix is in `packages/ui-web`, or a small client wrapper file; neither is in this part's list.
  So the v2 look has to arrive page by page (a `.p2` scope around a page that is fully on the kit), not around the whole layout.
- The top bar now has both the "Ask Tilly" item and the old ask field. They do the same job. Row `pui12` should pick one
  when the panel lands.
- Rows `pui06` and `pui12`: listen with `window.addEventListener(TILLY_OPEN_EVENT, ...)` from `lib/tillyShortcut.ts`; then
  add `aria-keyshortcuts="/"` to the Ask Tilly link and make its click open the panel.
- The logo's label still says "Tonightly home" and the footer says "Tonight, sorted." Both are outside this part (the
  brief keeps the footer; `Logo.tsx` is not my file).
- The repo's two tool problems above (`pnpm install` exit 1 on skipped build scripts; `pnpm turbo` cannot spawn pnpm 12)
  will hit every cloud session until `pnpm-workspace.yaml` approves the builds. Not mine to change.

## Founder said
- 3 Dec 2026, seen at 13:10 UTC (16:10 Nairobi), typed in this session: "Kit check: no new commit on your branch for 10
  minutes. Push your work and your hand-over now (Status: finished or blocked), then, if your brief has a Next: list, go
  on with its next item."
  What I changed because of it: I committed and pushed the code and the shots at once (two commits), then wrote and
  pushed this hand-over. The brief has no `Next:` list, so I stopped there.
- 3 Dec 2026, seen at 14:10 UTC (17:10 Nairobi), typed in this session: "The Fable limit has reset: carry on with your
  brief from where you stopped, push your branch, and write your hand-over."
  What I changed because of it: nothing in the work. The part was already finished and pushed (commit `5ba5b8e`,
  `Status: finished`). I checked that the branch on GitHub matches my copy, added this note, and pushed again.
