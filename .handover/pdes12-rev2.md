# Hand-over: pdes12 rev2 (review round 1)

Status: finished
Model: opus, effort: high
Branch: claude/pdes12-rev2-a1-hvt78g (base oracle/pdes12 e6068d45)

## What I did

Reviewed oracle/pdes12 at e6068d45 against main (merge base 85061070, main at 5f50a40d) and the spec section pdes12
(FIX-SPEC-2026-12-04.md at 1288fd5e). Report: `.review/pdes12-r1.md`, written anew as Round 1.

Result: 13 findings, 0 blockers, 2 majors, 6 minors, 5 lows. Tests: pass. Verdict: fix needed.

Old majors: 1 to 6 fixed (6 in CSS only, never seen); 7 still open (no screenshots, e2e and shots never ran on fix1b).

New majors:
1. Main has moved. pui29 adds `.p2 .field { height: 52px; display: flex; … }` to the kit CSS the console loads, so after
   merge every console form field turns into a 52 px grey row. The console's own kit-clash test returns `["field"]`
   against main's kit. No text conflict, so the merge would go through.
2. Old major 7: no screenshots for any acceptance item.

## What ran

- install, `ui-web build`, admin `test` (41 passed), collections unit (33 passed), `typecheck`, `lint`: all pass.
- Not run: admin `e2e` and `shots` (no Docker here). Nothing was seen in a browser.

## Founder said

(nothing yet)
