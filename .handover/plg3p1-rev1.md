Status: finished
Model and effort I ran as: opus, high (Mac seat; the brief was written for the cloud)
Verdict: minors only. Round 1: 4 findings, 0 blockers, 0 majors (all minor). Report: `.review/plg3p1-r1.md`.
Reviewed tip: 2a4b7dbd on oracle/plg3p1. Branch: oracle/plg3p1-rev1-mac, pushed.

What ran (Mac, load-gated, targeted only):
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false --filter @tonightly/analytics...`: done.
- `pnpm --filter @tonightly/analytics test`: Test Files 1 failed | 3 passed (4); Tests 1 failed | 101 passed (102). The one failure is the known "covers every event named in docs/product/18" (`missing buzz_label_shown`), as the brief says; not counted.
- `pnpm --filter @tonightly/analytics typecheck`: clean (exit 0).
- `pnpm --filter @tonightly/analytics lint`: clean (exit 0).
- `supabase/tests/g3_pilot_events_test.sql` and `supabase/tests/b32_warehouse_test.sql`: pending (server DB). Not run by the builder either; no `supabase start` on the Mac. Run both on the server before merge.
Open items: the four minors (B8 reachable count, B4 steps, the 16.7-minute int limit on `create_to_share_ms`, client pilot events attributable to any plan) are for plg3p2 or a tracking-plan follow-up.

## Founder said
(nothing this session)
