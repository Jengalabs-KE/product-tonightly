# Hand-over: pbp41b, review round 1

Status: finished
Model: opus (Opus 5.5), effort: high
Branch: claude/pbp41b-rev1-a1-2drwk7, based on origin/oracle/pbp41b (68e275c)

## Result

Verdict: fix needed. 8 findings: 0 blockers, 2 majors, 4 minors, 2 lows. The report is `.review/pbp41b-r1.md`.

- Major 1: anon and signed-in users can read `good_for_levels.decided_by`, the ID of the curator who confirmed a chip. A column grant is needed, as b08_21 did for `venue_changes.checked_by`.
- Major 2: a domain or URL takedown or opt-out never reaches `good_for_evidence.link`. A probe on today's main showed the link staying on the public sheet with the chip still shown, and the write door accepting a new link on the opted-out domain.
- Minors: the write door accepts a hidden or friends-only Take and trusts `voice_fp`; links are allowed on Take and group rows (a Take id could reach the public sheet); a paused or opted-out source leaves a Fact chip shown; `001_coverage_test.sql` conflicts with today's main.
- Lows: the file name differs from doc 21; the purge report has no good-for counts.

Round 1 was earned: the builder's hand-over has the test output, the self-check and the known limits.

## Tests

These ran on a local Postgres 16 with PostGIS, pgvector 0.8.0 and pgTAP, plus stand-in Supabase schemas and roles. It is not a real Supabase stack.
- Branch database: pbp_good_for_test 358/358, 001_coverage_test 1533/1533, 012_deletion_test 49/49, b25_001_rights_test 14/14.
- Today's main plus the migration: it applies cleanly. pbp_good_for 358/358, 012 49/49, 001 hand-merged 1563/1563. b25_001 fails 2 checks, and both failures come from main's own pex_01. That file was never updated on main, so this is not this branch's fault.
- No full suite was run, and no CI.

## Founder said

(nothing)

## Changed because of the founder

Nothing.
