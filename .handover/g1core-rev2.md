# Hand-over: g1core rev2 (review round 2)

Status: finished
Model and effort I ran as: opus (Opus 5.5), high
Kind: review, g1core round 2. This is a fresh session; I did not write this code.
Branch: claude/g1core-rev2-a1-qdt536

What I did: I reviewed `oracle/g1core` (40fdf57) against `main` (3b27c12, which includes the G0 kit commit 95f26ff). I read the design, fix 1 and round 1 hand-overs, the round 1 report, audit 01 (core part) and the kit CSS that screens-ios.js injects. I shot the 19 brief ids plus the new `buzz-place`, the 5 Today scroll shots and the 18 state ids, in light and dark, and looked at every shot. Report: `.review/g1core-r2.md`.

Result: 0 blockers, 0 majors, 15 minors, 3 lows. Verdict: minors only. Tests: pass. Every screen scores 9 or more (plan-share 9.5).

All 6 round 1 majors are fixed:
1. guest: both 72px photos render.
2. buzz: the headline adds up from its rows, and Saffron has its own sheet.
3. tonight: the "+1" face, the second "Free" and the cut-off Trending and Tonight lines are gone.
4. plans: the row fits on one line, there is no "+1", and crews are no longer shown twice.
5. huddle: Saffron Yard is Tilly's pick, which matches the storyline.
6. activity: the invite is Salsa Social on Thu, and the reply deadline is in the future.

The minors that are left:
- 10 round 1 minors are still open: #7 to #18, except #9 and #10, which are only partly covered.
- New this round:
  - The status bar shows 6:42 while the countdown says "closes 6pm (2h 18m)". The cause is in kit.js; a screen can pass its own time to `sbar`.
  - The chips say "150+" but the sheet says "150", and the 150 counts saves as mentions.
  - One weekend card is cut off on Today.
  - The huddle page dots are off by one.

Checks I ran (output in short):
- `python3 design/prototype-v2/shoot.py tonight explore-up buzz buzz-place explore place plans new-plan plan-options plan-share plan-home huddle its-on booking booked square-up activity me guest guest-done`: 50 shots written. The 18 state ids: 36 shots written. I did not commit them. I put the tracked shots back with `git checkout` and moved the new untracked ones to my scratchpad.
- The first shot of booked-dark showed the success disc with no tick. I re-shot it 3 times, and every time the tick was there. It was the icon font loading late, not a bug.
- Playwright load of `index.html`: `board frames 218 page errors 0 []`. For each of the 20 core ids, in light and dark: 0 page errors, 0 dead data-go targets, 0 zero-size photos. No group text is under 12px; the only hits are 11px map labels, which come from the kit's map.
- Tap targets under 44pt:
  - The only one the group made itself is place's buzz chip (24px), minor 7.
  - The rest come from the kit: "See all" and "Nudge" links (22px), sheet close buttons (36px) and map pins (30px).
- `bash design/prototype-v2/check-kit.sh --list`: no line for screens-ios.js; "8 screen file redeclares a kit name 0"; "Drift found" comes from other groups' files.

Files changed: `.review/g1core-r2.md`, `.handover/g1core-rev2.md`.

Known limits:
- Photos are hotlinked stand-ins, so every shot depends on the network. All of them loaded in this run.
- I did not check Android and web screens beyond confirming that the board loads. Low 17 notes Android's buzz link for the orchestrator.

What is next (decision 144): this round has no blocker and no major, and Tests pass, so review of g1core ends here. Minors 1 to 15 and lows 16 to 18 go to OPEN-ITEMS.md.

## Founder said

(nothing in this session)
