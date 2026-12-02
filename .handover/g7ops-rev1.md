# g7ops rev1 hand-over

Status: finished
Model and effort: opus, high
Branch: claude/g7ops-rev1-a1-qgm625
Reviewed: origin/oracle/g7ops at 65c46aa against origin/main at 3b27c12 (G0 kit 95f26ff is on main)

## Result

Round 1: 18 findings, 0 blockers, 5 majors, 7 minors, 6 lows. Tests: pass. Verdict: fix needed.
The full report is in `.review/g7ops-r1.md`.

The rebuild is real progress. Of the 16 audit 05 majors, 15 are fixed and V4 is part-fixed. The kit check shows 0 hits in the group's files, only the group's files changed, and there are 32 new state screens. Six of the ten screens reach 9. Four do not, and two logic or completeness problems remain:

1. **venue-menu (safety):** "Confirm 2 dishes" is enabled while the selected rows still show "?" guesses, and the copy says confirming makes the marks facts. Allergen guesses could reach guests as facts.
2. **Dead ends:** on every main screen except the claim, the one filled primary does nothing (Confirm, Post reply, Send request, Reply in WhatsApp, Approve, Block this review ID, Call venue). The 32 state screens can't be reached from the main screens.
3. **Below 9:** venue-claim 8, venue-listing 8 (V4 value column still wraps), admin-desk 8 (the timeline is still coloured text, though the hand-over says it was fixed). venue-menu is also 8, mainly because of point 1.

## Checks I ran

- `python3 design/prototype-v2/shoot.py <all 41 ops ids>`: 82 shots rendered, no failures, in about 41s with google-chrome. I looked at all of them: the 20 main shots full size and the 62 state shots on 2x2 contact sheets, alternating light and dark.
- Board in Playwright: 244 `.fr` frames, 0 script errors.
- `bash design/prototype-v2/check-kit.sh --list`: 0 hits in screens-ops.js and styles-ops.css (whole repo: 122 · 11 · 67 · 57 · 474 · 23 · 20 · 0).
- A Playwright probe on every ops screen: one filled primary per screen, no text under 12px, and the data-go map. The probe found the dead primaries and the unreachable states. Control sizes are the kit sm sizes with a 44pt hit area.
- `git diff --stat origin/main...origin/oracle/g7ops`: only `.handover/g7ops-design.md`, `screens-ops.js` and `styles-ops.css`. The diff has no vendor name. One low: the orchestrator's merge commit message names the vendor's branch.

I fixed nothing (report only). Nothing in shots/ was committed; I shot into a scratch worktree.

## Founder said

(nothing this session)
