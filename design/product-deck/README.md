# Plansy product deck

- **Product deck (this folder):** https://claude.ai/artifact/1WrVuDzx2Xa5Kq7nNt9U6y
- **Pitch deck v2:** https://claude.ai/artifact/8xFr5AGWmG4wBe8uHmb8Cp (source in `design/deck/v2/`)

Both links are private until Nilay shares them from the page's Share menu.

30 Nov 2026. A walk through the app for Nilay's note "the product dev with photos and mockups of producers and flows": who it is for, the venues and organisers who make the night (the supply side, read as "producers"), the main screens as phone mock-ups, and each key flow step by step. This folder is the source copy of the published page.

## Slides (16)

1. Cover · 2. Who it is for (four personas) · 3. The supply side: venues, organisers and promoters, hotels, with a live venue WhatsApp booking chat · 4. Five tabs, one job each · 5. Tonight home (numbered callouts, light then dark) · 6. Find: Explore to the place page · 7. Ask and Tilly · 8. Flow 1, the organiser: start a plan in six taps (with the group chat) · 9. Flow 2, a friend: two taps, no app · 10. The full Huddle: In / Maybe / Pass, live · 11. Flow 3, booking: It's on, details, the venue's WhatsApp reply, booked · 12. Flow 4, on the night: Activity and Square up · 13. Flow 5, the morning after: Take and Seen · 14. iPhone, Android and web · 15. Trust rules · 16. What happens next and three open product calls.

Flows play on their own when the slide arrives and stop at the end; click a step to jump, "Play again" to replay. Speaker notes: press **N**.

## Screens used (from `design/prototype-v2`, state of `main` at 93aba0c)

Light: `welcome`, `tonight`, `explore`, `place`, `ask`, `tilly`, `new-plan`, `plan-share`, `plan-home`, `guest`, `guest-done`, `its-on`, `booking`, `booked`, `activity`, `square-up`, `take`, `seen`, `me`, `tonight-android`, `web-home`. Dark: `tonight`.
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
