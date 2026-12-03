Status: finished
Model and effort I ran as: opus, high
What I did: Wrote the UI design plan for Explore, Tilly, suggestions, booking and social buzz: design/PLANSY-UI-EXPLORE-2026-12-03.md. Ran on the Mac API lane, branch oracle/tonightly-ui-plan-mac, cut from main. Document only: no code, no installs, no servers.

What is in it:
- Part 1: inventory of 76 screens and states (phone and web) in 7 groups (Explore, cards, "What people are talking about", Tilly anywhere, suggestions, booking, plans with friends), each marked in prototype v2 / built / missing. 11 are missing everywhere; 16 are new designs.
- Part 2: what goes on each screen, the main action, loading, empty, error and offline states, and the prototype v2 look (Cobalt, Jacaranda only for Tilly, Apple text sizes, one filled button, one tag per card, at most 2 reasons). Includes the booking tracker wording for all 24 booking-agent states.
- Part 3: the gaps ranked by what brings people back. First: the apps still use the old kit and tabs (v2 kit merged, imported by no app file).
- Part 4: 28 build rows in the section-3 columns. Proposed Pri block 132 (after the pex block 131); the scribe gives final numbers.
- Part 5: honest-design rules (no fake scarcity, no fake social proof, no hidden opt-outs, no surprise actions); row pui27 makes them tests.

New row ids: pui01, pui02, pui03, pui04, pui05, pui06, pui07, pui08, pui09, pui10, pui11, pui12, pui13, pui14, pui15, pui16, pui17, pui18, pui19, pui20, pui21, pui22, pui23, pui24, pui25, pui26, pui27, pui28. All Tier 4, Kind build or build-plus, Can run on: mac, about 13% of a week's usage in total. pui01, pui02, pui05, pui06 can start now; pui03 waits for pex40, pui07 for pex41, pui12 for pex43. The rows do not repeat pex40 to pex43 or pex48.

Open design questions for Nilay (each with a recommendation in the document's last table):
- Q1 Time switch: all five (Now, Today, Tonight, Weekend, Pick a day, as spec 20) or only Now, Tonight, Weekend? Recommended: all five.
- Q2 Tilly on other screens: nav-bar button (recommended) or a floating button?
- Q3 Name of the buzz page: "What people are talking about" (recommended) / "Talked about" / "Trending in Nairobi".
- Q4 Ship that page before Meta approval, with ticket sites, press, Plansy and posters and a plain note? Recommended: yes.
- Q5 Voice on the web: hide the mic unless speech-to-text runs on the device (recommended), or use the browser's speech service with consent.
- Q6 Thursday weekend push: off by default (recommended) or on.
- Q7 Table holds while the crew decides: only at venues that agreed (recommended) or not at the beta.
- Q8 Good-for chips need a new reason code (goodfor.match) and good-for tags on items: add to spec 20 before pui07 (recommended)?
- Q9 After-save "More like this" tray: on by default with its off switch inside (recommended)?

Files changed: design/PLANSY-UI-EXPLORE-2026-12-03.md (new), .handover/tonightly-ui-plan.md (new)
Wiring files touched: none. Did not touch plan/PLANSY-BUILD-PLAN-2026-12-03.md.
Tests run and result: document only. Checks: 28 table rows starting "| 132."; 28 distinct pui ids; no mention of the assistant's vendor.
Not done: no review round was run on this document (rule 7). The next step is a fresh Opus review of the plan before the rows go into the build plan.
Built-state facts came from reading apps/mobile/src, apps/web/app and the kit packages on main (3 Dec): the apps use the old kit and tabs; BuzzPill/BuzzLine/BuzzSheet exist in both kits but no screen uses them; mobile Ask has voice and posters; web Ask does not call Tilly; mobile booking has no hold.
