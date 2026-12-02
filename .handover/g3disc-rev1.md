# Hand-over: g3disc-rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5, effort high
Branch: claude/g3disc-rev1-a1-v7zoti
Report: .review/g3disc-r1.md

Result: fix needed. 0 blockers, 5 majors, 11 minors, 5 low. Tests: pass.

What I did:
- Read `02-discover.md`, `KIT.md`, `GROUPS.md` and the builder's hand-over. Diffed `oracle/g3disc` against `main`: only the group's three files changed.
- Shot all 14 screens and the 24 state screens, light and dark (`shoot.py`). Took scrolled shots of every long screen, and scrolled inside the filters sheet with Playwright. Looked at every shot.
- Playwright run over the board and all 38 discover ids: 228 frames, no page error, no console error, no failed resource, every `data-go` resolves. Only type under 12px is the kit map labels (11px, kit.js:257, not this group).
- `check-kit.sh --list | grep -c discover` → 0. Read the code for drift the guard misses (finding 14).

Main points:
- Every blocker and major from audit 02 is fixed.
- New majors: on allergies, taste and event the last content never clears the dock at full scroll. On event this hides the "Report a problem" link. Collection and menu stop short of 9: a murky hero, and a list that ends at 3 of 24; a 42-dish menu that shows 5 dishes with no category bar.
- Minors are mostly facts that disagree between screens (travel time, saved state, filter count, price band, going count) and state-screen copy.

KIT REQUEST (from this review, for the Mac):
- `.main` bottom padding sized to the dock (`has-dock`), so a two-line note or two-button dock never covers the last row.
- `.chip.react.on b` count colour (now nearly invisible on soft Cobalt).
- On-photo glass buttons switch to plain when the nav collapses on a light bar.
- The builder's own list in `.handover/g3disc-design.md` still stands: index.html solo-view collision with `chips({wrap})` and `li({top})`, `saveBtn`, `richRow`, `friendLine`, the allergen icons into kit.js, and a strong top scrim.

Not done: no fixes (report only). Shots not committed (`design/prototype-v2/shots/` restored).

## Founder said

(nothing in this session)
