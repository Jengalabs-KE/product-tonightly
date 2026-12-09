# Hand-over: pr2, rev1, attempt 1 (design review round 1 on prototype v3)

Status: finished
Model and effort I ran as: Opus, high
Branch: claude/pr2-rev1-a1-iynnva
Reviewed: `design/prototype-v3/` on `origin/main` at `b86e9f51407bf606acdf9848c701dcf08ddada7c`

## What I did

Judged every screen of prototype v3 in light and dark: 113 of 113 screens, 226 shots, at 390 by 844, plus the main screens at 320 wide and Today scrolled to the end. Report: `.review/pr2-r1.md`.

## Result

```
Round: 1
Findings: 22
Blockers: 0
Majors: 1
Screens looked at: 113 of 113, light and dark
Tests: pass
Verdict: fix needed
```

- **Major 1:** the shared plan page (`plan-join`, `plan-join-2`, and the friend's `plan-join-friend`) names who said Maybe, who can't go and who hasn't joined. KIT.md's privacy rule allows names for In only on shared screens, and the README names no change to it.
- **13 minors:** 36-point icon buttons and no 44-point hit areas (73 screens); rainbow and Jacaranda icon tiles, weak in dark; dark empty states with a bright art tile, and generic empty drawings; the Collections row in no shot; the place page's second button runs off a 320-wide phone; prices break mid-number; the hidden List or Swipe switch; the half-hidden decide choice on `new-plan`; the broken-looking page behind `account-ask`; dropdown arrows on Today and Explore; Trending numbers not marked as examples and the offline rule; travel and spend limits set before the person taps; stale `guest-join` shots.
- **8 lows:** hard-coded colours and sizes, missing `--rating` and toast tokens, double insets, art colliding with controls, near-miss contrast, Low data switch state, "Stand-in art" labels, README count and the `plansy.app` address.
- F5: met, with minors. F6: met, with minors. Art direction: one style. Kit: mostly met; the unnamed changes are listed.
- Every finding's owner is pv3. None is for the 3.4 or 3.5 session.

## Tests run

- `timeout 900 python3 /tmp/v3/design/prototype-v3/shoot.py`: "226 shots for 113 screens". 222 match the committed shots; `guest-join` light and dark are stale (finding 14).
- `timeout 900 python3 /tmp/v3/design/prototype-v3/check.py`: 23 "journey ok to tap" lines, "113 screens, 226 shots expected, 13 art files used", PASS.
- My own Playwright sweeps on the copy (filled buttons, tags per card, contrast, tap targets, overflow, 320 wide) and a look at all 226 shots.
- No pnpm, no build, no GitHub Actions.

## Files changed

- `.review/pr2-r1.md` (new)
- `.handover/pr2-rev1.md` (new)

## Founder said

Nothing. Nilay typed nothing in this session, so nothing in the brief changed.
