Status: finished
Model and effort I ran as: sonnet, medium
Start commit: 64bdaece8c3a7bdd8b6e37c9aa5eb4ab48ced291
What I did: Fixed the three majors of `.review/pv3-r2.md`: "Late night" now asks for location first; food needs are never ticked at first and need `health-consent` at sign-up and at join ("Not now" clears and saves nothing); one pitch rule drawn for the friend (2 of 2, then 1 of 2) and the group of 12 (1 of 1, then 0 of 1, merged).
Files changed: design/prototype-v3/{check.py, app.js, screens-today.js, screens-account.js, screens-plan.js, README.md}, 11 new screens and 15 screens re-shot (30 PNGs), .handover/pv3-fix2.md
Wiring files touched: none

## Tests run and result
- Before any change: `python3 design/prototype-v3/check.py` printed `PASS` (102 screens).
- New checks on the start code (commit "add checks for findings 1, 2, 3 and 10"): `FAIL`, 58 problem lines. Examples:
  - `[check] today: links to a screen with distances before location is allowed` (also today-2, today-3, today-4, today-new, today-reliable, today-back, today-weekend, today-guest, today-empty, today-loading, today-offline, area-switch, social-sources, paste-link, tilly-entry, location-consent, location-consent-now)
  - `[check] taste-needs: a food need is ticked or set before the person ticks it`
  - `[check] join: a food need is ticked or set before the person ticks it`
  - `[check] join: reachable from welcome without passing a health consent, with a food need set`
  - `[check] join: still links to pitch-search, the organiser's screen`
  - `[check] plan-12: still links to pitch-search, the organiser's screen`
  - `[check] screen 'pitch-search-friend' does not exist` / `plan-join-friend` / `pitch-search-12` / `plan-12-after` / `health-consent-join` / `join-needs*`
- After the fix: `python3 design/prototype-v3/check.py` last lines:
  ```
  journey ok to tap: Health facts have their own yes (3 screens)
  113 screens, 226 shots expected, 13 art files used
  PASS
  ```
  All 23 journeys print "ok to tap".
- `python3 design/prototype-v3/shoot.py <15 ids>`: "30 shots for 15 screens". I opened join-needs-declined-dark, plan-12-after-light and join-ticked-light: readable, one filled button each, dark is grey.
- `git diff --name-only 64bdaece...HEAD`: only design/prototype-v3/** and .handover/pv3-fix2.md.
- Part-Token trailer check on every commit: printed nothing.

## Findings
| Finding | Change | Check that proves it |
| --- | --- | --- |
| 1 Late night skips consent | `timeChips` points "Right now" and "Late night" to `location-consent-now` unless the screen is already located | link sweep: no screen but a consent sheet's one "Allow" links to a screen with `· N km` |
| 2 Health facts | Nothing ticked first (`taste-needs`, `join`). Food chips open `health-consent` / `health-consent-join`; Allow goes to `taste-needs-ticked` / `join-needs-ticked`; Not now goes to `taste-needs-declined` / `join-needs-declined` (cleared, "not saved"), and sign-up and join go on. New `join-needs`, `join-ticked` | walk from `welcome` and `activity` with the consent screens blocked: no screen with a food need set is reachable; taps for each link; four new journeys end on `move-done` / `plan-join-friend` |
| 3 Pitch limit | `pitch-search-friend` (2 of 2) to `plan-join-friend` (1 of 2); `pitch-search-12` (1 left) to `plan-12-after` (Leaf Garden merged, pitched by 3, 0 of 1). `join` and `plan-12` no longer link to the organiser's `pitch-search`; the organiser's screens are unchanged | has() on the counts, tap checks, "still links to pitch-search" check, journey "Group of 12" ends on `plan-12-after` |
| 10 (only for these three) | `has()` reads the top layer only (text after the dim layer); new required journeys must END on their end screen; link and health walks added | all green; nothing turned red |

## Self-check against the brief
- No tap reaches a screen with distances before location is allowed: link sweep passes (Late night included).
- No food need ticked or set before the person ticks it: `taste-needs`, `join`, `join-needs` and both declined screens pass.
- Sign-up and join with a food need pass the consent: the walk finds no path around `health-consent` / `health-consent-join`.
- After Not now: declined screens show none ticked, say "not saved", and Done goes to `move-done` / `join`.
- Friend 2 left then 1 of 2; group of 12 says 1 each, 1 left, lands on `plan-12-after` with 0 left: has() lines pass.
- Organiser's group-of-6 pitch screens and guest pitch screens: the old finding 4 lines still pass, unchanged.
- New checks failed on the start code and pass now: both outputs above.
- Light and dark shots for every new and changed screen; check.py counts 226 shots.

## Known limits
- Older required journeys still accept their end screen anywhere in the list (`last in seq`): tightening turns three unrelated journeys red (Leave a Take, Full vote: a friend, rejected too). Left as is.
- The rest of finding 10 (the 10-screen distance list) is replaced by the link sweep only; other findings from 4 to 9 and 11 stay open. Nothing sat on a line I changed.
- Chips do not toggle: one ticked state (Halal) and one declined state are drawn. Spend and travel rows at join open the same three taps. "Can't travel to" still shows Karen as on by default (not a health fact; not asked about).
- The friend still uses Amani's pitch in the plan list (round 1 finding 11).
- `location-consent`'s Allow still goes to `today` (area only), as before.

## What is left or risky
The prototype's private page needs republishing (not done here).

## Founder said
nothing
