Status: finished
Model and effort I ran as: opus, high (Mac seat mac-plansy-a; the cloud part `build` was cancelled while pv3 was missing)
What I did: built `design/prototype-v3-data/`, a clickable phone board in prototype v3's style: 29 U1 screens (Today,
trending feed, Explore by area, map, place page full, bare and stale with checked dates and sources, events for 14 days,
empty, stale, error, offline, low-data and source-off states) and 11 B2 screens (Tilly and group limits, comparison,
upgrade, "Payment is not open yet"). README with screen table, state matrix, journeys, choices, open questions, B3 section.
Files changed: design/prototype-v3-data/** (new: README.md, index.html, app.js, kit.js, base-map.js, screens-data.js,
screens-tiers.js, styles.css, tokens.css, build-tokens.py, bundle.py, shoot.py, check.py, art/ (10 files), shots/ (80 png)),
.handover/pdub-buildm.md
Wiring files touched: none
Tests run and result (all under the Mac heavy lock):
- `python3 design/prototype-v3-data/shoot.py`: 80 shots for 40 screens
- `python3 design/prototype-v3-data/check.py`: PASS (40 screens, 80 shots, 10 art files used; all 6 journeys tap through)
- `git diff --name-only origin/oracle/pdub...HEAD`: only design/prototype-v3-data/** and this hand-over
Self-check against the brief:
- Each U1 item has screens: README table (today, explore, explore-area, explore-map(-pin), place*, events, event,
  trending*, place-sources for "checked on").
- Empty, stale and error states for each: README "states per surface" matrix.
- Place page with all data credited (`place`, `place-2`, `place-photos`, `place-sources`) and with photos, ratings,
  menus and prices missing (`place-bare`).
- Limits and the upgrade screen drawn, labelled Example, take no money: journeys 4 to 6 end at `plus-not-open`.
- B3 marked for a Fable pass, not designed: README "B3: waits for a Fable pass"; no payment screen on the board.
- Light and dark shot for every screen: shoot.py then check.py PASS.
- Made-up data only, nothing outside the folder: check.py banned-word scan and the diff above.
Known limits: real photos are stand-in drawn art with text credits; no Swahili or Sheng copy; search, Takes, plan page and
sign-up are not redrawn (v3 has them); not published as a private page from this seat (the board can be bundled with
bundle.py). Placeholder numbers (10 asks, 12 voters free; 60 and 30 Plus) are my examples pending pbb1's decision row.
What is left or risky: the group limit counts voters, not members (my choice, so joining is never blocked); Nilay to
confirm (README open question 2). shoot.py and check.py were run on the Mac with Google Chrome.
Default applied without asking: worked from oracle/pv3 (finished, collected) and plan/20 on oracle/pdin3, read only.

## Founder said
nothing
