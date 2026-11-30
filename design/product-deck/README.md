# Plansy product deck

- **Product deck (this folder):** https://claude.ai/artifact/1WrVuDzx2Xa5Kq7nNt9U6y
- **Pitch deck v2:** https://claude.ai/artifact/8xFr5AGWmG4wBe8uHmb8Cp (source in `design/deck/v2/`)

Both links are private until Nilay shares them from the page's Share menu.

30 Nov 2026. A walk through the app for Nilay's note "the product dev with photos and mockups of producers and flows": who it is for, the venues and organisers who make the night (the supply side, read as "producers"), the main screens as phone mock-ups, and each key flow step by step. This folder is the source copy of the published page.

## Slides (16)

1. Cover · 2. Who it is for (four personas) · 3. The supply side: venues, organisers and promoters, hotels, with a live venue WhatsApp booking chat · 4. Five tabs, one job each · 5. Tonight home (numbered callouts, light then dark) · 6. Find: Explore to the place page · 7. Ask and Tilly · 8. Flow 1, the organiser: start a plan in six taps (with the group chat) · 9. Flow 2, a friend: two taps, no app · 10. The full Huddle: In / Maybe / Pass, live · 11. Flow 3, booking: It's on, details, the venue's WhatsApp reply, booked · 12. Flow 4, on the night: Activity and Square up · 13. Flow 5, the morning after: Take and Seen · 14. iPhone, Android and web · 15. Trust rules · 16. What happens next and three open product calls.

Flows play on their own when the slide arrives and stop at the end; click a step to jump, "Play again" to replay. Speaker notes: press **N**.

## Screens used (from `design/prototype-v2`, state of `main` at 93aba0c)

Light: `welcome`, `tonight`, `explore`, `place`, `ask`, `tilly`, `new-plan`, `plan-share`, `plan-home`, `guest`, `guest-done`, `its-on`, `booking`, `booked`, `activity`, `square-up`, `take`, `seen`, `me`, `tonight-android`, `web-home`. Dark: `tonight`. The pitch deck uses `tonight`, `new-plan`, `plan-share`, `guest`, `plan-home`, `its-on`, `booked` (light).
Rendered at 3x with headless Chromium from a scratch copy of the prototype, cut to the screen area (no frame), and put in the deck's own phone frame.

Drawn live in HTML for this deck (not in the prototype): the full Huddle with **In / Maybe / Pass** (the prototype's `huddle` screen still shows In / Pass only, from before Nilay kept Maybe), the group chat with the plan link, and the venue's WhatsApp chat with the booking request (wording from `docs/product/07`).

## Files

| File | What it is |
| --- | --- |
| `index.html` | The slides and their layout (published as the page). |
| `deck.css`, `deck.js` | The shared deck engine (same as `design/deck/v2/`). |
| `assets/` | Photos, screens, stand-in portraits and the white wordmark. |
| `CREDITS.md` | Every photo's source and licence. |

Why an HTML deck and not the Slides type: see `design/deck/v2/README.md`.

## Hand-over (30 Nov 2026, workstream D12)

### What is in each deck

- **Pitch deck v2** (https://claude.ai/artifact/8xFr5AGWmG4wBe8uHmb8Cp, source `design/deck/v2/`): 18 slides. Cobalt brand, Nairobi photography, a plan flow that steps through six real screens, a live Huddle (In / Maybe / Pass votes land, then "It's on" rises), a hub diagram and a flywheel that draw themselves, and every figure from the 30 Nov consumer-income re-run (venues pay nothing, #37). All changes in `docs/business/03-financial-projection.md` section 7 are applied. The old deck (L91odNWY84oMWnQMEBvEWw) is untouched.
- **Product deck** (https://claude.ai/artifact/1WrVuDzx2Xa5Kq7nNt9U6y, this folder): 16 slides. Personas, the supply side ("producers" read as venues, organisers and promoters, hotels), the five tabs, the home screen, and five flows step by step: organiser, friend, booking, on the night, the morning after. Plus the full Huddle, iPhone / Android / web, trust rules and what happens next.
- Both are animated HTML decks, not the Slides type: the Slides type runs no script, so phones could not step through screens and votes could not land; it also shrinks slides on a phone instead of reflowing them. Details in `design/deck/v2/README.md`.

### Review

Three review rounds (decision 144 cap): round 1 found 2 blockers and 7 majors, round 2 found 2 new layout blockers, and round 3 was clean. Fixes covered figures (the $1–4 mark, the week 1–4 venue target, a "20 minutes" claim with no source), phone-width layout, persona photos, Huddle counts, tap positions and logo use.

### What Nilay should look at

1. Open both links on a laptop (use the arrow keys; press N for speaker notes) and on a phone.
2. **Pitch slide 17, the ask.** It shows three paths with "lean to the October 2027 gate" marked as recommended. This is the open founder decision in file 03 section 6.
3. **Photos.** All of them are free-licence stand-ins (Unsplash and Pexels, listed in each `CREDITS.md`), not our venues or users. Swap in a licensed or own Nairobi set before anything public.
4. **Taste check:** the closing slide (a dark half with a photo of friends) and the persona photos.

### Open questions

- **The ask:** which path, lean, leaner base or base (file 03 section 6)? Slide 17 changes once he decides.
- **Tab names:** decision #32, or Today · Explore · Plans · Activity · Me? Both decks show #32.
- **Export:** is a PowerPoint or PDF copy needed for investors? The HTML deck prints from the browser; a Slides-type copy can be made from the same text.
- **For the prototype owner (not changed here):**
  - The `huddle` screen in `design/prototype-v2` still shows In / Pass. The decks draw In / Maybe / Pass live.
  - The It's on screen says "They reply in about 20 min", a claim with no source.
- **Credits:** add photographer names and the portraits' page links before public use. Unsplash's site blocks automated reads, and we did not get round it.
- **STATUS.md:** not updated. This workstream could only write in `design/deck/v2/` and `design/product-deck/`.
