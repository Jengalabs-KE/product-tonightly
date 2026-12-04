# pdes02 after pictures (fix2)

All files are JPEG under 150 KB. Data is made up. Branch tip when shot: `oracle/pdes02` at 310c5c2 (no product code changed).

**Live** = taken from a running `next start -p 5180` build of `apps/web` (headless Chromium, or `curl` to PNG then JPEG).
**Render** = drawn by `renderCard` in `brand-assets.test.ts` (`CARD_OUT=<dir>`), then JPEG. Same code as the routes, but given real-looking data, because the routes need an API that is not running here.
**Preview** = a picture built from the asset files on the `app.json` colours. **Not seen on a device or simulator.** Not the acceptance shot.

## Share cards (1200 × 630)

- `card-live-site.jpg`: live `/cards/site`.
- `card-live-place-fallback.jpg`: live `/cards/place/<id>`, no API, so the fallback (site) card.
- `card-live-event-fallback.jpg`: live `/cards/event/<id>`, no API, fallback card.
- `card-live-plan-invite-fallback.jpg`: live `/p/ABCDEF/opengraph-image-g5vlgu`, no API, fallback card.
- `card-live-party-invite-fallback.jpg`: live `/party/ABCDEF/opengraph-image-1j9k1o`, no API, fallback card.
- `card-render-place-no-photo.jpg`: render, place card with no photo.
- `card-render-place-60-char-name.jpg`: render, place card with a 60-character name.
- `card-render-invite-60-char-name.jpg`: render, plan invite with a 60-character name (cut to two lines with an ellipsis).
- `card-render-event-with-photo.jpg`: render, event card with a photo. The photo is a stand-in (the app icon), not a real venue photo.
- `card-render-plan-invite.jpg`: render, plan invite.
- `card-render-party-invite.jpg`: render, party invite.

## Home page `/` (live, headless Chromium, no browser frame)

- `page-live-home-1440x900-light.jpg`, `page-live-home-1440x900-dark.jpg`
- `page-live-home-390-light.jpg` (390 × 844)
- `page-live-home-393x852-light.jpg`, `page-live-home-393x852-dark.jpg`
- `page-live-home-320x640-light.jpg`

A headless page shot does not show the browser tab. The tab evidence is text, in the hand-over: `document.title` = "Plansy: plans with your people"; the one icon link is `/icon.svg` (type `image/svg+xml`, sizes `any`); there is no web manifest link.

## App icon and splash (previews, not seen on a device or simulator)

- `icon-preview-ios-light.jpg`: `assets/icon.png` in a rounded tile on a light ground.
- `icon-preview-ios-dark.jpg`: `assets/icon-dark.png` in a rounded tile on a dark ground.
- `icon-preview-android-adaptive.jpg`: adaptive foreground over adaptive background, circle mask.
- `splash-preview-light-393x852.jpg`: `splash-icon.png` at 120 pt on `#F5F6F8`.
- `splash-preview-dark-393x852.jpg`: `splash-icon-dark.png` at 120 pt on `#17181C`.

## Faults seen, not fixed (outside this part)

The `/` body still shows the old "tonightly" logo, the moon speech bubble, orange accents and "Ask Tilly" (visible in the page shots). This is page body, owned by other groups.
