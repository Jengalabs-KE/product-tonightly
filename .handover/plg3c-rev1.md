Status: finished
Model and effort I ran as: opus (claude-opus-5-5), high

What I did: Review round 1 of plg3c (crew link) against origin/main and the build brief (plg3c-crewlink-a1). Report: `.review/plg3c-r1.md`.
Result: 5 findings, 0 blockers, 2 majors, 3 minors. Tests: pass. Verdict: fix needed.
- Major 1: someone who joins by link counts as "someone you know" to every member, so they can add any member to their own Crews and Plans without asking (confirmed by a throwaway test).
- Major 2: a person the owner removed rejoins at once with the live link (confirmed by a throwaway test).
- Minors: the block check covers only the owner; `001_coverage_test` test 11 needs `crew_invite_links` added (it already failed on main); there is no "Join Otieno's crew" preview route.

Tests I ran (server, own database `tonightly_plg3crev1`, through the heavy gate): API vitest 208/208 pass; lint and typecheck for api and contracts pass; contracts tests 8/8 pass; pgTAP crewlink_01 25/25 on a clean database; only the existing `001` test 11 fails, as on main.
Clean-up: the throwaway probe test file was deleted. The test database `tonightly_plg3crev1` was dropped.

## Founder said
nothing
