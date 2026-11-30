# Prototype v2: status

30 Nov 2026. Cloud session on branch `cloud/tonightly-prototype-v2`. Paused at the integrator's request ("push now, do not start new work").

## Where it stands

The Mac agent's work (commit 5a536ea) is the current state. This cloud session read it and the inputs (audit, Brand v2, tokens, decisions), but has not changed any screen yet. The Mac agent left no STATUS note; this note replaces one.

### Done (from the Mac agent, 5a536ea)

- `tokens.css` built from `brand/v2/tokens.json` by `build-tokens.py` (Cobalt, system fonts, Figtree display).
- Kit (`kit.js`): Plansy wordmark, mark and icon loaded from `brand/v2/logo/`; glass tab bar, large titles, nav bar, sheets, inset grouped lists, one photo card, avatar stacks, tags.
- Tab labels in one place (`config.js`): decision #32 set, Brand v2 set and a recommended set.
- Photo stand-ins (`photos.js`): free Unsplash photos, hotlinked, labelled on the page.
- iOS screens (`screens-ios.js`), light and dark, with shots in `shots/`: Tonight home (one hero), Explore, Place, Plan tab, New plan steps 1 to 3 (Simple mode), Plan home, Full Huddle swipe (In, Maybe, Pass), It's on, Booking sheet, Booked, Square up, Activity, Me, Guest link and Guest done.
- Gallery (`index.html`, `gallery.js`): clickable board, player, light and dark toggle. `shoot.py` renders shots (Mac Chrome path).

### Not done yet

1. Android (Material 3) versions: `screens-android.js` is empty. Planned: Today home, Place, Huddle.
2. Screens still missing from the brief: Ask / Tilly, Pitch, Tilly booking chat (with the "send from my WhatsApp" option, GD-18), the night (on the day), Take. `screens-rest.js` and `screens-web.js` are empty.
3. Pages the gallery links to but that do not exist: `README.md` (screen list, tap counts), `PHOTO-DIRECTION.md`, `tabs-compare.html` (both tab sets side by side).
4. Shots were not re-rendered in the cloud: this container's network blocks `images.unsplash.com` and `unpkg.com`. A request to add those two hosts was shown but not answered before the pause. `shoot.py` also needs the Linux Chromium path (`/opt/pw-browsers/chromium`).
5. Premium pass and the Reaper review (D10) wait for the above.

## Next steps (in order)

1. Allow `images.unsplash.com` and `unpkg.com` (or vendor the icon font), switch `shoot.py` to Playwright, re-shoot.
2. Build the missing iOS screens (Ask/Tilly, Pitch, Tilly booking, the night, Take), then three Android screens.
3. Write `tabs-compare.html`, `README.md`, `PHOTO-DIRECTION.md`.
4. Iterate on the shots, then show the founder.

## Open questions for the founder

- **Maybe in the vote.** The brief says the founder kept Maybe on 30 Nov (In / Maybe / Pass). `DECISIONS.md` #38 (GD-16) still says the open vote is In / Pass. The prototype shows In / Maybe / Pass on the full Huddle. Please confirm, and update #38.
- **Tabs.** Decision #32 (Tonight, Explore, Plan, Activity, Me) or Brand v2 (Today, Explore, Plans, Crews, You)? The comparison board is still to be built.
