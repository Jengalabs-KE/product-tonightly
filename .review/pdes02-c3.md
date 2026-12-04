Check: 3
Fixed: 3
Still open: 0

# pdes02 targeted check 3: the fixm merge fix, and pdes02's brand assets beside main's B36 Cobalt art

Reviewer: a fresh session (opus, high) that did not write this code. Report only; nothing fixed.
Branch read: `origin/oracle/pdes02` at c17e87fb. Fix diff: `git diff 5e3a041b c17e87fb`.

Verdict: the merge was resolved correctly. 0 blockers, 0 majors. 2 minor and 3 low B36 fit points, listed below.

## What the fix had to put right (all 3 are right)

5e3a041b ("Merge main into pdes02") left three conflict blocks in `apps/mobile/app.json`. The merge base is
ad6fffae, the parent of main's B36 commit 072eab61.

1. `ios.bundleIdentifier`: pdes02 had `app.tonightly.dev`, main had `com.jengalabs.plansy`. Fixed: now
   `com.jengalabs.plansy`, and pdes02's `ios.icon` light and dark block is kept. Right.
2. `android.adaptiveIcon`: pdes02 had its own foreground and background layers, main had B36's
   `adaptive-icon.png` on flat `#2457F5`. Fixed: now exactly main's `{ foregroundImage: ./assets/adaptive-icon.png,
   backgroundColor: #2457F5 }`. Right.
3. Splash light `backgroundColor`: pdes02 had paper `#F5F6F8`, main had Cobalt `#2457F5`. Fixed: now `#2457F5`.
   Right.

## Done-when checks

1. **No markers, parses.** `grep -nE '^\s*(<<<<<<<|=======|>>>>>>>)' apps/mobile/app.json` prints nothing.
   `JSON.parse` of the file succeeds.
2. **Permanent app ID.** Parsed values: `ios.bundleIdentifier` = `com.jengalabs.plansy`, `android.package` =
   `com.jengalabs.plansy`. Also asserted by `apps/mobile/src/shell/__tests__/plansy-build.test.tsx:201-202`.
3. **main's B36 entries kept.** Compared with `git show 072eab61:apps/mobile/app.json` and with main parent 2892e54c:

   | Key | main (2892e54c, B36) | merged (c17e87fb) | |
   |---|---|---|---|
   | `icon` | `./assets/icon.png` | `./assets/icon.png` | same |
   | `android.adaptiveIcon` | `adaptive-icon.png` on `#2457F5` | same | same |
   | `web.favicon` | `./assets/favicon.png` | same | same |
   | splash `image` | `./assets/splash-icon.png` | same | same |
   | splash `backgroundColor` | `#2457F5` | `#2457F5` | same |
   | splash `imageWidth` | 160 | **120** | pdes02's value (see finding 1) |
   | top `backgroundColor` | `#2A2140` (old Tonightly violet) | `#F5F6F8` | pdes02's value; right, it drops the old violet |
   | `ios.icon` | none | light `icon.png`, dark `icon-dark.png` | pdes02 kept |
   | splash `dark` | none | `#17181C`, `splash-icon-dark.png` | pdes02 kept |

   `git diff 2892e54c c17e87fb -- apps/mobile/app.json` shows only the last four rows. Every other key main had
   (name, description, slug, scheme, version, orientation, `userInterfaceStyle`, `android.versionCode`,
   `blockedPermissions`, `web.bundler`/`output`, all five permission plugins with their texts, `experiments`) is
   unchanged. Nothing main had was lost.

   The B36 PNGs are byte for byte main's. `git diff --stat 2892e54c c17e87fb -- apps/mobile/assets` lists only four
   files, all new on pdes02's side and not in main: `adaptive-icon-background.png`, `adaptive-icon-foreground.png`,
   `icon-dark.png`, `splash-icon-dark.png`. `icon.png`, `adaptive-icon.png`, `favicon.png` and `splash-icon.png` do not
   appear, so they equal main's.
4. **Every asset path exists.** app.json names 6 distinct paths (7 matches; `icon.png` twice). `test -f` passes for
   each: `icon.png`, `icon-dark.png`, `adaptive-icon.png`, `favicon.png`, `splash-icon.png`, `splash-icon-dark.png`.
