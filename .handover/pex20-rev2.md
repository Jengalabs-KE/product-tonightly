# Hand-over: pex20 rev2 (review, round 2)

Status: finished
Model and effort: opus (claude-opus-5-5), effort high
Branch: claude/pex20-rev2-a1-6fblp1 (from origin/oracle/pex20 at fedb078)
Report: .review/pex20-r2.md

## Result

Round 2: 7 findings, 0 blockers, 4 majors. Tests: pass. Verdict: fix needed.

- Major 1 (purge leaves a card live): fixed for live cards. Not fixed for a card that is already hidden for a takedown. A later reject or correct shows it with the purged source's words, in the card and in its search document (finding 1).
- Major 2 (a removed domain comes back): fixed for links. A source whose own page is on the domain can still write values and links with no page (finding 5, minor). A percent-encoded host or a trailing dot still gets past the block (finding 6, minor).
- Major 3 (takedown of a thing to do with the built tools): not fixed. The database functions work, but the console's contract still accepts only places and events (finding 3).
- New majors: an unpause shows a card while a takedown request is still open, and can serve an opted-out source's words (finding 2). A curator's `hide` with a domain opt-out deletes the whole domain's activity facts and pauses its sources; with `co.ke` that is every `.co.ke` source (finding 4).

## Tests run

Scratch PostgreSQL 16 cluster (PostGIS 3.4.2, pgvector 0.8.0 built from source, pgTAP 1.3.2, hand-made Supabase stand-ins). Each run was wrapped in `timeout 900`.
- Branch, all migrations in name order: `pex_activities_test.sql`, `001_coverage_test.sql`, `005_purge_drill_test.sql`, `010_purge_guard_test.sql`. Result: 1770 tests, PASS.
- Applied last (main first, then pex_01): `pex_activities_test.sql`. Result: 180 tests, PASS.
- The new tests against the pre-fix migration: 39 of 180 fail.
- 32 attacks; 12 worked. Details are in the report.
- Not run: the full suite and Docker `supabase test db`.

## Next

A fix round (fix2) for findings 1 to 4. Findings 5 to 7 are minors. Finding 3 needs files in `apps/admin` (contract, picker, data reader), or a named console row that merges before any loader.

## Founder said

(nothing)
