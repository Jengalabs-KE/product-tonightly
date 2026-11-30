# Plansy logo (v2)

30 Nov 2026. Replaces the v1 moon bubble (`brand/logo/`, kept for history). Recoloured the same day from Ember orange to **Cobalt blue** at the founder's request; the shapes did not change. Every file here is drawn by hand in SVG by `build.py` (no fonts, no traced artwork); run `python3 brand/v2/logo/build.py` to rebuild.

## The idea: the bubble p

A chat bubble whose tail is the stem of the p.

- **The bubble:** every plan starts as a conversation between friends. The tail sits bottom-left, where a speech bubble's tail lives.
- **The p:** Plansy, plan, pitch. The bubble and the letter are one shape, so the mark spells the name and says what the app is for.
- **The round counter:** the spot everyone lands on, the place the group agreed.

It reads at 29 px, works in one colour, and avoids the category clichés (pin, fork and knife, glass, moon, calendar, tick).

The p is the only part in colour. The rest of the name (l a n s y) is drawn in ink on a 60-unit x-height from perfect circles and straight strokes with flat ends, so it shares the p's round bowl without competing with it.

## Concepts explored

| File | Concept | Verdict |
| --- | --- | --- |
| `concept-1-spot-p.svg` | **Spot p:** a ring-and-stem p with a dot in the counter: the place everyone meets. | Clear, but reads as a target or a parking sign at small sizes. |
| `concept-2-huddle.svg` | **Huddle:** three friends as overlapping circles; the bright middle is the yes. | Good story, but close to many community and Venn-diagram logos; no letter. |
| `concept-3-bubble-p.svg` | **Bubble p (chosen):** chat bubble + p + the spot. | Strongest at every size; one shape, one colour; ownable. |
| `concept-4-ticket.svg` | **Ticket:** an admit-one stub with a tick. | Says events and confirmed, but not friends or food; tickets are everywhere. |
| `concept-5-day-and-night.svg` | **Day and night:** a p whose bowl is half orange, half purple. | Says "any time", but two colours split the mark and get busy small. |

Concepts are records only. Do not use them. The four unchosen concepts keep the Ember-era colours they were reviewed in; only the chosen bubble p (concept 3) is shown in Cobalt.

## Files

| File | Use |
| --- | --- |
| `plansy-wordmark.svg` | Main logo on light backgrounds (Cobalt 500 `#3D6BFF` p, ink `#17181C` letters). |
| `plansy-wordmark-dark.svg` | On dark grey (`#17181C`) and dark photos (Cobalt 400 `#6690FF` p, Grey 50 letters). |
| `plansy-wordmark-mono.svg` | One colour, ink: print, embossing, partner lists. |
| `plansy-wordmark-mono-white.svg` | One colour, white: on photos (over a scrim) and on Cobalt. |
| `plansy-mark.svg` / `-mark-dark.svg` | The bubble p alone: favicon, avatar, social profile, stamps. |
| `plansy-mark-mono.svg` / `-mark-mono-white.svg` | The mark in one colour. |
| `plansy-icon.svg` | **App icon master.** 1024 x 1024, full bleed, no transparency, square corners (the App Store and Play apply their own mask). White bubble p on the Cobalt gradient (`#4F7DFF` to `#1E4FE6`, top-left to bottom-right) with a soft top light. The glyph is about 530 px tall, inside the 820 px safe circle used by Android adaptive icons. |
| `plansy-icon-dark.svg` | iOS 18 dark-appearance icon: Cobalt 400 glyph on a dark grey gradient (`#2A2C32` to `#17181C`). |
| `plansy-icon-rounded.svg` | The icon with corners, for decks, the website and mock-ups only. |
| `build.py` | Generates all of the above. |

Export PNGs at build time (1024, 512, 192, 180, 120, 60, 48, 32) rather than storing them. For the Android adaptive icon, use the Cobalt gradient as the background layer and the white glyph (`plansy-mark-mono-white.svg`, scaled so its height is about 52% of the 108 dp canvas) as the foreground layer.

## Icon test

Checked in `brand/v2/brand-sheet.html` (section 03) at 180, 120, 60 and 29 px on white and on dark grey, and on an iOS light home screen, an iOS dark-appearance home screen and an Android home screen (circle mask). The glyph keeps its tail and counter at 29 px; one bold glyph on one gradient sits naturally beside the system apps. The icon is a deeper, more indigo-leaning blue than Mail, Weather and Facebook, so it stays its own tile on a home screen full of blue icons.

## Clear space

Keep clear space on every side equal to **the diameter of the p's counter** (the round hole). Nothing (text, edges, other logos) enters that zone. For the mark alone, the same measure.

## Minimum size

- Wordmark: 72 px wide on screen, 20 mm in print.
- Mark alone: 16 px (favicon). Below 24 px use the one-colour mark if the blue looks soft.
- App icon: reads at 29 px.

## Colour use

- On white or Paper: `plansy-wordmark.svg`.
- On dark grey: `plansy-wordmark-dark.svg`.
- On photos: `plansy-wordmark-mono-white.svg` over a dark area or the scrim; never the colour version on a busy image.
- On Cobalt: mono white only.
- Only the p carries colour; the letters are always ink (or Grey 50 on dark).

## Misuse: don't

- Stretch, squash, rotate, slant or flip the logo. The tail always points down and to the left.
- Retype the wordmark in a font (Figtree included) or change the letter spacing.
- Colour the letters, or colour the p anything other than Cobalt 500 (Cobalt 400 on dark). No orange, no purple, no gradient on the p.
- Add outlines, drop shadows, glows, gradients on the wordmark, or 3D effects.
- Fill the counter, put a dot in it, or turn the counter into another shape (a heart, a pin).
- Put the mark inside another shape (a circle badge, a pin, a second speech bubble) except the app-icon square.
- Put the colour logo on mid-tone or busy backgrounds.
- Use a moon, crescent or the v1 moon bubble with the Plansy name.
