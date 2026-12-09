# pv3 check 2: hand-over

Status: finished
Model and effort: opus, high
Start commit: 2d1602402658dad21582a6de0c69565ad1622e69 (`origin/oracle/pv3`)
Report: `.review/pv3-c2.md`

## What I did

A targeted check of the round 2 fix for the three majors of `.review/pv3-r2.md`. Read the fix diff (`64bdaece..2d160240`, shots left out), `.handover/pv3-fix2.md` and findings 1, 2, 3 and 10. Ran check.py and shoot.py on a copy, plus my own headless Chromium sweeps and click-throughs. Report only; nothing in the prototype changed.

Result: all 3 majors fixed; 0 still open. Two new minors and one low on the new group-of-12 and back links (see the report).

## Checks run, with output

- `timeout 900 python3 <copy>/prototype-v3/check.py`: 23 "journey ok to tap" lines, then `113 screens, 226 shots expected, 13 art files used`, `PASS`.
- `timeout 900 python3 <copy>/prototype-v3/shoot.py` on 10 screens (5 new, 5 changed): `10 shots for 5 screens` twice; all 20 PNGs byte-identical to the committed shots.
- Own Playwright script on the copy:
  - Distance sweep of all 113 screens: only `today-late` shows a distance; its only way in is "Allow while using Plansy" on `location-consent-now`.
  - "Late night" and "Right now" from 6 Today screens: each opens `location-consent-now`.
  - Food-need sweep: only `taste-needs-ticked`, `join-needs-ticked` and `join-ticked` show a need set; reached only through a consent's Allow.
  - Sign-up and join walked with Allow and with Not now: both go on; Not now leaves nothing ticked and "Not set".
  - Friend: 2 of 2, then 1 of 2. Group of 12: 1 of 1, then Choma Sundays with Leaf Garden pitched by 3 and 0 of 1. Organiser of 6: 1 of 2, unchanged.

## Known limits

- I did not walk every one of the 113 screens by click; the sweeps read every screen's links and text instead.
- Round 2 minors and lows other than finding 10 were out of scope and not checked.

## Founder said

nothing
