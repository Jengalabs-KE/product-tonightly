> **Orchestrator note, 30 Nov 2026, after this status was written:** the founder kept Maybe: the open vote is **In / Maybe / Pass** (decision 17 in force; #38 amended). Ignore any instruction to drop Maybe. Simple mode stays one tap "I'm in".

# Prototype v2: status

## 2 Dec 2026 (Plansy Mac, P4)

- Maybe is back in the full Huddle on iOS and Android (In / Maybe / Pass, decision 17; Jacaranda for Tilly and Maybe). Hint text shortened to one line.
- Re-shot and looked at: huddle, huddle-android, booking, plan-share, plan-options, tabs-compare. The booking sheet scrolls cleanly with GD-18's "How the ask is sent".
- README: GD-18 on the booking sheet.
- Private preview for Nilay (2 Dec): https://claude.ai/artifact/P2vNSPnETGF3QNkzfi5YTu (every screen, light and dark). **Approved by Nilay on 2 Dec** (DECISIONS #41); merged to main. P5 (UI-1 kit) builds from it. Tabs decided the same day: Today · Explore · Plans · Activity · Me (`config.js` TAB_SET 'recommended'); every screen re-shot.
- Feed added the same day (DECISIONS #42): Today now carries Trending in Nairobi (buzz labels), This weekend, From your friends, New this week and Collections (`shots/tonight-feed1..4-*`); new screens `explore-up` and `buzz`. Open for him: tabs (#32 or Today · Explore · Plans · Activity · Me).

## 2 Dec 2026, later: the full screen set (founder: "show all the details, badges etc.")

- 90 screens, each light and dark (was 37). New groups: Discover (14), Group plan (10), Night and more (12), Play and rewards (8), Venue and admin (9). Existing screens deepened: badges, ratings by source, freshness and source lines, place page tabs and actions, Ask labels, plan steps and countdowns, richer Activity, Me and profile.
- `motion.html` (14 live motions with timing and haptics) and `MOTION-AND-PLAY.md` (decision 43).
- Times aligned: the crew picks 8:00pm everywhere; Saffron Yard offers 9:00pm in re-plan.
- Admin queue example no longer uses the vendor source (off, decision 40).
- Known: some long screens keep lower rows below the first view; allergen tiles use emoji stand-ins; V8 and admin X2–X5, X7, X9, X10 exist only in the sidebars.

# 30 Nov 2026 (stopped because the Mac closed)

## Where it stopped

All screens are built and shot in light and dark. The last change (decision #38: In / Pass only, and GD-18 "who sends the booking ask" on the booking sheet) is in the code; `huddle`, `huddle-android`, `booking` and `plan-share` were re-shot but **not yet looked at** after that change. README.md is written but does not yet mention #38 / GD-18.

## Done

- **Cobalt applied.** `tokens.css` is built from `brand/v2/tokens.json` after the brand agent's Cobalt commit (e6d3a07). No hard-coded brand colour; logos load from `brand/v2/logo/`. No "Tonightly" anywhere.
- **Screens (each light + dark, in `shots/`):**
  - iOS core: tonight (+ tonight-scrolled), explore, place, plans, new-plan, plan-options, plan-share, plan-home, huddle (full Huddle, More options), its-on, booking, booked, square-up, activity, me, guest, guest-done.
  - Android: tonight-android, place-android, huddle-android.
  - Rest: welcome, phone, code, tonight-new, ask, tilly, take, seen, profile, settings.
  - Web: web-home, web-place, web-guest (1440); web-home-390, web-place-390 (guest at 390 = core `guest`).
- **Decision #36 Simple mode: done.** New plan (what/when filled from last time + "Let Tilly pick the place"), pick 2 or 3, share, plan home with one-tap picks, It's on with the one Book tap, guest link one tap + optional name. Full Huddle only under "More options". Tap counts are in README.md (organiser 6 with Let Tilly pick, friend 2, guest 2).
- **Decision #38: done in code, not reviewed.** Maybe removed from the full Huddle (iOS and Android) and from the More options text; Jacaranda now only for Tilly. Booking sheet has "How the ask is sent": Tilly sends it (number confirmed by our team by phone) or "Send it from my WhatsApp".
- **Tabs board:** `tabs-compare.html` (+ `shots/tabs-compare.png`) with #32, Brand v2 and a recommended mix (Today · Explore · Plans · Activity · Me). Labels live in one line of `config.js`.
- `PHOTO-DIRECTION.md`, `README.md` (per-screen changes, audit issue status, taps), `shoot.py` (re-shoots everything).

## Open audit issues

2 (real photo set; stand-ins only), 15 (motion and haptics need code), 21 (venue and admin), 22 (landing site), L5 (admin). Partly: 6 (9 Apple text sizes, not 6), 11 (persona not asked anywhere), 13 (16 gutter from tokens). Kits and apps (plan steps 5 to 10) still to follow.

## Next steps, in order

1. Look at `shots/huddle-*`, `huddle-android-*`, `booking-*` after the #38 / GD-18 change; fix anything cut or crowded (the booking sheet is now taller).
2. Update README.md: decision #38 (In / Pass, Jacaranda only for Tilly), GD-18 on the booking sheet, Full Huddle tap count wording; GD-10 note (totals shown after your own pick).
3. `tabs-compare.png`: check the three frames fit side by side after the iframe fix (re-shoot with `python3 design/prototype-v2/shoot.py tabs-compare`).
4. One more look over every dark shot; then commit and push, and report to the founder: commits, screen list, closed/open issues, tabs recommendation, founder questions (tabs, persona, photo set, plansy.app domain placeholder).
