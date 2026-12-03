# Premium push: designer groups G1–G7 (2 Dec 2026)

Founder, 2 Dec, word for word: "ask the plansy app to create cloud session for the app to not look like ai slop and be completed fully in the prototype, feel premium and seems like a fully spent app that cost millions; audit and do designer sessions and fixes till passes".

## How every group works

- Repo `Jengalabs-KE/product-tonightly`, folder `design/prototype-v2/`. Pull `main` first: it carries the kit v3 (G0: `kit.js`, `styles.css`, `tokens.css`, `KIT.md`) and the round 1 audits in `design/audit/2026-12-02-premium/`.
- **Own only your files** (table below). Do not edit `kit.js`, `styles.css`, `tokens.css`, `index.html`, `gallery.js`, `shoot.py` or another group's files. If the kit lacks something, build it inside your file with a note "KIT REQUEST:" in your hand-over; the Mac adds it to the kit.
- **Fix round:** Opus designer, with the `impeccable` skill. Apply every blocker and major in your audit section, the cheap minors, and migrate local copies to kit components (`KIT.md` migration table). Then make the group complete:
  - **anti AI slop:** no emoji as icons, no generic gradients, not everything centred, not the same card everywhere, no filler copy;
  - **completeness:** every flow finishes with no dead ends, and each main screen has empty, loading and error states;
  - **premium craft:** type scale, spacing rhythm, imagery, micro-interactions and haptic cues;
  - **phone first.**
- **Check:** `python3 design/prototype-v2/shoot.py <your ids>`; look at every shot, light and dark.
- **Review round:** a fresh Opus reviewer (never the designer) scores each screen against a 9/10 bar (a top-tier consumer app) and lists blockers, majors and minors in `design/audit/2026-12-02-premium/G<n>-r<round>.md`. Loop fix → review until no blocker, no major and every screen at 9 or above, cap 3 rounds.
- **Rules:** nothing paid (decision 40), no GitHub Actions (rule 11), no personal data, never mention Claude or the AI vendor in files, commits or branch names (decision 146). Product rules: only In is shown by name (Maybe, Pass, Can't as counts); push caps #11; buzz from real counts only; Jacaranda only for Tilly and Maybe.
- **Hand-over:** push your branch (`cloud/tonightly-g<n>-premium`); the Mac merges into `main` after the passing review and refreshes the preview.

## Groups

| Group | Screens | Files owned | Audit to start from | Round 1 score |
| --- | --- | --- | --- | --- |
| G1 Core app | Today and its feed, Explore, explore-up, buzz, place, Plans, new plan, pick options, share, plan home, huddle, It's on, booking, booked, Square up, Activity, Me | `screens-ios.js` | `01-core-rest-android-web.md` (core part) | 6.8 |
| G2 Onboarding, profile, Android, web | welcome, phone, code, tonight-new, Ask, Tilly, Take, Seen, profile, settings; Android; web 1440 and 390 (web home gets the Today feed) | `screens-rest.js`, `screens-android.js`, `screens-web.js` | `01-core-rest-android-web.md` (rest, Android, web parts) | 6.8 |
| G3 Discover | persona → recast as optional "Tune Tilly" (no step counter), allergies (drawn icons, no emoji), diet, taste, location permission, search, filters, collection, weekend, Right Now, menu, reviews, event, saves | `screens-discover.js`, `styles-discover.css` | `02-discover.md` | 6.3 |
| G4 Group plan | invite, availability, private needs, suggest (1 suggestion per person, spec 04), vote list (In by name only; add Can't make it), deciding (no confetti, under 2 s, right tie rule), booking tracker, re-plan, crews, plan chat | `screens-plan.js`, `styles-plan.css` | `03-plan-and-game.md` (plan part) | 6.3 |
| G5 Night and parties | night, running late, home safe, Take by voice (one rating control with `take`), party new (cover photo), party host, party guest (kit field, phone field), submit event, report (safety first), privacy (no internal codes), notification settings, WhatsApp | `screens-night.js`, `styles-night.css` | `04-night.md` | 6.9 |
| G6 Play and rewards | streak, Stamp earned, challenges, crew board (no shaming: podium of 3, others unranked, only your own arrow), drop, reactions, live feed, level; motion board | `screens-game.js`, `styles-game.css`, `motion.html`, `MOTION-AND-PLAY.md` | `03-plan-and-game.md` (play part) | 6.3 |
| G7 Venue and admin (web) | venue claim (consent unticked), listing, menu and allergens (counts agree everywhere), bookings, reviews, admin queue, takedowns (finish only when all steps done), bookings desk (holds with 15-min alarm), sources (purge behind role, reason, confirm); add V8 Remove or correct | `screens-ops.js`, `styles-ops.css` | `05-venue-and-admin.md` | 6.7 |
