# Hand-over: plg3n2b chk2 (targeted check 2)

Status: finished
Model and effort: opus, high
What I did: Checked the fix2 diff (`5e4de704..64d7b6f5`) against review round 2's three majors and minors 4 and 5, with probes through the routes and the worker run after each action. Report: `.review/plg3n2b-c2.md`.

Result:
- Fixed: 2 (major 2, head count through `updatePlan`; major 3, the two-hour clause with a friend invited).
- Still open: 1 (major 1, new places). The 60-second gathering delay is fixed from the first place and does not slide. Places spaced past the minute give two notices, and so does a friend's vote inside the minute.
- Minors 4 (`maybe`) and 5 (guest "out"): fixed. Minors 6 and 7: not made worse.
- No new blocker or major from the fix: no double prompt, no lost notice found.

Checks that ran (own Postgres 16, port 54422, PostGIS 3.4.2, pgvector 0.8.0 from source, stand-ins for auth, realtime, storage and vault, 59 migrations, `TEST_DB_REUSE=1`; set up outside the repo):
- `vitest run test/contract/plans-notices.test.ts test/scenarios/sc-01.test.ts test/scenarios/sc-05.test.ts`: pass, 50 passed and 1 expected fail.
- `vitest run test/guests test/contract/plans.test.ts test/contract/plans-timers.test.ts test/contract/plan-rules.test.ts`: pass, 85 passed.
- `plan-rules.test.ts` alone: pass, 23 passed.
- `pnpm --filter @tonightly/api typecheck`: pass (after a full workspace install). `lint`: pass.
- Probes A to I, through the routes: 8 passed, B failed (the open major); D showed the same split. Probe file deleted, not committed.

Files changed: .review/plg3n2b-c2.md, .handover/plg3n2b-chk2.md
Blocked on: n/a

## Founder said

(nothing)
