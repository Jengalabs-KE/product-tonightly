# Hand-over: g5night-rev1 (review, round 1)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/g5night-rev1-a1-wdb7fn (based on oracle/g5night at 53727d7)

What I did: Reviewed the G5 night and parties branch against main (kit v3, G0) and audit 04. I shot all 25 G5 screens in light and dark (50 shots), took scrolled views of every long screen with a Playwright script, and looked at every shot. I checked touch targets and font sizes in the browser, ran the kit guard, rendered the board and read the code. Report only; no screen file changed.

Result: **fix needed.** 16 findings: 1 blocker, 3 majors, 8 minors, 4 lows. Full report: `.review/g5night-r1.md`.

- Blocker: the `night` card cannot scroll. The kit's `.layer{position:relative}` overrides `.main`'s absolute positioning, so 60% of the card is cut off: Getting there, ride home, the Home safe switch, Square up and Share plan. The builder's hand-over says the scrolled night view was checked; that shot is identical to the first view.
- Major: notif-settings lets the friends' daily summary get round the 5-a-week push cap (decision 11).
- Major: running-late tells the venue "the others are on time" while the night card shows Brian 20 min late.
- Major: the flow-end and error screens reuse one grey, centred template and score 7.5 to 8.5. party-guest-done is the weakest at 7.5.
- All 17 audit-04 majors are fixed in the code. The main screens score 9 except night (7), running-late (8.5) and notif-settings (8).

Tests run and result:
- `python3 design/prototype-v2/shoot.py night night-loading night-error night-empty running-late home-safe home-safe-done take-voice take-voice-error party-new party-host party-host-empty party-guest party-guest-code party-guest-done party-guest-error submit-event submit-event-loading submit-event-error report report-safety report-sent privacy notif-settings whatsapp`: printed 50 shot names (25 screens × light and dark). Shots are not committed.
- Board: `google-chrome --headless=new --disable-gpu --virtual-time-budget=15000 --dump-dom file://$PWD/design/prototype-v2/index.html | grep -o 'class="fr ' | wc -l` gave **206**. A Playwright load of the board gave `frames 206 errors 0`.
- Scroll check (Playwright, `.main` scrollHeight vs clientHeight): night 1782/1782 with position `relative` in an 852 px frame with `overflow:hidden`. A mouse wheel over the frame scrolls nothing (no element has scrollTop > 0). home-safe is 788/788, also not scrollable. Every other long G5 screen scrolls (for example take-voice 1515/852 and privacy 1816/852).
- `bash design/prototype-v2/check-kit.sh --list`: 0 hits in `screens-night.js` and `styles-night.css` on all 8 rules.
- Touch targets and type: no text under 12 px outside the WhatsApp mock. Small chips (32) and sm buttons (34) are kit sizes with a 44pt hit area, per KIT.md.

Tests: pass (every screen rendered; the board loads with no script error).

KIT notes for the Mac (found in review, not G5's to fix):
1. `.layer{position:relative;z-index:1}` (styles.css:517) breaks every `.main.layer`: those screens stop scrolling. Board frames at 927, 1019 and 1780 px are clipped, so other groups' screens are hit too. Suggest `.main.layer{position:absolute}`, or make `.layer` set only `z-index`.
2. On-photo status bar and glass buttons do not flip to ink when the page scrolls under the glass nav. In light mode the time is white on white (party-host, party-guest).

What is left or risky: the fix round needs to make the night card scroll and look at a scrolled shot that really differs from the first view. It also needs to resolve the cap, the venue message and the state-screen template. G2's `take` still has to adopt `starInput` so both composers match.

## Founder said

nothing
