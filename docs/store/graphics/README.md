# Google Play graphics

Two pictures for the Play Console store listing, made from the Plansy brand. Nothing is uploaded from here.

| File | Size | Format | Use |
| --- | --- | --- | --- |
| `plansy-play-icon-512.png` | 512 x 512 | 32-bit PNG, full bleed, no rounded corners | Store listing, App icon |
| `plansy-play-feature-1024x500.png` | 1024 x 500 | 24-bit PNG, no transparency | Store listing, Feature graphic |

## What is in them

- **Icon:** the brand master (`brand/v2/logo/plansy-icon.svg`): white bubble p on the Cobalt gradient. No text. Play rounds the corners itself.
- **Feature graphic:** the white Plansy wordmark and the line "Decide tonight with friends" (the listing subtitle) on the same Cobalt gradient, in Figtree 800. No photos, people, devices, alcohol or party pictures, so it suits all ages while the app is rated 18+ (`docs/store/listing.md`, section 5).

## Make them again

```
pnpm install
node apps/mobile/scripts/store-graphics/run.mjs
```

It needs a local Chromium (set `CHROMIUM_PATH` if it is not found) and no network. The brand SVGs and the Figtree font files already in the repo are embedded in the page, and any other request is blocked. Use `--out <folder>` to write somewhere else.

Words and colours are in `apps/mobile/scripts/store-graphics/config.mjs`. Test: `pnpm --filter @tonightly/mobile exec vitest run test/store-graphics.test.ts`.

## Rules used

From Google's help page "Add preview assets to showcase your app" (read 4 Dec 2026): icon 32-bit PNG (with alpha), 512 x 512, up to 1024 KB; feature graphic JPEG or 24-bit PNG (no alpha), 1024 x 500. Google's separate icon design specifications page was not read; the icon is the brand master, full bleed with the glyph inside the 820 px safe circle.

Upload is a step for Nilay in Play Console, Main store listing, Graphics.
