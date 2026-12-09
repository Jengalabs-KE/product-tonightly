# Review: pdub, round 2

Reviewer: a fresh session that did not write, fix or review this design before. Model opus, effort high.
Reviewed: only the fix diff `git diff 29c98df1 221117d3 -- design .handover` (README.md, base-map.js, screens-data.js, screens-tiers.js, 12 new and 20 re-shot PNGs, `.handover/pdub-fix1.md`), against round 1 (`.review/pdub-r1.md`), the B2 decision row (`docs/business/08-business-model.md` section 7 on `origin/oracle/pbb1`), plan 19 row U1 and `plan/20-p3-design-inputs.md` on `origin/oracle/pdin3`.

## Round 1 majors

**Major 1 (the free limit took the vote from the 13th person): fixed.**
- Code: `LIM` is now `{ tilly: 10, remind: 15, plusTilly: 60, plusRemind: 40 }`; no `vote` limit is left. A grep for vote, voter, guest, 13th, 12th and "Going or Can" across the folder finds only lines that say everyone votes.
- Shots opened, light and dark: `plan-people-near` ("15 added · Tilly reminds up to 15 on a free plan", Example), `plan-people-limit` ("Faith is the 16th person … joins and votes like everyone else … share the plan link … The plan decides as normal"), `plus-compare` (row "Tilly reminds, people in a plan 15 / 40 / 40"; "Plans, voting, deciding: Yes" on every plan), `plus-upgrade` ("Tilly reminds up to 40 people in a plan") and `me-plus` ("Tilly reminds people in a plan: Up to 15"; "Plans, voting, Explore: Unlimited"). `plans` says 15 people. They agree with each other and with the B2 row (free 15, Plus 40, "anyone past 15 still joins, votes and decides, and the organiser shares the link").
- Every number on these screens sits under an "Example" tag. Journey 5 is now `plans` → `plan-people-near` → `plan-people-limit` ("Let Tilly remind up to 40 with Plus") → `plus-compare` and taps through (check.py). Journey 6 taps through.
- README says the group limit follows option B, that Nilay has not chosen, and lists the three differences left (Tilly asks, Plus Group, Plan pass). Open questions 1 and 2 match.
- Attacks re-run: no screen, journey, README line or comparison row says anyone cannot join, vote or decide; `tilly-limit` still says voting, deciding and inviting use no asks; `activity` has no limit wording beyond "asks are back". One leftover wording issue is finding 6 (low).

**Major 2 (the states matrix pointed at screens that did not show the state): fixed, with minors left (findings 2 to 4).** Every cell was opened:

| Surface | Empty | Stale | Error | Offline | Source off |
| --- | --- | --- | --- | --- | --- |
| Today | `today-empty`: yes | `today-stale`: yes | `today-error`: yes (banner; the failed row is below the fold, round 1 low 14) | Not drawn: reason holds (plan/20 asks "stale lists kept") | `today-paused`: yes (still "Updated 20 min ago", round 1 minor 3, untouched) |
| Trending | `trending-none`: yes (new) | `trending-stale`: yes | `trending-error`: yes (new) | Not drawn: reason holds | `trending-empty`: yes |
| Explore list | `explore-empty`: yes | Not drawn: reason holds (rows and foot show checked dates) | `explore-error`: yes | `explore-offline`: yes | Not drawn: reason holds |
| Map | `explore-map-empty`: yes (new; no OSM credit visible, finding 2) | Not drawn: reason false (finding 3) | Not drawn: reason half true (finding 3) | `explore-map-offline`: yes (new) | Not drawn: reason holds |
| Place page | `place-bare`: yes | `place-stale`: yes | `place-error`: yes (new) | `place-error`: yes | `place-sources`: no (finding 4) |
| Events | `events-empty`: yes | `events-stale`: yes | `events-error`: yes | Not drawn: reason holds | `events-source-off`: yes (new; links leak the paused source, finding 1) |

The six new screens have light and dark shots, are reachable (Karen chip on `trending`, Refresh on `trending-stale`, "See it on the map" on `explore-empty`, map button and Mlima row on `explore-offline`, Tickets chip on `events`) and each has a way out that is not itself (Back, Try again, a second button). Plan/20's "map with no pins" and "offline (map tiles fail: show the list)" are both drawn now. Known and accepted: the empty Karen map is drawn on the Westlands base.

## Findings

