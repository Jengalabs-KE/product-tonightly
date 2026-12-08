Status: finished
Model and effort I ran as: sonnet, medium
What I did: Group limit redrawn as option B (Tilly reminds 15 free / 40 Plus; the 16th person still joins and votes). Drew six missing states (trending error, trending empty, place error, map no pins, map offline, events source off) and rewrote the states matrix so every cell names an opened screen or says "Not drawn: why".
Files changed: design/prototype-v3-data/{README.md, base-map.js, screens-data.js, screens-tiers.js} and 12 new + 20 re-shot PNGs in shots/; .handover/pdub-fix1.md
Wiring files touched: none
Tests run and result:
- `timeout 900 python3 design/prototype-v3-data/check.py`: pass. Output as printed:
```
journey ok to tap: Today to a trending place and its sources (5 screens)
journey ok to tap: Explore by area to the map to a place (5 screens)
journey ok to tap: What’s on: the events list to a place (4 screens)
journey ok to tap: Tilly limit to the end of the upgrade (5 screens)
journey ok to tap: Group-size limit (joining is never blocked) (4 screens)
journey ok to tap: Settings to the plan comparison (5 screens)
46 screens, 92 shots expected, 10 art files used
PASS
```
- `git diff --name-only origin/oracle/pdub...HEAD`: only design/prototype-v3-data/** and .handover/pdub-fix1.md (checked with a grep that prints nothing for other paths).
- Part-Token check on every commit since the base: printed nothing.

Matrix cells opened (shot opened, light and/or dark; what it shows):
- Today / empty: `today-empty` (Karen 7am, empty rows hidden, card to Kilimani). Stale: `today-stale` (amber "4 hours ago"). Error: `today-error` (banner, failed row). Offline: Not drawn (same pattern as explore-offline). Source off: `today-paused` (trends row says paused).
- Trending / empty: `trending-none` (Karen chip, "Nothing trending in Karen", no source paused). Stale: `trending-stale`. Error: `trending-error` (new, "Trending didn't load", Try again). Offline: Not drawn. Source off: `trending-empty` (TikTok paused, Instagram rows only).
- Explore list / empty: `explore-empty`. Stale: Not drawn (stale place is `place-stale`). Error: `explore-error`. Offline: `explore-offline` (saved list, no open status; also `low-data`). Source off: Not drawn (no source blocks; missing facts on `place-sources`).
- Map / empty: `explore-map-empty` (new, no pins). Stale: Not drawn (no times). Error: Not drawn (a failed map is tiles failing = `explore-map-offline`). Offline: `explore-map-offline` (new, list shown instead). Source off: Not drawn.
- Place page / empty: `place-bare`. Stale: `place-stale`. Error: `place-error` (new). Offline: `place-error` (says page not saved on the phone). Source off: `place-sources` ("Phone: No source has it yet").
- Events / empty: `events-empty`. Stale: `events-stale`. Error: `events-error`. Offline: Not drawn (works like explore-offline). Source off: `events-source-off` (new, Tickets chip, ticket seller paused, free venue-site events only).

Self-check against the brief:
- No screen says anyone cannot vote: the grep for vote and LIM. leaves only the code comment, the two d lines and README lines that say everyone votes (each hit read).
- `plan-people-near`: "15 added · Tilly reminds up to 15 on a free plan"; `plan-people-limit`: "Faith is the 16th person", joins and votes, organiser shares link. Both shots opened (light near, dark limit).
- `plus-compare` row "Tilly reminds, people in a plan 15 / 40 / 40", `plus-upgrade` "Tilly reminds up to 40 people in a plan", `me-plus` "Up to 15": all Example-marked; no "people who vote" row. plus-compare shot opened. plus-upgrade and me-plus re-shot but I read the code, not the shot.
- README: group limit follows option B, Nilay has not chosen, three differences listed (Tilly asks, Plus Group, Plan pass).
- Journeys 5 and 6 tap through: check.py output above.
- Six new screens each have light and dark shots (check.py PASS). I opened trending-error (light), trending-none (dark), explore-map-empty (light), explore-map-offline (dark), place-error (light), events-source-off (light, dark). The other half of each pair was not opened.
- `explore-offline` map button now goes to `explore-map-offline` (grep above shows `go: 'explore-map-offline'`). Tap order: explore-offline map button -> explore-map-offline -> Try again -> explore-map.
- Matrix table above.

Findings closed on the same lines: 7 (count adds up: 15 then 16th), and the "open now" part of 5 only on the offline rows (offline rows no longer say open now). Not touched: findings 3, 4, 6, 8 to 17.
Known limits:
- `explore-map-empty` is drawn on the Westlands base map with "Karen" in the text only (the drawn map has no Karen view).
- The six new screens are reached by new small taps: Karen chip on `trending`, Refresh on `trending-stale`, "See it on the map" on `explore-empty`, map button on `explore-offline`, Mlima row on `explore-offline`, Tickets chip on `events`. The Tickets chip is a filter story, not a separate source switch.
- `explore-offline` and the saved rows now show two places, not three (Sauti dropped).
- The Plus Group column and the Tilly asks figures still differ from option B (listed in the README, not redrawn).
- I ran `sed -i 's/^//'` once on app.js by mistake (no-op, app.js is unchanged in git). Other shots were re-shot with this container's Chromium, so some unchanged-text pixels differ from the Mac shots.
What is left or risky: the review's minors (3 to 17) remain; round 2 should look for them.

## Founder said
nothing
