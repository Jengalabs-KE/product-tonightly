# Hand-over: pv3, review round 1

Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), effort high. A fresh session; I did not build this.
Branch: claude/pv3-rev1-a1-f152nq, started from origin/oracle/pv3 (fca25c17). No earlier attempt to copy from.

## What I did

Reviewed prototype v3 (`design/prototype-v3/` on `oracle/pv3`) against plan/19 P3, plan/17 and the build brief's context pack. The report is `.review/pv3-r1.md`.

Result: 27 findings. 3 blockers, 4 majors, 16 minors, 4 lows. Tests: pass. Verdict: fix needed.

- **Blockers:**
  - Simply decide ends on the wrong winner. One fixed "It’s on" screen ends every path.
  - Leave a Take ends on the wrong place's page.
  - Sign in runs sign-up again.
- **Majors:**
  - Pitches never land, and the pitch limit differs between screens (F13).
  - "Why it won" names one friend's travel limit and the group's food needs on a shared screen.
  - Location and allergy consent are not drawn.
  - Plan-page states are missing: no votes at close, second best rejected too, call off and undo.
- The art, both themes, Today, Explore and the honest-design labels are in good shape. All fixes stay inside `design/prototype-v3/`.

## Tests run (output quoted)

- `cp -r design/prototype-v3 /tmp/pv3-copy`: done.
- `timeout 900 python3 /tmp/pv3-copy/check.py`: exit 0.
  ```
  journey ok to tap: First open to Today with no account (6 screens)
  journey ok to tap: Sign-up (keeps what was saved on the phone) (8 screens)
  journey ok to tap: Explore to place page to Add to plan (6 screens)
  journey ok to tap: Simply decide, with a rejection and the second best (8 screens)
  journey ok to tap: Full vote: organiser sets up Join and pitch (9 screens)
  journey ok to tap: Full vote: a friend joins, pitches and votes (10 screens)
  journey ok to tap: Guest join (no app, no account) (4 screens)
  journey ok to tap: Leave a Take (6 screens)
  85 screens, 170 shots expected, 13 art files used
  PASS
  ```
- `timeout 900 python3 /tmp/pv3-copy/shoot.py today explore new-plan`: exit 0, "6 shots for 3 screens". I looked at all six; they are pixel-identical to the committed shots.
- `git diff --name-only origin/main...origin/oracle/pv3`: only `.handover/pv3-build.md` and `design/prototype-v3/` files (README, js, css, py, 13 art SVGs, 170 PNG shots).
- My own checks, run on the copy only: a Playwright click-through of Simply decide, Leave a Take and Sign in (it confirmed findings 1 to 3); a filled-button count on every rendered screen; a page-weight count (about 172 KB for everything).
- Chromium was available at /opt/pw-browsers/chromium. No repo shot was rewritten.

## Notes for the orchestrator

- The brief says `plan/20-p3-design-inputs.md` is on `origin/main`. It is not on main (checked 8 Dec). I read it from `origin/oracle/pdin3`, as the builder did, and did not commit it.
- T40 (bill split) is a must and plan/19 puts it in P3 (T34 to T40), but this brief's context pack left it out. Decide where it is designed (finding 17).
- Files changed by me: `.review/pv3-r1.md`, `.handover/pv3-rev1.md` only.

## Founder said

nothing