Round: 2
Findings: 6
Blockers: 0
Majors: 0
1. [minor] design/prototype-v3-data/screens-data.js:190 `events-source-off` says the ticket seller is paused, but each row (Sundowner set, Night market) opens `event`, which is Benga Thursday from the ticket seller shown live ("Checked today 4pm", KES 1,000, a Tickets button); its "Sources" link opens `sources`, which shows "Ticket and event pages: Daily" (live) and TikTok as the paused one; and the screen is reached by a chip from `events`, where the same seller is live. A paused source is shown live one tap away (same class as round 1 minor 3 and 4, new instance). Fix: point the rows at a venue-site event (or make them not tappable), give `sources` a variant with ticket pages paused for this link, and say in the README that the chip is a demo of the switch, not a filter.
2. [minor] design/prototype-v3-data/screens-data.js:121 On `explore-map-empty` the "© OpenStreetMap contributors" credit is placed at bottom:300px with z-index 11, under the empty-state sheet (z-index 12, which reaches up to about y 357), so neither shot shows any map credit. The README promises the credit on the map and the data plan says credit sources. Fix: move the credit above the sheet's top edge (about bottom:500px) or into the sheet.
3. [minor] design/prototype-v3-data/README.md:80 Two "Not drawn" reasons in the Map row are not true. "Stale: the map shows no times" is false: the pin card (`explore-map-pin`) shows "Open till 1am · Checked 8 Dec", so a stale pin card is a real state that is not drawn. "Error: a failed map is the tiles failing, drawn as `explore-map-offline`" only half holds: that screen says "The map can't load without a connection", so tiles failing while online (plan/20's case) has no words. Fix: draw a stale pin card (amber checked date, no open status) or say it is left out and why; word the `explore-map-offline` note so it covers both no connection and tiles failing.
4. [minor] design/prototype-v3-data/README.md:81 The Place page "Source off" cell names `place-sources`, which shows every source on and one field (Phone) that no source has ever given. It is not a place page with a source switched off (for example Google Maps off, so no rating and its hours gone), which U1 needs because each source can be switched off. Fix: draw `place` with one source paused (the block says so, nothing from it shows) or mark the cell "Not drawn" with the reason.
5. [minor] design/prototype-v3-data/screens-data.js:84 On `explore-offline` and `explore-map-offline` the Mlima row says "Saved at 5:12pm · checked 8 Dec", but tapping it opens `place-error`, which says "The page isn't saved on this phone yet". The saved list and the error contradict each other; the Kona row, saved at the same time, opens its full page. Fix: word the row as list-only ("In the saved list · page not saved"), or open a saved Mlima page and reach `place-error` from a place that is not in the saved list.
6. [low] design/prototype-v3-data/screens-tiers.js:51 Leftover wording from the old group limit: `plus-upgrade` is headed "More Tilly, bigger plans", which says free plans are smaller, though under option B plan size is never limited. Also `plan-people-limit` (screens-tiers.js:20) says "16 people in this plan" behind a sheet that still asks "Add Faith". Fix: "More Tilly, more reminders" (or similar); "15 people in this plan" behind the sheet.
Tests: pass
Verdict: minors only

## Tests run

- `timeout 900 python3 design/prototype-v3-data/check.py` from the repo root, with the preinstalled Chromium. Output as printed:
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
- `shoot.py` was run on a copy of the folder in a scratch directory (not the repo); all 92 new shots were compared pixel by pixel with the committed ones. Every shot the fix changed or added matches exactly (0 differing pixels). The 60 shots the fix did not touch differ only by font rendering (Mac shots against this container's Chromium; `sources` checked side by side). Nothing in the repo's `shots/` was changed.

## What else checks out

- Only `design/prototype-v3-data/**` and `.handover/pdub-fix1.md` changed in the fix; `main` not touched. Commits are by "Jenga Labs" with the part token; no AI credit lines.
- No secrets, no real people's data (made-up names and initials), no poster names, handles or photos of people.
- No payment screen or state; every upgrade tap still ends at `plus-not-open`.
- Dark theme on the six new screens: text and callouts read clearly; the bright lavender and grey art tiles in dark are inherited (round 1 low 14), not new.
- `explore-offline` now shows two saved rows (Mlima, Kona) with no open status, which closes the offline part of round 1 minor 5. Dropping Sauti breaks nothing.
- Round 1 minors and lows 3 to 17: none was made worse by the fix, except that finding 1 above is a new case of minors 3 and 4.
