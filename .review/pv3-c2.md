# Targeted check: prototype v3, check 2

Reviewer: a fresh session that did not build, fix or review this prototype. Model opus, effort high. 9 Dec 2026.
Checked: the fix `64bdaece..2d160240` on `oracle/pv3` (shots left out), `.handover/pv3-fix2.md`, findings 1, 2, 3 and 10 of `.review/pv3-r2.md`.

Check: 2
Fixed: 3 of the 3 majors
Still open: 0
Tests: pass

1. [minor] screens-plan.js:189 `pitch-search-12` The Leaf Garden card shows a plain "Pitch" button with no "Already pitched by 2" tag, but `plan-12` says Leaf Garden is "Pitched by 2". The person cannot see that their pitch will merge until after. Fix: tag the card "Pitched by 2 · yours merges in" and keep the Pitch button.
2. [minor] screens-plan.js:189 and :309 `pitch-search-12` shows Mlima Rooftop at 92% (`P.mlima.m`), `plan-12` and `plan-12-after` show 90% (typed in by hand). Fix: use `P.mlima.m` on the plan too.
3. [low] screens-plan.js:306 `plan-12-after` back goes to `plan-12` ("1 of 1 pitch left"), and `pitch-search-friend` back goes to `join` ("Not set") even after Halal was allowed. Back shows an older state. Fix: point back to `plans`, or accept it as a drawn-states limit.

## The three majors

1. **Location: fixed.** `timeChips` (screens-today.js:3) sends "Right now" and "Late night" to `location-consent-now` unless the screen is drawn after consent. Clicked in headless Chromium from `today`, `today-back`, `today-guest`, `today-weekend`, `today-2` and `today-new`: both chips open the consent sheet every time; "Not now" goes back to `today`. My own sweep of all 113 screens' visible text for a distance (km, "min walk", "m away"): only `today-late` shows one (and `kit`, whose "Under 2 km" is a filter chip, not a distance). The only link into `today-late` is "Allow while using Plansy" on `location-consent-now`. No Explore, search or place screen shows a distance.
2. **Health facts: fixed.** Nothing is ticked on `taste-needs`, `join-needs` or the declined screens; `join` shows "Food needs: Not set". Clicked: sign-up Halal → `health-consent` → Allow → `taste-needs-ticked` → Done → `move-done`; Nut allergy → Not now → `taste-needs-declined` ("Food needs not saved", none ticked) → Done → `move-done`. Join: Food needs → Halal → `health-consent-join` → Allow → `join-needs-ticked` → Done → `join-ticked` ("Food needs Halal") → "Join and pitch a spot" → `pitch-search-friend`; Vegetarian → Not now → `join-needs-declined` → Done → `join` ("Not set"). Sweep: only `taste-needs-ticked`, `join-needs-ticked` and `join-ticked` show a need set, and they are reached only from a consent's Allow or from each other. No guest, Me or other screen shows a food need. Back and "How we keep it" links go to unticked screens.
3. **Pitch limit: fixed.** Clicked: friend `join` → `pitch-search-friend` ("2 pitches each for 6 people. You have 2 of 2 left.") → Pitch → `plan-join-friend` ("You have 1 of 2 pitches left."). Group of 12: `plan-12` ("1 of 1 pitch left") → `pitch-search-12` ("1 pitch each for 12 people… You have 1 of 1 left.") → Pitch → `plan-12-after` (Choma Sundays, "Leaf Garden · Pitched by 3 · you and 2 others", "You have 0 of 1 pitch left"). Organiser of 6 unchanged: `plan-join` → `pitch-search` ("1 of 2 left").

## Did the fix break anything

- check.py: the diff only adds checks. `has()` now reads the top layer only, which is stricter, never looser. Older required journeys keep `last in seq` (the fixer's stated limit, round 2 finding 10, left open); the five new ones must end on their end screen.
- All 23 journeys tap through. No new dead end (check.py's dead-end rule passes on all 113 screens).
- Shots: re-shot 10 screens (5 new, 5 changed) on the copy; all 20 PNGs are byte-identical to the committed ones, and check.py finds 226 shots for 113 screens.
- The fixer's known limits (chips do not toggle; older journeys accept the end screen anywhere; the friend uses another person's pitch in the plan list) are fair for a drawn prototype and do not reopen a major.

## Tests run

- `cp -r design/prototype-v3` into a temp dir, then `timeout 900 python3 <copy>/prototype-v3/check.py`: 23 "journey ok to tap" lines, "113 screens, 226 shots expected, 13 art files used", PASS.
- `timeout 900 python3 <copy>/prototype-v3/shoot.py join-needs-declined health-consent-join pitch-search-12 plan-12-after plan-join-friend` ("10 shots for 5 screens") and `… taste-needs health-consent join plan-12 pitch-search` ("10 shots for 5 screens"). Looked at `join-needs-declined-dark`, `plan-12-after-light`, `pitch-search-12-dark`: readable, one filled button each, no cut text.
- Own headless Chromium (Playwright) script on the copy: distance and food-need sweeps over all 113 screens, and 25 click-throughs by real clicks.

Still owed: nothing in this check's scope.
