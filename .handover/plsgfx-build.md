Status: finished
Model and effort I ran as: sonnet, high
What I did: A script (`node apps/mobile/scripts/store-graphics/run.mjs`) draws the brand icon SVG and the white wordmark plus the line "Decide tonight with friends" (Figtree 800, files already in the repo) in the repo's Chromium, offline, and writes the two PNGs.
It writes `docs/store/graphics/plansy-play-icon-512.png` (512x512, RGBA, 121 KB) and `plansy-play-feature-1024x500.png` (1024x500, RGB, no alpha, 194 KB), plus a README. Tests read the PNG headers and re-render.
Files changed: apps/mobile/scripts/store-graphics/config.mjs, apps/mobile/scripts/store-graphics/run.mjs, apps/mobile/test/store-graphics.test.ts, docs/store/graphics/plansy-play-icon-512.png, docs/store/graphics/plansy-play-feature-1024x500.png, docs/store/graphics/README.md, .handover/plsgfx-build.md
Wiring files touched: none (no `package.json` script added: that file is off limits, so the README gives the `node` command)
Tests run and result:
- `pnpm --filter @tonightly/mobile exec vitest run test/store-graphics.test.ts`: pass. "Test Files  1 passed (1)", "Tests  7 passed (7)".
- `pnpm --filter @tonightly/mobile lint`: pass (eslint, no output).
- `pnpm --filter @tonightly/mobile typecheck`: fails with 110 errors, none in my files. The same 110 appear with my changes stashed. Cause: workspace packages (`@tonightly/analytics`, `@tonightly/fixtures`, ...) are not built in this container ("Cannot find module"). Not caused by this part.
Self-check against the brief:
- Icon exactly 512x512 and under 1 MB: test reads the header (512x512, depth 8, colour type 6) and the size (121,456 bytes, limit 1,048,576).
- Feature graphic exactly 1024x500, no alpha: test reads the header (1024x500, colour type 2, no tRNS).
- Re-run gives the same sizes without network: the test re-renders into a temp folder and checks both sizes. The page embeds everything and the script blocks any non-data request and fails if one is made. Tested here with the pre-installed Chromium (the test skips itself if no Chromium exists).
- Text only the name and the listing subtitle: `TEXT` in config.mjs; test checks the feature page holds one line of text (the subtitle), the name is the brand wordmark drawing (`alt="Plansy"`, not retyped in a font, per LOGO.md), the icon page has no text, and the subtitle matches `[apple.subtitle]` in docs/store/listing.md.
- Hand-over `Status: finished` and pushed: this file.
Visual check (I opened both PNGs): spelling "plansy" wordmark and "Decide tonight with friends" correct; nothing clipped, wordmark and line centred with wide margins; the icon glyph is centred, with its tail and counter intact, inside the safe circle; white on the blue gradient is about 3.8:1 at its lightest corner, fine for the 46 px bold line (large text needs 3:1) and the large wordmark; no photos, people, devices, alcohol or party imagery.
Known limits:
- Google's size rules were re-checked on its help page (4 Dec 2026): icon 32-bit PNG with alpha 512x512 up to 1024 KB; feature graphic JPEG or 24-bit PNG (no alpha) 1024x500. Google's separate icon design specifications page was not read.
- The icon is full bleed and fully opaque but stored as RGBA, as Google asks.
- The feature graphic is plain by design (the "default applied" in the brief); Nilay may want a richer one later.
- Re-rendering on a different machine may differ by a few pixels of anti-aliasing; sizes and format stay the same.
- Nothing uploaded to Play Console.
What is left or risky: nothing for this part. Upload is Nilay's step.

## Founder said
nothing
