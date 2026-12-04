# pdes02 after shots (fix1b)

All pictures are JPEG under 150 KB. Taken in the cloud container with headless Chromium on 4 Dec 2026, from the code on this branch (web `next start` on port 5180, Expo web build served on port 5181). `shoot.mjs` is the script that took the page and phone shots.

## Share cards (routes, curled from the running web build)

Each is `curl` 200, `image/png`, 1200 x 630, then converted to JPEG. No API is running, so these are the fallback cards.

- `route-cards-site.jpg`: `/cards/site`. Dark card, v2 "plansy" wordmark with the Cobalt p, "Everyone's in." No moon, no orange, no all-caps.
- `route-cards-place-not-a-uuid.jpg`: `/cards/place/not-a-uuid`. Falls back to the site card. Same look.
- `route-cards-event-not-a-uuid.jpg`: `/cards/event/not-a-uuid`. Falls back to the site card. Same look.
- `route-p-ABCDEF-opengraph-image-g5vlgu.jpg`: `/p/ABCDEF/opengraph-image-g5vlgu`. Fallback plan card with the "Open the plan" pill.
- `route-party-ABCDEF-opengraph-image-1j9k1o.jpg`: `/party/ABCDEF/opengraph-image-1j9k1o`. Fallback party card with the "Party invite" pill.

## Share cards (drawn with real data in the test)

Made with `CARD_OUT=<dir> pnpm --filter @tonightly/web exec vitest run src/consumer/test/brand-assets.test.ts` (24 tests pass), converted to JPEG. Names are made-up fixtures.

- `drawn-site.jpg`: site card, same as the route.
- `drawn-place-nophoto.jpg`: place card with no photo. Name, area and price line, "Everyone's in." footer.
- `drawn-place-long.jpg`: place card with a 60-character name. Wraps to two lines and ends in "…". Nothing runs off the card.
- `drawn-event-photo.jpg`: event card with a photo (a plain blue test image with a grey p, not a real photo). Date line, title, venue.
- `drawn-invite.jpg`: plan invite. "Amina invited you to", title, time, "Vote in your browser. No app needed."
- `drawn-invite-long.jpg`: plan invite with the 60-character name, two lines with "…", people count shown.
- `drawn-party.jpg`: party invite with "RSVP in your browser. No app needed."

Every card is dark. All have the v2 wordmark. None has a moon bubble, orange or all-caps text.

## Web home page `/`

Made with `node shoot.mjs http://localhost:5180/ <dir> shot-web-home web`.

- `shot-web-home-1440x900-light.jpg`, `shot-web-home-1440x900-dark.jpg`
- `shot-web-home-393x852-light.jpg`, `shot-web-home-393x852-dark.jpg`
- `shot-web-home-390x844-light.jpg`
- `shot-web-home-320x640-light.jpg`

What these show: the page title is right, but the page itself is still the OLD look. See "Defects the shots show" below.

Browser tab (a page screenshot has no tab, so recorded from the page):

- `page.title()` on `/` = `Plansy: plans with your people` (all six runs). Matches the spec.
- Icon link href = `/icon.svg?icon.2_3jrda8kw9-f.svg`. No other icon or manifest link was on the page.
- `shot-served-icon-svg.jpg`: the served `/icon.svg` rendered (1024 px). v2 Cobalt gradient tile with a white p. This is a render of the served file, not a browser tab.
- Console errors on `/`: none.

## Phone, Expo web build (first screen)

Made with `pnpm --filter @tonightly/mobile build:web`, served from `apps/mobile/dist`, then `node shoot.mjs http://localhost:5181/ <dir> shot-phone-first phone`. This is the web build in a browser, not a phone.

- `shot-phone-first-393x852-light.jpg`, `shot-phone-first-393x852-dark.jpg`, `shot-phone-first-320x640-light.jpg`: the welcome screen, "Tonight, sorted.", sign-in buttons. Text fits at 320. Dark theme works. Browser tab title is "Plansy".
- Console message (all three): "Release build is missing EXPO_PUBLIC_PRIVACY_URL, EXPO_PUBLIC_WEB_URL; it will use localhost." This is a build setting, not a screen bug.

## Asset previews (NOT device shots)

Made by compositing the files in `apps/mobile/assets/` with the colours in `app.json`. They show what the files contain. They do not show how a phone draws them.

- `asset-preview-icon-light.jpg`: `icon.png`. Cobalt gradient tile, white p.
- `asset-preview-icon-dark.jpg`: `icon-dark.png`. Dark tile, light Cobalt p.
- `asset-preview-adaptive-icon-composited.jpg`: adaptive foreground over adaptive background, no mask applied. Cobalt, white p.
- `asset-preview-splash-light.jpg`: `splash-icon.png` at 120 pt on `#F5F6F8`, centred on a 393 x 852 canvas.
- `asset-preview-splash-dark.jpg`: `splash-icon-dark.png` at 120 pt on `#17181C`, centred on a 393 x 852 canvas.

## NOT SHOT

These need a simulator or a device. None is available in this Linux container.

- NOT SHOT: iOS home-screen icon, light. Needs an iOS simulator (macOS and Xcode).
- NOT SHOT: iOS home-screen icon, dark. Same reason. The dark icon is set in `app.json` and the file is checked in `asset-preview-icon-dark.jpg`, but not seen on a device.
- NOT SHOT: Android home-screen icon, with the adaptive mask. Needs an Android emulator or phone. Not installed here.
- NOT SHOT: native splash, light. The Expo web build draws no native splash.
- NOT SHOT: native splash, dark. Same reason.
- NOT SHOT: phone shots from a simulator at 393 x 852 and 320 x 640. The web build shots above stand in; they are not the native app.
- NOT SHOT: a real browser tab strip. Only the recorded title and icon href are available from headless Chromium.

## Defects the shots show

The brief's spec text covers the share cards, the icon, the splash and the page title. Those all match. Two other things show up that are outside this part's files, so they were not changed:

- Web `/` (all six shots) still shows the old brand: "tonightly" wordmark with the moon bubble in the header, an orange moon-bubble illustration in the hero, an all-caps orange "FRI 4 DEC · NAIROBI" line, and "Ask Tilly". The header and wordmark code is in `apps/web/src/consumer/components/Logo.tsx` and `Nav.tsx`, which are not in this part's list.
- Phone web build welcome screen still says "Tonight, sorted." with the old sunset illustration.
