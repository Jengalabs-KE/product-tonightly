# Hand-over: pdes12 chk2 (targeted check of fix1c against round 1 majors)

Status: finished
Model: opus, effort: high
Branch: claude/pdes12-chk2-a1-58flxo (base oracle/pdes12 at 64bba1b)
Report: `.review/pdes12-c2.md`. Check 2, Fixed 0, Still open 2, Tests pass.

## Result
- Major 1 (kit `.p2 .field` clash): still open. The `field` to `admin-field` rename is complete. The kit-clash check against main's v2.css (e5f18cf) returns `[]`, and the merge with main is clean (no new `field` uses on main). But the fix also renamed the queue bench's table class `fields` to `admin-fields` (QueueBench.tsx:249) and left the `.fields` CSS rules (globals.css:156-159) behind. So the verification bench lost its evidence dot, its edited-cell highlight and its label column. That is a new major inside the fix diff, so the major stays open. The fix is one line (put back `fields`, or rename the four rules).
- Major 2 (screenshots): still open. `docs/design/fix-2026-12-04/pdes12/` does not exist, and this container has no Docker (`docker ps` fails). Not run, nothing drawn.

## Tests
install, ui-web build, admin unit (41/41), collections unit (33/33), typecheck and lint: all pass. Not run: e2e, shots and the database tests (no Docker).

## Next
A fixer: correct QueueBench.tsx:249 or the `.fields` rules, then add a guard that every class used in console markup has a CSS rule. Major 2 needs a session with Docker (jenga-cloud).

## Founder said

(nothing)
