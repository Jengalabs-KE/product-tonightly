# Plansy product book (PDF)

## Version 3 (4 Dec 2026, night): product and pitch book

`Plansy-Product-Book-v3.pdf` (49 pages, source `plansy-v3.html`). The current version. Changes from version 2:

- Screens are frameless: each phone screen is cropped to the display only (no device frame, no black edge), with rounded corners and a soft shadow. Frameless crops live in `img/s/`.
- A one-page pitch summary after the contents.
- Groups and WhatsApp now come second, right after the problem. They include new pages: your groups (all crews with Plan, Send link and Same again), three ways to make a group, Together mode (QR code and 6-letter code, friends join with a first name and no app), and one link that opens the app if it's installed and the web if not, with its status.
- A competition page with what is hard to copy.

Screens tagged PROPOSED (the crews list, Together and the friend's join page) are new designs drawn in HTML for this book; they are not yet in Prototype v2. The app-or-web link is designed but needs the domain (decision 25) and the Apple developer account, and has not yet been tested from inside WhatsApp.

## Version 2 (4 Dec 2026, evening): the complete book

`Plansy-Product-Book-v2.pdf` (45 pages, source `plansy-v2.html`). Apple-style layout (Inter and Inter Tight). Adds a full Plans and WhatsApp section: how quickly a crew decides (3 taps for an existing crew, 4 steps for a new plan, 1 tap per friend, 0 installs), existing crew versus new group, the WhatsApp flow step by step, Tilly in a 1:1 WhatsApp chat, Simple mode versus the Huddle, the clock for a plan made at 4pm for 8pm (timers from `plan/12`), booking and changes. Also every feature area with Prototype v2 screens: onboarding, needs, Today, Explore, places, Tilly, crews, the night, Takes, play, parties, privacy, devices, the ops console and the venue side.

Images: Prototype v2 screens re-rendered at 3x from `design/prototype-v2/index.html?screen=<id>&theme=light&shoot=1`, cropped to the phone frame and saved as JPEG into `img/j/`; other images as for version 1.

## Version 1

4 Dec 2026. A 23-page landscape PDF for Nilay: the space, the problem, how Plansy solves it, the app screen by screen (five tabs, five flows), Tilly, the data engine and crawlers, every source and its status, freshness and trust, AI cost, the tech stack, the venue side, the business case and the roadmap.

- `Plansy-Product-Book.pdf`: the document.
- `plansy.html`: its source. It reads images from an `img/` folder next to it, copied from `design/product-deck/assets/`, `design/deck/v2/assets/photos/`, `brand/v2/logo/`, `apps/mobile/src/features/*/dev/shots/light/`, `docs/design/fix-2026-12-04/pdes03/after/` and `apps/web/app/(venue)/_e2e/shots/`. Rendered with headless Chromium at 1280 x 720 px per page.

Phone screens are Prototype v2 unless marked "LIVE BUILD" (captured from the working app). Names, venues and people are made up; photos are free-licence stand-ins (`design/product-deck/CREDITS.md`). Figures come from `docs/business/` (re-run of 30 Nov, consumer income only), `plan/PLANSY-BUILD-PLAN-2026-12-03.md` and `DECISIONS.md`.
