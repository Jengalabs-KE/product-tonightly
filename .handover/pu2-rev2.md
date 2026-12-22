Status: finished
Model and effort I ran as: opus, high (cloud session)
What I did: Review round 2 of pu2 (oracle/pu2 at 116e1d59), reading the fix diff 3ec992c6..116e1d59 and re-running round 1's attacks on the event and place read paths. Result: 7 findings, 0 blockers, 2 majors; verdict "fix needed". Report: .review/pu2-r2.md.
Files changed: .review/pu2-r2.md, .handover/pu2-rev2.md
Round 1 majors: 1 (events) not fixed (Tilly's service-key event reads skip the new policy); 2 (places) not fixed in full (the plan-keep rule shows the hidden place in search, without end); 3 (migration version) fixed.
Tests run and result:
- `pnpm install --frozen-lockfile`: installed; exit 1 for ERR_PNPM_IGNORED_BUILDS (esbuild, sharp), same as round 1
- `timeout 900 pnpm --filter @tonightly/admin test`: pass, "Test Files 5 passed (5) / Tests 86 passed (86)"
- `pnpm --filter @tonightly/admin typecheck`: pass
- Migration syntax: parsed with the PostgreSQL 16 parser (pglast), 32 statements and 8 function and DO bodies; not applied to a database
- Database tests: not run (no Docker or Supabase here); owed to the server gate, listed in the report
Known limits: I did not search other branches again to check that migration version 20261209130500 is unique.

## Founder said
nothing
