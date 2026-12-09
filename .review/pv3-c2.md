# Targeted check: prototype v3, check 2

Reviewer: a fresh session that did not build, fix or review this prototype. Model opus, effort high. 9 Dec 2026.
Checked: the fix `64bdaece..2d160240` on `oracle/pv3` (shots left out), `.handover/pv3-fix2.md`, findings 1, 2, 3 and 10 of `.review/pv3-r2.md`.

Check: 2
Fixed: 3 of the 3 majors (from reading the code; tests not run yet)
Still open: 0
Tests: not run yet

## From reading the code

1. **Location: fixed.** `timeChips` (screens-today.js:3) sends both "Right now" and "Late night" to `location-consent-now` unless the screen is drawn after consent (`LOC`, set only inside `asLocated`). check.py now sweeps every screen's links into any screen that shows `· N km`.
2. **Health facts: fixed.** Nothing is ticked on `taste-needs`, `join` ("Not set") or `join-needs`. Each food chip opens `health-consent` / `health-consent-join`; Allow goes to the ticked screens, Not now to the declined screens (cleared, "not saved"), and Done still goes on to `move-done` / `join`. The only screens that show a need set (`taste-needs-ticked`, `join-needs-ticked`, `join-ticked`) are reached only from the consent's Allow or from each other. No guest or Me screen shows a food need.
3. **Pitch limit: fixed.** `join` → `pitch-search-friend` (2 of 2) → `plan-join-friend` (1 of 2). `plan-12` (1 of 1) → `pitch-search-12` (1 each for 12, 1 left) → `plan-12-after` (Leaf Garden pitched by 3, 0 of 1). The organiser's `pitch-search` and `plan-join-2` are unchanged.

## Checks still owed

check.py on a copy, shoot.py on new screens, own click-throughs and a link sweep in headless Chromium.
