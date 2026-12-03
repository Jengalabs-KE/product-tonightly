# Review: pui02 (web shell on the v2 kit: nav), round 1

Reviewed: `oracle/pui02` at 1dc0f45 against main at 2de7710a. Reviewer: a fresh session, not the builder.
First version, pushed before the build and browser checks. Those checks are still running; this file is updated after them.

Round: 1
Findings: 5
Blockers: 0
Majors: 0
1. [minor] apps/web/src/consumer/lib/tillyShortcut.ts:23 A field inside a web component (shadow DOM) is not seen as a typing field. The listener is on `window`, and there the browser reports the component itself as `event.target`, not the input inside it. So "/" typed in such a field is swallowed and fires the hook. No consumer page has such a field today, so this is an edge case. Fix: read `event.composedPath?.()[0] ?? event.target` in `bindTillyShortcut`, and add a test with a composed path.
2. [minor] apps/web/src/consumer/components/Nav.tsx:32 The top bar shows a "/" key cap, but pressing "/" does nothing a user can see, and it also takes the key away from the browser (Firefox's quick find). The build follows its brief here. The risk is in shipping it before rows pui06 and pui12 add a listener. Fix: do not release this row to users before a listener lands, or until then send "/" to `/ask`, or hide the key cap.
3. [low] apps/web/src/consumer/lib/nav.ts:8 "Events" left the top bar. `/events` is not lost: the footer links to it on every consumer page, and the home page has "See all events". On a desktop it is now one step harder to find from Explore or Plans. The brief's label rule asked for this. Fix: none in this part; a later row can put an Events entry inside Explore.
4. [low] apps/web/src/consumer/components/Nav.tsx:29 The top bar has two ways to ask Tilly side by side: the "Ask Tilly" link and the old ask field ("Ask Tilly anything" with an "Ask" button). Both go to `/ask`. The builder says so in the hand-over. Fix: row pui12 picks one.
5. [low] apps/web/src/consumer/lib/nav.ts:36 `/map`, `/search`, `/night/x`, `/seen` and `/takes/x` are consumer pages that mark no tab. This was the same before the change and the brief does not list them. Fix: a later row adds them to `SECTION_OF` once the plan says which tab each belongs to.
Tests: pass
Verdict: minors only

## Was round 1 earned (decision 144 (6))

- The build brief has a definition of done with a test for each case: yes (the context pack).
- The builder ran the package's full lint, typecheck and tests and pasted the result in `.handover/pui02-shell.md`: yes (22 files, 273 tests, 7 turbo tasks).
- The builder's self-check against the brief is there, with known limits: yes.

## Tests I ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass.
- `node_modules/.bin/turbo run typecheck --filter=@tonightly/web`: pass (5 tasks: four builds, the kit among them, then web typecheck).
- `pnpm --filter @tonightly/web exec vitest run src/consumer/test/nav.test.ts src/consumer/test/tilly-shortcut.test.ts`: pass (2 files, 68 tests).
- Not run: the full repo suite, lint, e2e, any CI.
- Web build: not yet run (see the update below when it is).

## What I checked and found right

- Labels: Today, Explore, Plans, Me, in the kit's order, read from the kit's `TABS`. No "Tonight" in the nav. Top bar and phone tabs read one list.
- `section(path)`: trailing slash, query and hash all work. `/plansx`, `/mex`, `/explorer`, `/asking` mark none. This is stricter than the old `startsWith` code, and right.
- On `/ask` the top bar marks only "Ask Tilly"; the phone tabs mark Explore, as the brief says.
- "/" key: skips inputs, textareas, selects, editable elements and their children, `role="textbox"`, Ctrl, Meta, Alt, key repeat, input-method composing, and a key another handler already took. Shift layouts that type "/" count. The listener is removed on unmount.
- `lib/nav.ts` is imported only by `Nav.tsx` (a client component) and the tests. Nothing on the server imports it.
- The v2 `ThemeProvider` was left out for a good reason: `v2.css` has `.p2 button { background: none; border: 0; padding: 0 }` and `.p2 h1, h2, h3, p { margin: 0 }`, which would change old pages, and the v2 files have no "use client" line. The brief allowed leaving it out.
- Focus ring: a 2.5px `var(--primary)` outline on top links, Ask Tilly and tabs. I worked out the light value myself: 6.9:1 on the page background. The shots show the ring in light and dark.
- Targets: top links have a 44 by 44 minimum; the tabs are 64 wide and 44 high at least.
- Rules: only files from the build's list changed. No `package.json`, no workflow, no secrets, no personal data, no hard-coded machine path in `shoot.mjs`. No AI vendor named in code, comments or screens.

## Notes that are not findings

- The merge commit on `oracle/pui02` (1dc0f45) carries the assigned branch name in its subject. The brief says the assigned branch name is not a finding. If that subject reaches `main`, rule 8 would want it reworded.
