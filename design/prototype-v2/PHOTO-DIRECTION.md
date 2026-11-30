# Plansy photo direction (prototype v2)

30 Nov 2026. How photos look and behave in Plansy. Builds on the Imagery section of `brand/v2/BRAND-V2.md`. The prototype applies these rules to stand-in photos so the founder can judge the direction.

## What a Plansy photo shows

- **Real places at their best hour, with people in them.** Groups mid-moment, hands and tables, the room, food in context. Warm Nairobi afternoons and evenings.
- **One subject per frame.** A table, a dish, a stage, a view.
- **Faces only with consent.** Venue and user photos with recognisable faces need the person's yes (Kenya Data Protection Act 2019).
- **Don't:** stock smiles at the camera, empty rooms, cold blue grading, heavy filters, text or logos baked into the photo, flash-lit food on a white plate.

## Grade

One light, consistent grade so photos from many sources sit together:

- Warm white balance (about +200 K), never orange.
- Saturation +5%, contrast +3%, a touch of warmth in the shadows. Deep shadows, never crushed to black.
- In the prototype this is the CSS filter `--photo-grade: saturate(1.06) contrast(1.03) sepia(.06)` in `styles.css`. In the apps it runs once at upload in the image pipeline, not in the client.

## Scrim (text on photos)

- Text sits on a photo only over the `scrim` token (`color.gradient.scrim` in `brand/v2/tokens.json`): transparent at the top to Grey 950 at 70% at the bottom, over the lower 62% of the photo.
- When nav-bar buttons float over the top of a photo, a second, shorter scrim runs down from the top edge (40% of the height).
- Text on the scrim is white (or 82% white for meta lines) and must reach 4.5:1 over the darkest 40% of the photo. If a photo is too bright, the scrim gets stronger; the text never gets an outline or shadow.

## Crops

| Crop | Where | Notes |
| --- | --- | --- |
| **4:5 portrait** | Shelf cards (Tonight near you), the Huddle card, the Seen feed | The main card shape. Fills the thumb's view on a phone. |
| **3:2 landscape** | Place gallery, It's on and booked passes, web cards, Ask's first result | Rooms, views and tables. |
| **1:1** | List thumbnails (44 to 64 pt), map pins, web shelf | Centre crop; for people, crop to the face. |
| **Full bleed** | Place page top (about 45% of the screen), plan poster, guest link poster, night-mode home hero | Photo runs under the status bar with the top scrim. |

Corners: 16 for cards and photos, 12 for list thumbnails, 24 for the big hero and sheets, none for full bleed. One card style for places and events everywhere.

## "No photo yet"

Most places will have no good photo at first. The fallback is calm, never an illustration:

1. A neutral tile in the `surface-2` colour with a small image icon and the words "No photo yet" (see `ph()` in `kit.js` with no key).
2. When the place has a map position, use a blurred, desaturated map tile of the street instead, with the same words.
3. The card keeps its size, so lists do not jump when photos arrive. A "Add a photo" action appears only on the place page, never on the card.

## Day and night

The home picks photos by the hour: daylight, terraces and brunch before 4pm; lamps, live music and rooftops after. Same grade either way. In dark mode the hero photo is larger and runs to the top edge; the interface steps back and the photo carries the colour.

## Sources in the product

Venue-claimed photos, licensed partners and our users, per `docs/product/08-places-data-plan.md`. Credit the source where the licence asks. Honour takedowns within 24 hours.

## Stand-ins in this prototype

Every photo in `design/prototype-v2/` is a free-licence Unsplash photo, hotlinked (nothing is stored in the repo), and is **not** of the venue or person named on screen. The full list with links is in `photos.js` and at the bottom of `index.html`. Before any public use, replace them with licensed or own photos.
