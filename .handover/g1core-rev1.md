Status: finished
Model and effort I ran as: opus, high
Kind: review, g1core round 1 (fresh session; I did not write this code)

What I did: I reviewed branch `oracle/g1core` against `main`, at base 3b27c12, which includes the G0 kit commit 95f26ff. I read the design hand-over, KIT.md and audit 01 (core part). I shot all 19 core screens, the 5 Today scroll shots and the 18 state screens, in light and dark, and looked at every shot. I checked links, small type, tap targets and zero-size photos in a headless browser, and ran the kit guard. Report: `.review/g1core-r1.md`.

Result: 0 blockers, 6 majors, 13 minors. Verdict: fix needed. Tests: pass.

The majors:
1. guest: both option photos render at 0×0, so the cards look broken. This is the screen every WhatsApp friend lands on.
2. buzz: "150+ mentions" doesn't add up from its listed sources (92). The sheet is hard-wired to Kanzi, so Saffron Yard's buzz chip opens Kanzi's numbers.
3. tonight 8.5: feed lines truncate in 3 shelves, "Free" appears twice, and the "+1" face reads as a fifth person in.
4. plans 8.5: a two-line row, the same "+1" ambiguity, and crews shown twice.
5. huddle 8.5: "Tilly's pick" sits on Lantern House, which goes against the storyline (Saffron Yard fits all 5 diets).
6. activity 8.5: an "I'm in" invite for Sunday brunch, which is already booked, and a "reply by 5pm" deadline shown at 6:42pm.

What the builder got right: every blocker and major in audit 01 (core) is fixed. Only In is shown by name everywhere. Square up's money agrees with FRIDAY. Place, plan-share, It's on, booking and booked are at the 9/10 bar.

Checks I ran:
- `python3 design/prototype-v2/shoot.py tonight explore-up buzz explore place plans new-plan plan-options plan-share plan-home huddle its-on booking booked square-up activity me guest guest-done`: 48 shots, plus 36 more for the 18 state ids. All rendered. I did not commit them.
- A headless Playwright load of `index.html` (the full board): 0 page errors. Every `data-go` on the 37 core ids resolves to a known screen.
- `bash design/prototype-v2/check-kit.sh`: screens-ios.js is on no rule. The injected CSS template is not scanned, though (finding 11).
- A zero-size `.pho` scan over all 37 core ids: guest only (2).

Files changed: `.review/g1core-r1.md`, `.handover/g1core-rev1.md`.

Known limits: I could not find the builder's brief with its "Done when" in the repo (finding 19). Photos are hotlinked stand-ins, so a shot depends on the network; all of them loaded in this run.

## Founder said
nothing
