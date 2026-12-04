# Hand-over: pbp36 chk2 (targeted check after round 2)

Status: finished
Model and effort: opus (Opus 5.5), effort high
Branch: claude/pbp36-chk2-a1-8bsl4a (base oracle/pbp36 at 008d23a)

What I did: Checked fix2's diff only (`git diff fffa9c75 008d23a4`) against round 2's six findings. Ran the targeted tests on a scratch database, 49 attack checks of my own, and one mutation run on the new pgTAP cases. Wrote `.review/pbp36-c2.md`.

Result: Check 2. Fixed: 1. Still open: 2. Tests: pass.
- R2 major 1 (a `5` named all five): fixed; tested (pools 5, 9 and 10, each side on its own).
- R2 major 2 (unfollow, block, band edge, new friend): not fixed, as fix2 says; A3 to A7 all still work. Needs Nilay's decision (a per-friend permission to be counted). Docs 20, 21 and plan row 135.036 state it truthfully as his open decision.
- R2 major 3 (own accounts and strangers): partly fixed. A11 is closed for `saved`. A10 still works on both sides (needs Nilay's decision). The `going` side still counts a stranger on `plans: everyone` with a one-way follow, and their Plans can be read; the docs do not say so. That part is a small code change (mutual follow on `going`) or a doc line.
- New, from fix2 (minor): the activity test is loose (a party, a cancelled Plan from a year ago, a draft never sent, a Plan the viewer controls, a save of a hidden place all count), and crossing the pool edge shows that a friend joined some Plan. Two new pgTAP cases in part 19c cannot fail (a mutant with the activity filter removed passes all 199).
- R2 finding 4 (copy shows a band as a number): not fixed. Finding 5 (wording "product rule"): fixed. Finding 6 (inline copy of `can_see`): not fixed.
- No new blocker or major brought in by fix2.

Tests run (scratch PostgreSQL 16.16 cluster outside the repo, PostGIS 3.4, pgTAP, pgvector 0.8.7, all 59 migrations of 008d23a in order):
- pbp36_001: 199 ok, 0 not ok.
- b25_001 (with a scratch `_b08_fixtures.psql`): 14 ok, 0 not ok.
- 012_deletion: 47 ok, 0 not ok.
- vitest `test/friend-counts.test.ts`: 11 passed.
- My attack script (scratch only): 49 ok, 0 not ok.
No GitHub Actions run or changed.

Files changed: `.review/pbp36-c2.md`, `.handover/pbp36-chk2.md`. No other path.

Blocked on: n/a

## Founder said

Nothing.
