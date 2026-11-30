# Plansy pitch deck, version 2

- **Pitch deck v2 (this folder):** https://claude.ai/artifact/8xFr5AGWmG4wBe8uHmb8Cp
- **Product deck:** https://claude.ai/artifact/1WrVuDzx2Xa5Kq7nNt9U6y (source in `design/product-deck/`)
- Old deck, kept as it was: https://claude.ai/artifact/L91odNWY84oMWnQMEBvEWw (source in `design/deck/project/`)

Both links are private until Nilay shares them from the page's Share menu.

30 Nov 2026. A rebuild of the 17-slide deck for Nilay's note: "recreate the slide and the product dev with photos and mockups of producers and flows make it smooth with animation of the illustration". This folder is the source copy of the published page, so the artifact is never the only copy.

## What changed from the old deck

- **Brand v2:** Cobalt blue, Jacaranda only for Tilly and Maybe, cool greys, Figtree for display and the system font for everything else (`brand/v2/`). No "Tonightly", no moon, no orange.
- **Photography first:** a Nairobi skyline at dusk on the cover, friends at the table at the close, real-looking rooms and food in between. All free-licence stand-ins (`CREDITS.md`).
- **The app shown, not described:** phone mock-ups built from the prototype v2 screens, a plan flow that steps through six screens, and a live Huddle where In, Maybe and Pass votes land and "It's on" rises.
- **Figures re-run:** consumer income only (decision #37: venues pay nothing). Every change listed in `docs/business/03-financial-projection.md` section 7 is in: model, market (KES 43M), financials (base case profitable every month from Aug 2029, deepest cash KES 39.6M), ask, closing (KES 123M), roadmap and go-to-market wording. Plus Group (#19), promoted placements from Dec 2027 (#20), open-source models (#33), In / Maybe / Pass (#17, #38), discovery at about $50 a month a city on the cheap path.

## Slides (18)

1. Cover: Everyone's in. · 2. The problem (a group chat that never decides) · 3. Why now · 4. The product (Find, Agree, Book, Go, Remember) · 5. How a plan works (six-screen flow) · 6. Deciding together (live Huddle: In / Maybe / Pass) · 7. Tilly (chat that ends in a booking; what Tilly does alone and what needs your tap) · 8. The hub (diagram that draws itself) · 9. The data flywheel · 10. What we cover · 11. Market · 12. Business model · 13. Defensibility · 14. Go-to-market · 15. Roadmap · 16. Financials · 17. The ask · 18. Closing.

Speaker notes for every slide: press **N**. Arrow keys, Page Up/Down and Space move between slides; a link like `#s16` opens one slide.

## The ask (slide 17) depends on an open founder decision

File 03 section 6 asks Nilay to choose: stay lean to the October 2027 gate (KES 1.5M, KES 2.2M with buffer, recommended), base case with a leaner team (KES 24.5M, KES 37M with buffer), or base case as planned (KES 39.6M, KES 59M with buffer). The slide shows all three with the lean path marked as recommended. Change it once he decides.

## Why an animated HTML deck, not the Slides type

The first choice was the Slides artifact type (as the old deck). It cannot do what this brief needs: it runs no script, so a flow cannot step through screens inside a phone or replay on demand, votes cannot land in sequence and update counts, and a path cannot travel along a drawn line; its motion is limited to a few CSS properties (no SVG line drawing); and on a phone it shrinks the 16:9 slide instead of reflowing it. So this is a plain HTML deck: a 1600 x 900 canvas scaled to the window on a laptop, and one readable column per slide on a phone. Motion honours Reduce Motion (everything shows in its final state; flows wait for a tap). The trade-off: no one-click PowerPoint or PDF export. Print from the browser, or ask for a Slides-type copy if a file is needed.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The slides and their layout (published as the page). |
| `deck.css`, `deck.js` | The shared deck engine: tokens, scaling, navigation, speaker notes, staged motion, phone flows. Same files in `design/product-deck/`. |
| `assets/photos/` | Free-licence photos, resized to 1600 px. |
| `assets/screens/` | Prototype v2 screens rendered at 3x from `design/prototype-v2` (state of `main` at 93aba0c): `tonight`, `new-plan`, `plan-share`, `guest`, `plan-home`, `its-on`, `booked` (light). |
| `assets/people/` | Stand-in portraits for the made-up people (Amani, Wanjiru, Brian, Kamau, Achieng), the same ones the prototype uses. |
| `assets/logo/` | The white wordmark from `brand/v2/logo/`. |
| `CREDITS.md` | Every photo's source and licence. |

## To edit and republish

Open `index.html` in a browser to preview (needs internet for Figtree). Edit, then publish `index.html` to the same artifact URL with the other files as supporting files (published paths are the same as the paths in this folder).
