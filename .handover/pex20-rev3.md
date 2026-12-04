# Hand-over: pex20 rev3 (review round 3)

Status: finished
Model and effort: opus, high
Branch: claude/pex20-rev3-a1-w7n2g9 (from origin/oracle/pex20 at bbf2c84)

What I did: Reviewed the fix2b diff (`git diff 44d5d1ae bbf2c84a -- supabase/ apps/admin/`) against round 2's four majors. I built a scratch PostgreSQL 16 database, ran the targeted tests and made 32 attacks. The report is `.review/pex20-r3.md`.

Result: 4 findings: 0 blockers, 1 major, 2 minors, 1 low. Round 2 majors 1 to 4 are all fixed, with evidence. Verdict: fix needed.
- The major (finding 1): pex_01 grants `service_role` execute on `private.admin_remove_activity`. That breaks B21's "service key calls only the actions" rule and fails `apps/admin/test/db/rights.test.ts` (99 of 100). Revoking that one grant makes `test:db` pass 100 of 100; I checked this in the scratch database, then restored the grant. Fix: drop the grant or rename the function. Do not widen the test.
- Minors: the public-suffix guard can be got round through `optout.add` and with `.co.ke` (finding 2). A `source_paused` card can stay hidden after a `received` request is rejected (finding 3). Low: the changed section 15 test line is vacuous (finding 4).

Tests: pgTAP on the branch with 7 files, 1936 tests: pass. Applied last: 243 of 243 pass. Pre-fix migration: 25 of 243 fail, as expected. Admin unit tests: 22 pass. Admin `test:db`: 99 of 100 (the rights test). Not run: the full suite and the Docker `supabase test db`.

Scratch database: PostgreSQL on port 5183 (postmaster PID 1771, started by a helper in this session), data in /var/tmp/pgscratch. It is container-local and goes when the session ends. I did not stop it, so it is still there for follow-up checks.

Next: a fix part for finding 1 (and, optionally, findings 2 to 4), then review round 4, the last one allowed.

## Founder said

(nothing)
