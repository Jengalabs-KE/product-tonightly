Status: finished
Model and effort I ran as: opus (claude-opus-5-5), high
Session: pltrend-rev1-a1, a headless API-overflow run, no Agent tool used

What I did: reviewed `oracle/pltrend` against `origin/main` (29 files) against the goal and the build brief's "Done when" lines. I re-ran the tests on the server's real Supabase image and wrote `.review/pltrend-r1.md`.

Result: Round 1, 13 findings: 2 blockers, 1 major, 7 minors, 3 lows. Tests: pass. Verdict: fix needed.
- Blocker 1: the hourly job is never scheduled (no worker handler, no job_schedules row), so nothing ever trends in normal use.
- Blocker 2: there is no admin page for the queue (no `apps/admin/app/(console)/trending/page.tsx`, no SCREENS entry), so staff have no one-tap publish.
- Major 3: the mobile event and place screens track ticket and menu taps without the event or place id, so the link-out signal almost never counts.
The fixes for all three are in files outside the build part's list (`apps/api/src/worker/**`, `apps/admin/app/**`, `apps/mobile/src/features/event|place/**`, a new schedule migration), so the fix part needs a wider list.

Tests run: lean turbo run (47/47 tasks: api 202, mobile 400, web 139, admin 21, ranking 111, contracts 8, and the rest), ranking test:db 43/43, ranking SQL tests (all pass except b46_002, which depends on the clock, is in a file this branch does not touch, and was failing before it), web Trending test 10/10 with a scratch config, B08 2332/2333 (the failure is in tables from b42 on main). Details are in the report.

Clean-up: I dropped my three test databases (tonightly_pltrend_rev1, tonightly_b25_pltrend_rev1, tonightly_pltrend_rev1_b08). The scratch config is in ~/Work/scratch/2026-12-03-pltrend-rev1/.

## Founder said
nothing
