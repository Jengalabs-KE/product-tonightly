Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), effort high. Headless server session on API credits, no subagents.
What I did: round 2 review of `oracle/plfeeds` (7ed32d7) against main at 3b27c1240. I read only the fix diff since round 1 (fix1 merged by fix1c, and fix1c) and checked both round 1 majors. Report: `.review/plfeeds-r2.md`.

Result: 0 blockers, 0 majors, 2 minors, 1 low. Tests: pass. Verdict: minors only, so review ends here. The minors go to OPEN-ITEMS.
- Major 1 (Follow your crew with no trusted Takes): fixed, with tests on the feed screen and on Seen.
- Major 2 (event collections never came back): fixed by the new migration 20261204130000. It changes only the collections branch of `ranking.feed`. Database tests cover upcoming-only events, mixed collections, hidden collections and the 18+ limit.
- Minors: the `{"event_id"}` item shape is not in the ops README; "Live music this week" is not cut to 7 days by the route. Low: duplicate place items are counted twice (this was already true before the fix).

Files changed: .review/plfeeds-r2.md, .handover/plfeeds-rev2.md

Tests run and result:
- heavy gate, `pnpm turbo run lint typecheck test --filter='...[3b27c1240]'` (mobile, ranking): Tasks 10 successful, 10 total; ranking Tests 85 passed (85); mobile Tests 431 passed (431)
- heavy gate, ranking `test:db` on my own fresh database tonightly_b25_rev2: Tests 43 passed (43)
- ranking `run-sql-tests.sh`: total 130 checks, 0 failed
- `python3 -m unittest discover -s ops/tools/tests`: OK (6 skipped); `opscheck.py validate`: OK
- The review database was dropped afterwards. No CI was run.

What is left or risky: the new migration restates all of `ranking.feed`. Any later branch that redefines it must start from this body. Today no other migration on origin/main (9ee843f) defines it.

## Founder said
nothing
