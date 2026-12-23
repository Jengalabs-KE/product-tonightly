# pvmot: motion fixes (STATUS.md, pft Open 1 to 4)

Status: finished

Branch: the one assigned to this session. Ran as: the model set in the brief, effort medium. (Model names stay out of committed files; the model is in the session's reply.) No helpers were started.

All four findings were still true on main. One commit each, each with a test that failed first. Number 5 (haptics) is untouched.

## What changed

1. **Reduce Motion keeps a short fade.** The `.tn-root *` rule in `kit.css` no longer switches transitions off. Every transition becomes a 150 ms fade of opacity and fill; nothing else transitions. Keyframe animations stay off, except named fades: the kit's `pl-*` pops, the side panel, the guest arrival, the moon and the tick. This also fixes the newer kit's button spinner, which never showed on the web under Reduce Motion.
2. **No `linear()`, still moving.** The token build writes an `@supports not (...)` block that gives each spring variable a plain curve (`pop` gets the pop curve).
3. **No snap at the end.** Each web spring curve now shares the last 1% over the whole move. Before, `gentle` jumped from 0.988 to 1. `design/MOTION.md` now says a phone spring looks settled within 350 ms but runs a little longer.
4. **Gallery.** The web motion gallery shows and plays the real spring times (180, 350, 320, 320 ms), adds `slow` and `celebrate`, and falls back to a plain curve where `element.animate` would throw.

## Shared files changed

- `packages/ui-web/src/styles/kit.css` (also used by the venue, guest and any admin page on this kit), `packages/ui-web/src/v2/v2.css`.
- `packages/tokens/scripts/spring.mjs` and `lib.mjs`, `packages/ui-web/scripts/sync-tokens.mjs` and `sync-v2-tokens.mjs`, and the generated token files (including the phone's copy `packages/ui-native/src/v2/tokens.ts`, curve points only).
- `apps/web/app/(guest)/_styles/guest.css` (one line), `design/MOTION.md`.
- Snapshots: `packages/tokens` (curve points) and `packages/ui-web` (the four Motion gallery states).

## Tests run

Only changed files and those beside them. No full suite, no database tests.

```
packages/tokens     Test Files  3 passed (3)    Tests  22 passed (22)
packages/ui-web     Test Files  12 passed (12)  Tests  668 passed (668)
packages/ui-native  Test Files  4 passed (4)    Tests  432 passed (432)
apps/web            Test Files  11 passed (11)  Tests  205 passed (205)
apps/web first-screen: First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.6 KB.
```

Typecheck and lint: clean for `apps/web`, `ui-web`, `tokens`, `ui-native`. `scripts/design/check-taste.mjs`: 144 hits, the same as main.

Also checked in headless Chromium with the built CSS, with Reduce Motion on and off, with and without `linear()` (simulated by renaming the function so the browser rejects it).

## Done when, line by line

- **With `linear()` missing every moving part still moves:** yes, in the Chromium check (transitions keep their time on a plain curve; pop, moon and tick still animate). Not tried on a real old Safari.
- **With Reduce Motion it only fades:** yes, on the web: transitions are opacity and fill only, and the animations left are fades (and the spinner's delayed appearance).
- **The first-screen check of apps/web passes:** yes.

## Known limits

- `/me` has 1.4 KB left under the 300 KB limit. Main is at 298.5 KB; this adds 0.1 KB. The next addition to that page could fail the check.
- Under Reduce Motion, page-to-page changes still have no cross-fade (`apps/web/app/globals.css`, on purpose and tested there). Left as is.
- An animation added later shows no fade under Reduce Motion unless it gets its own rule with `!important`. `design/MOTION.md` says so.
- No screenshots, no real phone, no real Safari.
- The branch name names a vendor, against the repo's `cloud/tonightly-<task>` rule (decision 146). Rename when landing.

## What is left

Land the branch. Suggested `STATUS.md` change, in the pft section: replace Open 1 to 4 with "Open 1 to 4 fixed (pvmot): the web keeps a 150 ms fade under Reduce Motion, browsers without `linear()` still move, web springs end without a jump, the web gallery shows current times." Keep number 5.