5. **Other pdes02 assets beside B36.** See the next section and findings 1 to 5.
6. **The test still tests the change.** Read the diff of `brand-assets.test.ts`:
   - The paper splash check became Cobalt `#2457F5`, as the merged value needs. The splash image is now asserted too.
   - The two layer-path checks became one stricter `toEqual` on the whole `adaptiveIcon` object (it would catch a
     stray `backgroundImage`). `icon` and `web.favicon` are now asserted.
   - A new case checks for conflict markers and the iOS bundle ID.
   - `splash-icon.png` size went from 480 to 512, B36's real size. `adaptive-icon.png` is now checked.
   - The only loosening is the path count, 8 to 7. It is exactly the merged count (7 matches), so it is the most the
     merged values allow.
   No assertion was weakened beyond what the merged values need.

## pdes02 assets beside B36 `icon.png`

Measured with PIL on the PNGs, and by rendering the SVGs with Chromium into a scratch folder (not the repo; the
render script was not run).

- **`apps/web/app/icon.svg`**: renders to the same picture as B36 `icon.png`. Only 96 of 1,048,576 pixels differ
  by more than 16 (edge anti-aliasing). Same gradient `#4F7DFF` to `#1E4FE6`, same sheen, same white glyph, same
  bowl and hole (glyph runs 324-434 and 589-699 on the hole row in both). Square, as B36's `icon.png` and
  `favicon.png` are. No mismatch.
- **`icon-dark.png`** (iOS dark icon): glyph geometry identical to `icon.png` (same runs on the hole row, same
  bounding box 324-698 × 254-774). Colour by design: night gradient (about `#414348` to `#18191D`) with a
  `#6690FF` glyph. It is a pixel-exact render of `brand/v2/logo/plansy-icon-dark.svg`. No shape mismatch.
- **`splash-icon-dark.png`**: same glyph (hole to bowl ratio 0.405, B36 splash 0.406), `#6690FF` on transparency.
  Size differs: see finding 2.
- **Share cards (`logo.ts`, `card.tsx`)**: night `#17181C` card, wordmark with a `#6690FF` p and `#F3F4F6`
  letters, name "plansy". Same glyph outline as the icon. Hole radius differs: see finding 4.
- **Titles (`apps/web/app/layout.tsx`)**: "Plansy: plans with your people", template "%s · Plansy",
  `applicationName`, `siteName` and card alt all "Plansy". Theme colours `#F5F6F8` and `#17181C`, the same paper and
  night as app.json. No mismatch.
- **`adaptive-icon-foreground.png` and `-background.png`**: not named in app.json any more. See finding 3.

Hand-over claims checked:
- "Wordmark P hole r15 against icon hole r13": true. `logo.ts:5` draws `M58,27 A15,15` (centre 58,42, r15);
  `icon.svg` draws `M58,29.0 A13.0,13.0` (centre 58,42, r13). Hole to bowl: 0.47 against 0.41.
- "Unused adaptive-icon-foreground.png and -background.png": true. No path in app.json names them. Only
  `brand-assets.test.ts:61,68` and `scripts/render-icons.mjs` still name them.
- "What render-icons.mjs would overwrite": true, and worse than written. See finding 5.

## Findings

1. [minor] `apps/mobile/app.json:46` The light splash shows main's B36 `splash-icon.png` at `imageWidth` 120, not
   main's 160. The merge took pdes02's 120 without a conflict, because main never changed that line. B36's glyph
   fills 67% of its 512 px canvas, so the light splash p is now about 80 pt wide instead of about 107 pt: 25% smaller
   than main shows it. The hand-over says it kept 120, but not that this shrinks main's art. Fix: Nilay picks one
   size. If 120 stays (pdes02's spec), say so in the brief and keep the test; if main's 160 wins, change app.json and
   the test line `brand-assets.test.ts:37`.
2. [low] `apps/mobile/assets/splash-icon-dark.png` The dark splash mark is 480 × 480 with the glyph filling 97% of
   the height (bbox 72-408 × 4-470). B36's light `splash-icon.png` is 512 × 512 with the glyph at 93% (bbox 85-427 ×
   16-490). At the same `imageWidth` the p is about 5% bigger in dark mode than in light (about 117 pt against 111 pt
   tall at 120), so it jumps a little when the phone changes mode. Fix: re-render the dark mark at 512 × 512 with
   B36's padding (glyph 342 × 474 at 85,16), and change the test's 480 to 512.
