# pv3-rev2 hand-over

Status: finished
Model: opus. Effort: high.
Branch: claude/pv3-rev2-a1-yrbb4i (from origin/oracle/pv3 at 6c7ad07)
Report: `.review/pv3-r2.md`. Round 2, 11 findings: 0 blockers, 3 majors, 7 minors, 1 low. Tests: pass. Verdict: fix needed.

## What I did

- Read round 1 (`.review/pv3-r1.md`), the fix hand-over (`.handover/pv3-fix1.md`) and the fix diff `1f007b2e..6c7ad077` (screen JS, `app.js`, `kit.js`, `README.md`, `check.py`).
- Ran `check.py` and `shoot.py` on a fresh copy made with `mktemp -d`. No shot in the repo was rewritten.
- With Playwright and headless Chromium on the copy: dumped the visible text and every link of all 102 screens, noting whether each link is on top or under a sheet. Then clicked through 18 paths: every decide path, the Take, sign-in and sign-up, pitching as organiser, friend, guest and group of 12, call off and undo, Right now with "Not now", the "Late night" chip, the map's locate button, and health consent with "Not now".
- Read every screen's text for food needs, travel limits and friends' names given as reasons, not only check.py's nine shared screens.
- Looked at today, explore and place in both themes, plus six new screens' committed shots.

## Result for the seven round 1 findings

1. Blocker, one "It's on": fixed.
2. Blocker, Take on the wrong place: fixed.
3. Blocker, sign-in runs sign-up: fixed.
4. Major, pitches and limit: partly fixed. Right for the organiser in a group of 6. Wrong for a friend ("You've used both" after one pitch) and for a group of 12 ("2 pitches each for 6 people"). Report major 3.
5. Major, personal reasons on shared screens: fixed.
6. Major, consent: partly fixed. The "Late night" chip shows km distances with no consent (report major 1). Health consent is only behind a link, and sign-up and join save food needs without it, with Halal ticked by default (report major 2).
7. Major, missing plan states: fixed. Some of their buttons land on the wrong state (minors 7 and 8).

## Checks run, with output

- `timeout 900 python3 /tmp/tmp.faoPMMcEEc/prototype-v3/check.py`, 37 s:
  ```
  journey ok to tap: First open to Today with no account (6 screens)
  journey ok to tap: Sign-up (keeps what was saved on the phone) (8 screens)
  journey ok to tap: Sign-in (a returning person goes straight to Today) (4 screens)
  journey ok to tap: Explore to place page to Add to plan (6 screens)
  journey ok to tap: Simply decide, keep the first pick (7 screens)
  journey ok to tap: Simply decide, a no, and the second best (the group answers) (4 screens)
  journey ok to tap: Simply decide, the second best rejected too (5 screens)
  journey ok to tap: Group of 1: Simply decide alone (4 screens)
  journey ok to tap: Full vote: organiser sets up Join and pitch (9 screens)
  journey ok to tap: Full vote: a friend joins, pitches and votes (10 screens)
  journey ok to tap: Time up with a tie: the organiser picks (4 screens)
  journey ok to tap: Time up with no votes (3 screens)
  journey ok to tap: Nobody has joined yet (2 screens)
  journey ok to tap: Organiser calls the plan off, then undoes it (F17) (4 screens)
  journey ok to tap: Guest join (no app, no account) (4 screens)
  journey ok to tap: Leave a Take (6 screens)
  journey ok to tap: Location asked first: Near me and Right now (7 screens)
  journey ok to tap: Health facts have their own yes (3 screens)
  102 screens, 204 shots expected, 13 art files used
  PASS
  ```
- `timeout 900 python3 <copy>/prototype-v3/shoot.py today explore place`: "6 shots for 3 screens". Five are byte-identical to the committed shots. `place-dark` came out half-painted once, then matched byte for byte when I ran `shoot.py place` again.
- `git diff --name-only 1f007b2e 6c7ad077`: only `design/prototype-v3/**` (9 code and doc files, 120 PNGs) and `.handover/pv3-fix1.md`.
- My click-through (18 paths): every path landed where the code says. That is how majors 1 to 3 were confirmed: `today` → Late night → `today-late`; `taste-needs` → How we keep it → Not now → `taste-needs` → Done → `move-done`; `join` → pitch-search → `plan-join-2`; `plan-12` → pitch-search → `plan-join-2`.

## Not run

- No pnpm install, build or test suite (the brief forbids them; this part touches no code).
- No phone-width (320 or 360) shots. That is round 1 minor 19, left open on purpose.

## Known limits

- My Playwright scripts live in the session scratchpad, not in the repo.
- "On top" was judged at each link's centre point, so a chip half off-screen counts as not on top even though you can scroll it into view. I clicked the "Late night" chip to confirm it can be reached.

## What is left or risky

- Round 2 is the last round for this task, and it ends with 3 majors open (consent twice, pitch limit). Someone needs to decide whether to run one more fix or take them to Nilay as known gaps. Each fix is small and stays in `design/prototype-v3/`.
- `check.py` passes with all three majors open (report minor 10), so a PASS does not prove the fix.

## Founder said

nothing
