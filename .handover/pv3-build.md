Status: finished
Model and effort I ran as: opus, medium
What I did: built prototype v3 in design/prototype-v3/: 85 screens in light and dark (170 shots at 390 by 844) for rows 3.1 Today, 3.2 Explore, 3.3 the plan page, 3.6 sign-up and no-account mode, 3.7 light, dark and the Nairobi art set, and 3.8 Takes, with entry points only for 3.4 and 3.5.
Also: index.html board, ?screen=<id>&theme=dark and #id--theme links, generated tokens.css, shoot.py, check.py, bundle.py, 13 original SVG art files, and a README.
Private page for Nilay: artifact page FPqi2PTecBQspLU2EtfPMb (full link in the session's closing report; the vendor's domain stays out of repo files, decision 146).
Files changed: .handover/pv3-build.md; design/prototype-v3/ (README.md, index.html, app.js, kit.js, styles.css, tokens.css, build-tokens.py, screens-kit.js, screens-today.js, screens-explore.js, screens-plan.js, screens-account.js, screens-takes.js, shoot.py, check.py, bundle.py, art/*.svg (13), shots/*.png (170))
Wiring files touched: none
Tests run and result:
- python3 design/prototype-v3/shoot.py: pass (all 170 shots written; vote-list re-shot last: "2 shots for 1 screens")
- python3 design/prototype-v3/check.py: pass. Output: 8 lines "journey ok to tap" (first open no account, sign-up, Explore to Add to plan, Simply decide with a no, full vote organiser, full vote friend, guest join, leave a Take), then "85 screens, 170 shots expected, 13 art files used", "PASS"
- git diff --name-only origin/oracle/pv3...HEAD: pass; only design/prototype-v3/ files and .handover/pv3-build.md
- Part-Token check: printed nothing
Self-check against the brief:
- Rows 3.1, 3.2, 3.3, 3.6, 3.7, 3.8 drawn: README screen table lists every screen by row (85).
- F4, F5, F6, F7, F10, F12, F13, F16, F18, F20, F22: README "Nilay's points, mapped" names the screens for each.
- T22 to T38 and T50: each screen's F and T column in the README; T39 is not drawn (named under known limits).
- Light and dark on every screen: check.py fails on any missing shot; it passed with 170.
- Journeys tap through: check.py walks each journey step by step; all 8 ok.
- No dead ends or unknown links: check.py rule; passed.
- Required tooling (board, ?screen=&theme=, tokens.css generated, shoot.py at 390x844, check.py): all present and run above.
- README holds how to open, screen table, journeys with taps, choices made, open questions with safe defaults, known limits, research notes with sources: yes, one section each.
- Rows 3.4 and 3.5 entry points only: why-won, vote-ended, decided, tilly-entry, book-tilly.
- Only allowed paths changed: git diff test above.
- No banned names in files: check.py rule; passed.
Known limits:
- The P3 inputs file (plan/20-p3-design-inputs.md) is not on main; I read it from origin/oracle/pdin3.
- P0's review (0.5) is not in the repo, so Takes were designed from F22, T26 and T31.
- T39 vote hiding, T40 bill split, T33 WhatsApp card, collections progress, follows, menu tab, group chat and occasion columns are not drawn.
- Phone only; no web or Android screens. Taps are shallow; some back buttons go to a fixed screen. Text fields do not type.
- Logo on welcome is a stand-in tile. Shots use Inter (no SF on the server). The map is drawn, not tiles.
- All people, places, prices and numbers are made up.
What is left or risky:
- Brand tokens need a change if Nilay agrees (README open question 1): add the art palette (lamp amber inside art only) and widen Brand v2's "illustration is an accent only" rule. brand/ is read only for this part, so I did not change it.
- Nine open questions for Nilay, each with a safe default, are in the README.
- The private page opens only for the account that made it until it is shared from its Share menu.

## Founder said
nothing
