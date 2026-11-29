# Tonightly logo

## The idea: the moon bubble

A chat bubble whose lit edge is a crescent moon, and the crescent is a smile.

- **Bubble:** friends talking it over: the suggest-and-vote heart of the app.
- **Moon:** it's about tonight.
- **Smile:** the night worked out. Tonight, sorted.

It is one simple shape (a disc with a tail, lit from below), so it reads at 29px on a home screen and is ownable: it avoids the generic pin, fork-and-knife, cocktail glass and plain moon used by food and nightlife apps, including apps called "Tonight".

## Concepts explored

| File | Concept | Why not chosen |
| --- | --- | --- |
| `concept-1-moon-smile.svg` | Crescent moon as a smile | Strong and simple, but only says "night". No social signal. Became the base of the final mark. |
| `concept-2-yes-bubble.svg` | Chat bubble with a tick (the vote) | Clear, but looks like any chat or to-do app. No night. |
| `concept-3-tonight-dot.svg` | Friends (dots) orbiting one glowing plan | Nice story, but reads as "science/atom" and loses detail small. |
| `concept-4-moonrise-pin.svg` | Map pin with a rising moon | Pins are the most common symbol in the category. |
| `concept-5-moon-bubble.svg` | **Moon bubble (chosen)** | Joins concept 1 and 2: night + talk + smile in one shape. |

## Wordmark

Custom monoline lettering, lowercase, drawn on a 12-unit round stroke with round ends (no font needed, renders the same everywhere). Single-storey g and a hooked y share one descender curve. The dot of the i is the only colour: Glow on light, Glow 300 on dark: a small moon over the name.

## Files

| File | Use |
| --- | --- |
| `tonightly-wordmark.svg` | Main lockup (mark + wordmark) on light backgrounds |
| `tonightly-wordmark-dark.svg` | Main lockup on dark backgrounds (`#1C1A21`, Night) |
| `tonightly-wordmark-mono.svg` / `-mono-white.svg` | One colour: print, stamps, embossing, photos |
| `tonightly-logotype.svg` | Wordmark alone, where the mark is already on screen |
| `tonightly-mark.svg` / `-mark-dark.svg` | Symbol only, light / dark backgrounds |
| `tonightly-mark-mono.svg` / `-mark-mono-white.svg` | Symbol in one colour |
| `tonightly-icon.svg` | App icon master: 1024 x 1024 full-bleed square. App Store and Play apply the corner mask; do not pre-round. Artwork sits inside the central 820px safe area (Android adaptive icon safe circle). |
| `tonightly-icon-rounded.svg` | The icon with rounded corners, for web, decks and mock-ups only |

Export PNGs from these SVGs at build time (e.g. 1024, 512, 192, 180, 48) rather than storing them.

## Clear space

Keep clear space on every side equal to **the height of the mark's tail** (about a quarter of the mark's height, or the x-height of the wordmark). Nothing (text, edges, other logos) enters that zone.

## Minimum size

- Lockup: 96px wide on screen, 25mm in print.
- Mark alone: 16px (favicon). Below 24px drop the faint disc and use the mono mark if it looks muddy.
- App icon: tested at 29px; reads fine.

## Colour use

- On Paper / white: `tonightly-wordmark.svg`.
- On dark grey or Night: `tonightly-wordmark-dark.svg`.
- On photos: mono white over a darkened area; never the colour version on a busy image.
- The crescent is always the Moon gradient (Glow 200 → `#FF7A45`) or one flat colour in mono. Never another gradient.

## Misuse: don't

- Stretch, squash, rotate or flip the mark (the tail stays bottom-left, the crescent stays at the bottom).
- Retype the wordmark in a font, or change letter spacing.
- Recolour the wordmark letters (only the i-dot carries colour).
- Put the colour lockup on mid-tone or busy backgrounds without contrast.
- Add outlines, drop shadows, glows or 3D effects to the logo.
- Turn the crescent into a star-and-crescent or add stars around it.
- Put the mark inside another shape (circle badge, pin) except the app-icon square.
- Use concepts 1–4 anywhere; they are records only.