3. [low] `apps/mobile/assets/adaptive-icon-foreground.png`, `adaptive-icon-background.png` Two stale files. Neither
   is used. They also differ from B36: the foreground glyph is bigger (37% × 51% of the canvas against B36
   `adaptive-icon.png` 32% × 44%), and the background is the `#4F7DFF` to `#1E4FE6` gradient against B36's flat
   `#2457F5`. `brand-assets.test.ts:61,68` still asserts both, so the test protects dead files. Fix: delete both
   files and their two test lines (and their render-icons jobs, finding 5).
4. [low] `apps/web/app/(guest)/_og/logo.ts:5` The wordmark p's hole is r15; the B36 icon's hole is r13 (0.47 of the
   bowl against 0.41). This is the brand file itself, not drift: `brand/v2/logo/plansy-wordmark*.svg`,
   `public/plansy-wordmark-dark.svg`, the guest `Logo.tsx` and mobile `src/shell/brand.tsx` all use r15, and every
   mark and icon file uses r13. Fix: the brand owner decides whether the wordmark keeps the larger counter. If not,
   rebuild every wordmark file from `brand/v2/logo/build.py` with hole 13.
5. [minor] `scripts/render-icons.mjs:22-31` Running the script as its usage line says would overwrite main's B36
   `icon.png`, `favicon.png` and `splash-icon.png`, plus the four pdes02 files. The results do not fit B36 or the
   merged app.json:
   - `splash-icon.png` would become the `#3D6BFF` Cobalt mark (`plansy-mark.svg`) at 480 px. app.json now puts the
     light splash on `#2457F5` Cobalt, so the p would be blue on blue and nearly invisible. The test's 512 size
     check would fail.
   - `favicon.png` would become the rounded icon with transparent corners; B36's is a square opaque tile.
   - `icon.png` would be near-identical (96 edge pixels differ), so no visible change there.
   - It still writes the two unused adaptive layers and never writes B36's `adaptive-icon.png`.
   main's own copy is no safer (it renders the old `brand/logo/tonightly-*` files), so the merge did not make it
   worse, and the brief already says not to run it. Fix: point the jobs at B36: white mark at 512 with B36 padding
   for `splash-icon.png`, `adaptive-icon.png` at B36's 44% scale, the square icon for `favicon.png`, drop the two
   layer jobs. Or retire the script and say so at its top.

Not counted (main's own art, not pdes02's): B36 uses the gradient on `icon.png` but flat `#2457F5` on the Android
adaptive background and the light splash. `app.json` keeps main's `slug` and `scheme` "tonightly".

## Tests run

All on c17e87fb plus this report only (no source change), each wrapped in `timeout 900`:

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: "Done in 7.6s", exit 0.
- `pnpm --filter "@tonightly/mobile^..." run --if-present build`: huddle-engine, fixtures, analytics, geo "Done".
  `@tonightly/contracts` has no build script (it exports `src/index.ts`), so there was nothing to build for it.
- `pnpm --filter @tonightly/mobile test`: "Test Files 45 passed (45)", "Tests 690 passed (690)".
- `pnpm --filter @tonightly/mobile typecheck`: `tsc --noEmit && tsc -p tsconfig.node.json`, exit 0, no errors.
- `pnpm --filter @tonightly/mobile lint`: `eslint .`, exit 0, no output.
- `pnpm --filter @tonightly/web exec vitest run src/consumer/test/brand-assets.test.ts`: "Test Files 1 passed (1)",
  "Tests 25 passed (25)".
- The done-when commands: the marker grep printed nothing; `JSON.parse` exited 0; `test -f` passed for all 6 paths.

Not run: the whole repository suite and CI (rule 11), `scripts/render-icons.mjs` (the brief forbids it; I rendered
the SVGs to a scratch folder instead), any device or simulator shot.

Tests: pass
