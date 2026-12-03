# Review: pui02 (web shell on the v2 kit: nav), round 1

Reviewed: `oracle/pui02` at 1dc0f45 against main at 2de7710a. Reviewer: a fresh session, not the builder. Report only; nothing was fixed.

Round: 1
Findings: 6
Blockers: 0
Majors: 1
1. [major] apps/web/src/consumer/components/Nav.tsx:7 Every consumer page now sends about 21 KB more JavaScript (compressed), which breaks the repo's own page weight budget of 270 KB (`apps/web/src/consumer/e2e/specs/weight.spec.ts`). Measured on a production build: main's shell 260 to 267 KB, this branch 281 to 288 KB, on `/`, `/explore`, `/events`, `/ask` and `/privacy`. The cause is `import { Icon as KitIcon } from "@tonightly/ui-web/v2"`: the v2 `Icon` holds a map of all 50 v2 icons, about 24 of them new to the bundle, every weight of each, and the shell needs five. Fix, one of: (a) the kit gives the tab set and its icons a light way in (one import per icon, or a small nav entry), which needs `packages/ui-web` added to the part's files; (b) the shell draws compass, users-three, user-circle and sparkle with the old kit's `Icon`, which is already loaded, and "house" is added to the old kit; (c) Nilay accepts the extra weight until pages move to the v2 kit, and the budget in `weight.spec.ts` is raised on purpose, not passed over in silence.
2. [minor] apps/web/src/consumer/lib/tillyShortcut.ts:23 A field inside a web component (shadow DOM) is not seen as a typing field. The listener is on `window`, and there the browser reports the component itself as `event.target`, not the input inside it. Checked in Chromium with this file's code: "/" pressed in such an input fired the hook and the "/" was not typed. No consumer page has such a field today, so this is an edge case. Fix: use `event.composedPath?.()[0] ?? event.target` as the element to test, and add a test with a composed path.
3. [minor] apps/web/src/consumer/components/Nav.tsx:32 The top bar shows a "/" key cap, but pressing "/" does nothing a user can see, and it also takes the key away from the browser (Firefox's quick find). The build follows its brief here; the risk is in the order of release. Fix: do not release this row to users before rows pui06 or pui12 add a listener; or until then let "/" go to `/ask`, or hide the key cap.
4. [low] apps/web/src/consumer/lib/nav.ts:8 "Events" left the top bar. `/events` is not a lost path: the footer links to it on every consumer page, the home page has "See all events", and it marks Explore. On a desktop it is now a step harder to find from Explore or Plans. The brief's label rule asked for this. Fix: none in this part; a later row can put an Events entry inside Explore.
5. [low] apps/web/src/consumer/components/Nav.tsx:29 The top bar has two ways to ask Tilly side by side: the "Ask Tilly" link and the old ask field ("Ask Tilly anything" with an "Ask" button). Both go to `/ask`. It fits at every width from 900 up (the field's text box narrows to 147px at 900). The builder names this in the hand-over. Fix: row pui12 picks one.
6. [low] apps/web/src/consumer/lib/nav.ts:36 `/map`, `/search`, `/night/x`, `/seen` and `/takes/x` are consumer pages that mark no tab. It was the same before this change and the brief does not list them. Fix: a later row adds them to `SECTION_OF` once the plan says which tab each belongs to.
Tests: pass
Verdict: fix needed

## Was round 1 earned (decision 144 (6))

- The build brief has a definition of done with a test for each case: yes (the context pack).
- The builder ran the package's full lint, typecheck and tests and pasted the result in `.handover/pui02-shell.md`: yes (22 files, 273 tests, 7 turbo tasks).
- The builder's self-check against the brief is there, with known limits: yes.

## Tests I ran

All in this cloud container, about four minutes of run time in all.

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass.
- `node_modules/.bin/turbo run typecheck --filter=@tonightly/web`: pass (5 tasks: four builds, the kit among them, then web typecheck).
- `pnpm --filter @tonightly/web exec vitest run src/consumer/test/nav.test.ts src/consumer/test/tilly-shortcut.test.ts`: pass (2 files, 68 tests).
- `pnpm --filter @tonightly/web run build` (`next build`): pass on the branch. Nothing on the server imports `lib/nav.ts`; only `Nav.tsx` (a client component) and the tests do.
- Not run: the full repo suite, lint, the e2e suite (it needs a database), any CI.

`Tests: pass` is for the targeted tests above. The page weight spec itself was not run, because it needs the fixtures database. Finding 1 comes from my own measurement, made the way that spec measures.

## How finding 1 was measured

- Production build, served with `next start` on port 5180, no API (this container has no database, so pages show "We can't reach our listings right now").
- Chromium, empty cache, bytes as sent (gzip), scripts only: the same method as `weight.spec.ts`.
- Base: the branch with main's `Nav.tsx`, `layout.tsx` and `consumer.css` put back in the working tree (not committed), then rebuilt.

| Page | Main's shell | This branch | Budget |
| --- | --- | --- | --- |
| `/` | 266.6 KB | 287.5 KB | 270 KB |
| `/explore` | 263.2 KB | 284.1 KB | 270 KB |
| `/events` | 260.4 KB | 281.3 KB | 270 KB |
| `/ask?q=...` | 266.5 KB | 287.4 KB | 270 KB |
| `/privacy` | 260.4 KB | 281.3 KB | 270 KB |

- The shell's chunk grew from about 2 KB to 23.0 KB. It holds the v2 icon map (it has the `p2-icon` class and icon names such as `hands-clapping` that the shell never draws). The rest of the v2 kit was left out by the bundler, as it should be.
- Limit of this check: with real data the pages may load more code, on main and on the branch alike. So main may sit closer to the budget than the table shows. The 21 KB difference is this change either way.
- Why major: the budget is a written rule of the repo with its own test, main's shell is inside it and this branch is outside it on every page measured. Every later row that copies this import will carry the same weight.

## Checks in a real browser (scratch scripts, not repo tests)

- "/" key with this branch's `tillyShortcut.ts`: fires once on the page, on a link and on a button. Fires nothing in an input, checkbox, textarea, select, an editable element and its child, and a `role="textbox"` element and its child. Fires nothing with Ctrl, Alt or Meta. Fires nothing after unbind. Fires wrongly in an input inside a shadow root (finding 2).
- On the built app: one "/" press gave one `plansy:tilly-open` event on `/`, `/explore`, `/plans`, `/ask`, `/sign-in`, `/events`, `/map` and `/search`. "/" typed in the top ask field typed "/" and gave no event. The address never changed.
- Top bar marks: Today on `/`, Explore on `/explore` and `/events`, Plans on `/plans`, only "Ask Tilly" on `/ask`, none on `/sign-in`, `/map` and `/search`.
- Top bar fit at 900, 960, 1024, 1099, 1100, 1280 and 1440 wide: no sideways scroll at any width. The key cap shows from 1100.
- Target sizes: top links 44x44 (Today), 52x44 (Explore), 44x44 (Plans), 79x44 and 109x46 (Ask Tilly). Phone tabs 64x44 each at 390.

## What else I checked and found right

- Labels: Today, Explore, Plans, Me, in the kit's order, read from the kit's `TABS`. No "Tonight" in the nav. Top bar and phone tabs read one list. Every item points at a page that exists. Activity is out because the web has no Activity page, and the hand-over says so.
- `section(path)`: trailing slash, query and hash all work. `/plansx`, `/mex`, `/explorer` and `/asking` mark none. This is stricter than the old `startsWith` code, and right.
- "/" key: Shift layouts that type "/" count; input-method composing, key repeat and an already-handled key do not. The listener is removed on unmount.
- The v2 `ThemeProvider` was left out for a sound reason. `v2.css` has `.p2 button { background: none; border: 0; padding: 0 }` and `.p2 h1, .p2 h2, .p2 h3, .p2 p { margin: 0 }`, which would change old pages, and the v2 files have no "use client" line. The brief allowed leaving it out.
- Focus ring: a 2.5px `var(--primary)` outline on top links, Ask Tilly and tabs. I worked out the light value myself: about 6.9:1 on the page background, as the hand-over says. The shots in `.shots/pui02/` show the ring in light and dark at 1440 and 390.
- CSS added: kit variables only, and every variable used exists in the kit (`--radius-xs`, `--accent-text`, `--surface-2`, `--font-mono`, `--type-caption`).
- `shoot.mjs`: no hard-coded machine path. The browser path and the web address come from the environment, with port 5180 as the default.
- Rules: only files from the build's list changed. No `package.json`, no workflow file, no secrets, no personal data. No AI vendor named in code, comments, screens or the builder's commit messages. `main` is untouched.

## Notes that are not findings

- The merge commit on `oracle/pui02` (1dc0f45) carries the assigned branch name in its subject. The brief says the assigned branch name is not a finding. If that subject reaches `main`, rule 8 would want it reworded.
- The logo's label still says "Tonightly home" and the footer says "Tonight, sorted." Both are outside this part, as the builder says.
