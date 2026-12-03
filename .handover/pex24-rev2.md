# pex24 rev2: hand-over

Status: finished
Model and effort: opus, high
Branch: claude/pex24-rev2-a1-gleza7, from oracle/pex24 at 37b3e958. Report: `.review/pex24-r2.md`.

## Result
- Verdict: minors only. 3 findings: 0 blockers, 0 majors, 3 minors.
- Round 1 major (a one-part city or country row wiped the other parts): fixed. Checked by probes on the database and by the new tests: they pass on the fix, and 11 of the 12 fail on the round 1 code (29bd10e3).
- New minors:
  1. The global row may still drop `day_start` or the least minutes. Every place and event then gets no day parts.
  2. A one-part row can leave a gap or an overlap with the inherited parts. The fix's own test rows do this: an event from 17:00 to 17:30 gets `{}`, and one from 22:00 to 23:00 gets `{evening, late}`.
  3. The global row can be deleted, moved to another scope or have its key renamed without the check (service key only).

## What ran
- Local PostgreSQL 16.15 with pgTAP 1.3.2, PostGIS 3.4.2, and pgvector 0.8.0 built from source, plus my own stand-ins for the Supabase roles and schemas. All 49 migrations applied in order. There is no Docker daemon here, so this is not the repo's Postgres 17 stack.
- `pg_prove supabase/tests/pex_dayparts_test.sql`: `Files=1, Tests=102`, `Result: PASS`. The first run failed 98 to 100 because my stand-ins lacked Supabase's default grants on `public`. With the grants added, all pass.
- The same file against the round 1 migration: 11 of 102 fail (76 and 78 to 87), as expected.
- Typecheck: not run. The diff changes no TypeScript package. No CI, no workflows.
- Order: the brief asks for the report to be pushed before any test run. I ran the database tests first and pushed the report right after them, so the order was reversed. The report holds the full results.

## Founder said
(nothing)
