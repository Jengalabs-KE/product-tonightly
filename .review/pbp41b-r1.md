Round: 1
Findings: 8
Blockers: 0
Majors: 2
1. [major] supabase/migrations/20261208123000_pbp41b_01_good_for.sql:258,305 `good_for_levels.decided_by` (the curator's own account ID) is readable by anon and authenticated: the table gets a plain `grant select`, and the public policy shows every confirmed chip, so `select decided_by from good_for_levels` names which staff member confirmed it (probe: `has_column_privilege('anon', 'public.good_for_levels', 'decided_by', 'SELECT')` is true). b08_21 closed the same hole for `venue_changes.checked_by` ("which staff member checked a change"); doc 21 part 9: no public read returns a person. Fix: grant select on named columns only, leaving out `decided_by` (and `held_voices`, `held_until`, which are curator working data), as b08_21 does; add a pgTAP check that anon and authenticated have no privilege on `decided_by`.
2. [major] supabase/migrations/20261208123000_pbp41b_01_good_for.sql:192,334-409,654-753 A takedown or opt-out by domain or URL (`takedown_requests.scope = 'all_from_domain'`, `source_optouts` scope `domain` or `url`; built in b21 and pex_01) never reaches `good_for_evidence.link`. Probe on today's main plus this migration: a family 8 row linking to `guide.example`, then `private.activity_takedown('all_from_domain', 'guide.example')`: the row stays, the Strong chip stays shown, and `goodfor_evidence_public` still returns the link. The write door then accepts a new link on the opted-out domain (`written: 1`). Families 6, 7 and 8 must carry a link, so this is the normal path for press, guides and team checks. CLAUDE.md rule 1 (honour takedowns within 24 hours) and doc 21 part 10 ("takedown and purge cover every new table") are not met. Fix: on a domain or URL opt-out or takedown, delete evidence rows whose link host is in the domain (or whose link matches the URL) and hide the levels they touched, as the purge hook does; refuse such a link in the write door or a trigger (55000), as `private.activity_refuse_optout_domain` does; test both.
3. [minor] supabase/migrations/20261208123000_pbp41b_01_good_for.sql:334-409 The "one door" does not hold doc 21 part 6's rule "never: a Take that is not live, is removed, or is not visible to everyone". Probe: a family 1 row for a removed Take whose author shows Takes to friends only is written (`written: 1`). The hooks fire only on a later change, so the row stays. A Take about a different item is accepted too. The door also takes `voice_fp` on trust: account deletion finds a person's rows only by `goodfor_voice('person', user id)`, so a collector that keys a Take row another way leaves rows the deletion hook never re-keys or removes. Fix: for families 1 and 2, refuse unless the Take is live, not deleted, its author's `privacy.takes` is `everyone` and its place or event is the row's item; set or check `voice_fp = ranking.goodfor_voice('person', author_id)` inside the function; test each.
4. [minor] supabase/migrations/20261208123000_pbp41b_01_good_for.sql:192,204,447-456 A `link` is allowed on every family, and the public sheet returns the links of any family. Probe: a family 1 row with a link holding a Take id is written. Once its chip shows, the Take id reaches the public sheet (doc 21 part 9: never a Take id, crew or person). Fix: `check (family not in (1, 2, 3) or link is null)`, and test that the public read returns no link for families 1 to 3.
5. [minor] supabase/migrations/20261208123000_pbp41b_01_good_for.sql:414-422,671-683 Only a purge hides levels. When a source is paused or opted out (not purged), `goodfor_readable_rows` drops its lines from the sheet, but a Fact or Checked level resting on it stays shown: the public sees a Fact chip whose sheet has no fact. Fix: when `sources.paused` or `opted_out` turns on, hide the levels that have evidence from that source (the purge hook's update); or record it as waiting for pbp46 in the known limits and in doc 21.
6. [minor] supabase/tests/001_coverage_test.sql:18-20,181,209 The branch no longer merges cleanly with today's main. Main (pex_01 and later) changed the same lines of `001_coverage_test.sql`: the `anon_readable` list, the fixture block and the stranger-table list. `git merge-tree origin/main origin/oracle/pbp41b` reports a content conflict there. The migration and every other file merge cleanly. A hand-merge keeping both sides' entries passes (1563 checks, 0 failed, on main plus this migration). Fix: merge main into the branch and keep both sides' entries.
7. [low] supabase/migrations/20261208123000_pbp41b_01_good_for.sql:1 The file is `20261208123000_pbp41b_01_good_for.sql`; doc 21 part 10 names it `20261208123000_pbp_04_good_for.sql`. The stamp is the same, so the order is unaffected. Fix: rename the file or update the doc's table.
8. [low] supabase/migrations/20261208123000_pbp41b_01_good_for.sql:671-683 The purge hook deletes evidence and hides levels but adds nothing to `purge_runs.report`, the purge's proof of rows removed per table. pex_01's purge hook does add its counts. Fix: keep the counts in a setting and add them to the report on `finished_at`, as `private.activity_on_purge_report` does.
Tests: pass
Verdict: fix needed

## Round 1 earned (decision 144 (6))

Yes. The builder's brief carried a definition of done with a test for each edge case. `.handover/pbp41b-build.md` holds the pasted test output (358 good-for checks, all older files passing), the self-check and the known limits.

## Tests run

Database: a local Postgres 16 with PostGIS 3, pgvector 0.8.0 (built from source), pgTAP, and stand-in `auth`, `vault`, `realtime` and `storage` schemas plus the roles anon, authenticated and service_role. It is not a real Supabase stack. Every migration was applied in order from a scratch copy outside the repo, each file timed out at 900 seconds.

Database A, the branch exactly (60 migrations, all applied):
- `supabase/tests/pbp_good_for_test.sql`: 358 ok, 0 not ok
- `supabase/tests/001_coverage_test.sql`: 1533 ok, 0 not ok
- `supabase/tests/012_deletion_test.sql`: 49 ok, 0 not ok
- `packages/ranking/sql-tests/b25_001_rights_test.sql`: 14 ok, 0 not ok

Database B, today's main (db796e5) plus this migration (64 migrations, all applied; the stamp sorts after main's newest, 20261207130000):
- `pbp_good_for_test.sql`: 358 ok, 0 not ok
- `012_deletion_test.sql`: 49 ok, 0 not ok
- `001_coverage_test.sql`, hand-merged (finding 6): 1563 ok, 0 not ok
- `b25_001_rights_test.sql` (the branch's copy): 12 ok, 2 not ok. Both failures come from main, not from this branch: pex_01 added `ranking.refresh_activities` and `private.activity_has_source` and did not add them to this file, which main has not touched since. Main's own copy fails the same way on main.

## Builder's "Done when", result by line

- Only shown Fact, Checked, Strong and Likely levels are readable, signed out and in: pass (pbp_good_for_test). But the readable rows carry the curator's ID (finding 1).
- anon and authenticated cannot read or write evidence or samples, nor run write or admin functions: pass (pbp_good_for_test, 001_coverage_test, b25_001; catalogue check of every new function's rights).
- The public evidence read gives counts, links and dates only, never a voice, and nothing for a hidden tag: pass. But a link on a family 1 to 3 row can carry a Take id (finding 4).
- The write function refuses a Google-sourced row, a row carrying text, and a paused or opted-out source (55000): pass. It does not refuse a hidden or friends-only Take (finding 3) or an opted-out domain link (finding 2).
- A source purge removes its evidence and leaves no shown level resting on it; removing an item or venue removes its evidence, reports and samples; a deleted Take removes its evidence: pass. A domain or URL takedown is not covered (finding 2); a paused or opted-out source leaves levels shown (finding 5).
- Account deletion and export handle reports and evidence, with both Take choices: pass (pbp_good_for_test, 012_deletion_test). The re-keying ran in a before-delete trigger after `delete_account` cleared `author_id`, as intended.
- A reporter reads only their own reports; one per person, item and tag; reports over 180 days are removed: pass. `private.retention_sweep` matches the newest body on main (b08_19) word for word, plus the one new step; no later migration on main redefines it.
- The ten tags exist, the four new ones once, none sensitive; settings hold the doc's values; admin functions refuse a wrong role and write one audit row; the warehouse view holds no voice and no link; older pgTAP files pass: pass. The `goodfor` and `goodfor.families` values match doc 21 parts 5 to 7.

## Not checked

- No real Supabase stack: PostgREST column grants and the real `auth` schema were not exercised. A batched server DB gate should rerun these four files.
- The full suite was not run, by the brief.
- Families 7 and 9 are off in settings, so their paths were not exercised beyond the refusal.
