Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 3 majors of review round 2 (safety report end, night-empty, party-new Name row), plus minors 13, 14 and the chip-in sub on lines I rewrote.
Files changed: design/prototype-v2/screens-night.js, design/prototype-v2/styles-night.css, tests/unit/g5night-fix2.test.ts, .handover/g5night-fix2.md

| Finding | Change | Test |
| --- | --- | --- |
| 1 major safety report ends on listing-fix text | New `report-safety-sent` (via shared `reportEnd`): "A person on our safety team reads it within 2 hours, day or night.", "What you reported: Someone made me feel unsafe", "We never tell the venue who reported.", dock note "In danger now? Call 999." "Send to our safety team" now goes there | tests/unit/g5night-fix2.test.ts "safety report has its own end"; failed before (4 of 4 failed on old code), passes now; shot looked at |
| 2 major night-empty muddy wash, buried fact | Ambient removed; left-aligned heading, "Tilly found one" photo card "Kanzi Rooftop · Free table for 4 · 8:30pm · 3 friends free" (goes to new-plan), Start a plan, then "Coming up" | test "night-empty leads with the Kanzi Rooftop card"; light shot looked at |
| 3 major party-new Name block | Name is the first white row of Details (inline input, placeholder "Name your party"); Chip-in sub "Cake and drinks · goal 25,000" | test "party-new name is a white row"; light shot looked at |
| 13 minor (line rewritten) | No reason ticked; send disabled until one is picked; `report-safety-picked` shows the state after a tap | test "safety form starts with no reason ticked" |
| 14 minor (line rewritten) | Flow-end tick sized 3em (`.n-tick`) | shot |

Tests run and result:
- cd tests && npx vitest run: pass, "Test Files 3 passed (3), Tests 27 passed (27)" (4 new)
- shoot.py (12 main screens + night-empty, report-safety, report-safety-picked, report-safety-sent, report-sent): pass, light and dark, looked at night-empty, party-new, report-safety-sent
- check-kit.sh --list: 0 hits in screens-night.js and styles-night.css (before 0)
- Board (/opt/pw-browsers/chromium --dump-dom, `chromium` is not on PATH here): grep -c 'class="fr ' = 210 (206 before + 2 new screens x2), no script error
Self-check against the brief:
- Each major has a fix and a test: see table.
- No file outside the list changed: git diff --stat shows only the files above. shots/ not committed.
- Hand-over Status: finished and pushed.
Known limits:
- Minors 4, 6, 7, 8, 9, 10, 11, 12 and lows 15-19 not fixed (rule: only on lines already changed).
- KIT REQUEST: flip `.sbar.on-photo` and `.gb.on-photo` to ink under `.scrolled` (finding 5); sheetHead background on scroll (finding 6); `li({ danger })` red icon (finding 19).
What is left or risky: nothing blocking.

## Founder said
nothing
