Round: 1
Findings: 5
Blockers: 0
Majors: 0

Reviewed: `origin/oracle/plsgfx` at 8374bb840b90da896af94d20afba9e92ed36181e, diff against `origin/main...` (merge base 801de84d). Hand-over read: `.handover/plsgfx-build.md`.

1. [minor] apps/mobile/scripts/store-graphics/run.mjs:68 The loop checks and writes one file at a time. The icon is written before the feature graphic is checked. If the feature graphic fails its check, the script exits 1 but `docs/store/graphics/` now holds a new icon next to the old feature graphic. Suggested fix: check both buffers first, then write both.
2. [low] apps/mobile/test/store-graphics.test.ts:15 The test keeps its own list of Chromium paths. It leaves out the browser playwright-core downloads itself, which `run.mjs` tries second. On a machine whose only Chromium is that download, the re-render test is skipped although the script would work. Suggested fix: export the browser finder from `run.mjs` and use it in the test, or try a launch and skip only if it fails.
3. [low] apps/mobile/scripts/store-graphics/config.mjs:20 The Figtree 600 font is read and embedded, but nothing on the page uses weight 600 (the line is 800). Suggested fix: drop the 600 file from `PATHS.fontFiles` and `featureHtml`.
4. [low] docs/store/graphics/README.md:12 The line on the graphic, "Decide tonight with friends", is the App Store subtitle (`[apple.subtitle]` in `docs/store/listing.md`). Google Play has no subtitle, and its short description says something else. `brand/v2/BRAND-V2.md:30` names "Everyone's in." as the store subtitle. The build meets its goal as written. This is a copy choice for Nilay. Suggested fix: say in the README that the line is the App Store subtitle, so Nilay can choose.
5. [low] commit 8374bb8 (merge message) The merge into `oracle/plsgfx` names the build session's branch, whose prefix is the AI vendor's name. Rule 8 of the repo rules (decision 146) bans that name in commits. The merge step did this, not the builder. Suggested fix: in the collect step, write merge messages without the session branch name.

## Was round 1 earned

- Build "Done when" has a test for each line: yes (see below).
- Builder ran the touched test file and lint, with count lines pasted: yes ("Tests 7 passed (7)").
- Typecheck: the builder reported 110 errors, all from unbuilt workspace packages, none in its files. I built the six workspace packages the app needs and re-ran it: clean (no output, exit 0). So the claim holds.
- Self-check and known limits: present.

## Build "Done when", judged

- Icon exactly 512x512 and under 1 MB: **met.** Test reads the header (512x512, depth 8, colour type 6, not interlaced) and the size. I decoded it myself: 121,456 bytes, every pixel alpha 255 (fully opaque, stored as RGBA as Play asks).
- Feature graphic exactly 1024x500, no alpha: **met.** Test reads the header (colour type 2, no tRNS). My decode agrees: 193,500 bytes, RGB.
- Re-running gives the same sizes without network: **met.** The test re-renders into a temp folder in Chromium (it ran here, not skipped). The page embeds every image and font as data URLs and the script aborts and fails on any other request. I also ran `node apps/mobile/scripts/store-graphics/run.mjs --out <scratch folder>`: both PNGs came out byte-identical to the committed ones.
- Text only the name and the listing subtitle: **met.** `TEXT` in `config.mjs`; the test strips the feature page to its text and finds only the subtitle, finds the name only as the wordmark image (`alt="Plansy"`), finds no text on the icon page, and checks the subtitle against `docs/store/listing.md`. I viewed both PNGs: they read "plansy" (wordmark drawing) and "Decide tonight with friends", nothing else.
- Hand-over `Status: finished` and pushed: **met.**

## Other checks

- Play rules: icon 512x512 32-bit PNG, under 1024 KB, full bleed with square corners; feature graphic 1024x500 24-bit PNG with no alpha. Both match.
- Brand files are only read (`readFileSync`); `git status` stayed clean after the test and the script run. The store icon matches the app's own `apps/mobile/assets/icon.png`.
- Assets: brand SVGs drawn in-house (`brand/v2/logo/build.py`); Figtree is OFL, with `OFL-Figtree.txt` next to the font files. No photos or outside artwork.
- Rules: no secrets, personal data or user-specific paths (only standard system Chromium paths). No workflow files touched. `main` not changed.

## Tests

Install: `pnpm install --frozen-lockfile --config.strict-dep-builds=false` (done). Workspace packages built with `pnpm --filter ... run build` for analytics, fixtures, geo, contracts, huddle-engine and ui-native (`turbo run build` failed here with "Exec format error" from the turbo binary, so the packages were built directly).

- `timeout 900 pnpm --filter @tonightly/mobile exec vitest run test/store-graphics.test.ts`: `Test Files  1 passed (1)`, `Tests  7 passed (7)`. The re-render test ran (Chromium present), not skipped.
- `timeout 900 pnpm --filter @tonightly/mobile typecheck`: pass (no errors).
- `timeout 600 pnpm --filter @tonightly/mobile exec eslint scripts/store-graphics test/store-graphics.test.ts`: pass (no output).
- Not run: nothing from the list was left out.

Tests: pass
Verdict: minors only
