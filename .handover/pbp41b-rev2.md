# Hand-over: pbp41b review round 2

Status: finished
Model and effort: opus (Opus 5.5), high
Branch: claude/pbp41b-rev2-a1-cpp5yw, based on origin/oracle/pbp41b (ecf1324)
Report: `.review/pbp41b-r2.md`

## Result
Verdict: fix needed. 6 findings: 0 blockers, 2 majors, 3 minors, 1 low. Tests: pass.

- Round 1 major 1 (`decided_by`, `held_voices`, `held_until` readable by the browser roles): fixed. Every other route tried
  (whole-row reference, `row_to_json`, `order by`, `where`, `pg_stats`, views, callable functions, default grants) is closed.
- Round 1 major 2 (domain or URL takedown never reached `good_for_evidence.link`): fixed for domains; still open for URLs
  in two real cases:
  - Finding 1: a URL opt-out typed as `www.site/page` (no scheme) never matches, so the link, its chip and the public
    link stay, and new links are accepted.
  - Finding 2: a URL opt-out of a page addressed by its query (`?p=111`, `?id=5`) also deletes other pages of the same
    path and blocks them for good.
  Both sit in `ranking.goodfor_url_key`. Both need a short regex change and two tests.
- Minors: unusual host forms that survive a domain opt-out (trailing dot, `%2E`, backslash, IDN); a domain opt-out whose
  text is already a handle row inserts nothing, plus a race window, with no nightly sweep over good-for links; a curator
  can now wipe every `.co.ke` link with one opt-out. Low: README matching rules.

Judgement of the fix part's known limits: `select *` failing for browser roles is fine (no caller in the repo); hidden
levels waiting for pbp46 is fine (a hidden level cannot be confirmed or reported, and the public read returns null);
"matching is the main rule" is fine for domains but wrong for URLs (findings 1 and 2); the pattern-already-exists case is
a real gap with no sweep (finding 4); the public-suffix limit is real (finding 5).

## Tests
Local Postgres 16.15, PostGIS 3.4.2, pgvector 0.8.0 (built from source), pgTAP 1.3.2, stand-in auth, realtime, storage
and vault schemas. Not a real Supabase stack. Branch exactly: pbp_good_for 405 ok, 001_coverage 1533 ok, 012_deletion
49 ok, b25_001_rights 14 ok, 0 not ok. Main (09eab08) plus this migration: all 64 migrations applied; pbp_good_for 405
ok, 012_deletion 49 ok, 0 not ok. 60 attack probes ran on that database, rolled back. Details in the report.
No repo file was changed for the test database. No CI was run.

## Founder said

(nothing)
