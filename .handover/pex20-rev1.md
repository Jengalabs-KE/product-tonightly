# Hand-over: pex20 rev1 (review, round 1)

Status: finished
Model and effort I ran as: opus (claude-opus-5-5), high. A fresh review session; I did not write this code.
Branch: claude/pex20-rev1-a1-qumfhu, from origin/oracle/pex20 at 2b6ca478. Report: `.review/pex20-r1.md`.

## Result

Verdict: fix needed. 12 findings: 0 blockers, 3 majors, 7 minors, 2 lows. Targeted tests: pass.

The three majors:
1. A purge or pause keeps the purged source's title and kind on a live card, and moves the card to the city centre, whenever another source still has a link (the purge path passes `hide_on_required = false`; places pass true).
2. A removal by domain does not stop the domain writing back: sources are not paused, the domain is recorded nowhere, and `optout_violations()` does not check activities.
3. Staff cannot take down a thing to do with the built tools: B21's `admin_takedown_act` refuses non-place targets and its domain actions do not reach activities (spec 20 line 586: "the tools are the built ones").

## Was round 1 earned? (decision 144 (6))

- Done when with a test per edge case: yes. The brief's "Done when" (reads see only live rows, a purge removes its values, the coverage check lists the new tables, older pgTAP files pass, a takedown removes the activity, a removed source cannot write back, the version is free on main) each has a check in `pex_activities_test.sql` or `001_coverage_test.sql`.
- Full pgTAP output in the build hand-over: yes. build3 pasted `All tests successful. Files=24, Tests=2807, Result: PASS` on a local PostgreSQL 16 with stand-ins, plus 27 files on main. The repo's Docker run (PostgreSQL 17, `supabase test db`) has never been done. That matters moderately: the stand-ins copy Supabase's roles and default rights closely enough for the row-rule checks, but real Supabase grants and PostgreSQL 17 behaviour are untested. It hides none of the findings above; run it on the server before merge.
- Self-check against the brief with known limits: yes, in `.handover/pex20-build3.md`. One known limit is stated wrongly: it says a card that loses its only title source "is hidden", and it is not (finding 1).

## Tests I ran (scratch only, nothing committed)

PostgreSQL 16.11, PostGIS 3.4.2, pgvector 0.8.7 (from the PostgreSQL project's package pool), pgTAP 1.3.2. Stand-ins for anon, authenticated, service_role, auth, vault, realtime (`clock_timestamp()` message time) and extensions, as in `packages/ranking/scripts/db-create.sh`, with Supabase's default grants on public. A throwaway cluster on port 5433, stopped afterwards.
- Branch, all 53 migrations in name order: `pex_activities_test.sql`, `001_coverage_test.sql`, `005_purge_drill_test.sql`, `010_purge_guard_test.sql`: Files=4, Tests=1701, PASS.
- Main 2892e54 (one commit newer than the brief's 72f60f05; no migration in it) plus this migration in name order: `pex_activities_test.sql` 111 tests PASS; `001_coverage_test.sql` with the branch's change applied on main's (no conflict) 1509 tests PASS.
- Main's migrations first, this one last (the `supabase db push --include-all` case): applies; `pex_activities_test.sql` 111 tests PASS.
- Two attack scripts (24 attacks, 14 worked; see the report). No full suite was run.

## What is next

- Builder: fix majors 1 to 3 and add tests for them; then round 2. Minors 4 to 10 are listed with fixes.
- Major 3 changes B21's `admin_takedown_act` (on main). If Nilay prefers to do that in its own row, it must merge before any loader (pex05, pex21, pex23) fills `activities`.
- Before merge: run `supabase db reset` and the full `supabase test db` on the server (Docker).

## Founder said

nothing
