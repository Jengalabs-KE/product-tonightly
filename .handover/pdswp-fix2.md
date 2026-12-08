Status: finished
Model and effort I ran as: sonnet, medium
What I did: Dropped `dominos_pizza_ke` (with why) in the sweep summary, row A1 and build row `pdatp`.
A1 and `pdatp` now say the check covers the whole class chain (custom_settings, ROBOTSTXT_OBEY, requires_proxy, user_agent, download handlers) and the robots.txt of every host requested.
Files changed: knowledge/research/2026-12-08-source-sweep.md, .handover/pdswp-build.md, .handover/pdswp-fix2.md
Wiring files touched: none
Tests run and result: git diff --check: clean; grep -c -i "class chain" on both files: 1 each
Self-check against the brief:
- Summary (line 11) and A1 no longer list Domino's KE as usable and both name `dominos_pizza_ke` as dropped with why: grep -i domino shows only the dropped mentions.
- `pdatp` names `dominos_pizza_ke` as dropped with why: edited on line 21 of pdswp-build.md.
- A1 and `pdatp` both say "class chain" with the five items and every requested host: grep count 1 in each.
- Brief-gen rows: same rows, one line each, same columns; no pipes added inside cells (diff touches only text within existing cells).
- Hand-over says finished and is pushed.
Known limits: none
What is left or risky: Finding 2 (a browser `user_agent` or USER_AGENT override is not named in the check; `user_agent` is named for the class chain only) and finding 3 (row `pdatp` does not say the allow-list starts empty, who checks it or where it is recorded) are left as minors, as the brief said.

## Founder said
nothing
