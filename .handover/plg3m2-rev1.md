Status: finished
Model and effort I ran as: opus, high (Mac review seat; one read-only helper read the diff in full, and I checked its two majors in the code: one stands, one graded minor)
Verdict: fix needed (round 1: 0 blockers, 1 major, 7 minors, 2 lows)
The major: on a fork that needs approval, "yes" leaves the first Plan at once and only files a request. A declined request leaves the person in neither Plan (fork.ts:176-180, routes.ts:319-327). Fix: leave inside approveMember, or refuse "yes" until approved, with a test.
Reviewed commit: 8b84121b
Tests: pass per the builder (stand-in Postgres: 54/54 targeted, contracts 12/12); the real Supabase run is pending (server DB).
Files changed: .review/plg3m2-r1.md, .handover/plg3m2-rev1.md
Branch: oracle/plg3m2-rev1-mac (from 8b84121b)

## Founder said
nothing
