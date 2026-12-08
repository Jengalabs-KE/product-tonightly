Round: 3
Findings: 3
Blockers: 0
Majors: 0
1. [minor] packages/ranking/sql-tests/b25_001_rights_test.sql:25-39,62-76 Two of the file's 14 checks fail, on the branch and on main (a6ffc6bd and today's 5da80a5): test 5 finds `ranking.refresh_activities` and test 14 finds `private.activity_has_source`, both added by pex_01 (main, `20261207121100_pex_01_activities.sql:1027-1035`; the second is granted to anon and authenticated because the `activities` row policy calls it, line 1018). The good-for change (d9c50c1, on main) edited both lists after pex_01 had landed and did not add them, so the targeted test set is red. The good-for code itself is not at fault. Fix: add `refresh_activities` to the service-key list and `activity_has_source` to the app-role list, with a note that the pex_01 row policy needs it (or ask the pex_01 owner to do it); re-run the file.
2. [minor] supabase/migrations/20261208123000_pbp41b_01_good_for.sql:734-756 A domain takedown deletes only evidence whose link is on the domain. Main's own domain removal (`private.activity_remove_by_domain`, pex_01:645-669) also drops every value from the domain's sources and pauses those sources. Good-for keeps such rows: probe on the branch and on main: a source with `url_or_handle` `https://dom2.example`, a family 4 fact row from it with no link, a shown Fact chip resting on it; after `private.activity_takedown('all_from_domain', 'dom2.example')` the source is paused, the fact row is still stored (1), and anon still reads the Fact chip (1) while its sheet has no lines (`[]`). This extends round 1 minor 5 (a paused source leaves levels shown) to the takedown path, where the domain's data should go. Fix: for scope `domain`, `goodfor_apply_optout` also deletes evidence whose source's `url_or_handle` host is in the domain (the same host test as `activity_remove_by_domain`) and hides the levels it touched; add a pgTAP case with a fact row.
3. [minor] supabase/migrations/20261208123000_pbp41b_01_good_for.sql:313-314,366-375 Two of the write door's promised refusals (a family that is off, a future date) live only in `ranking.goodfor_evidence_write`. The service key keeps insert and update on `good_for_evidence`, so a collector that writes the table directly gets round them. Probe as `service_role`: a direct insert of a family 7 row (off), a row observed a year ahead, a row for a removed place and a row for an item that does not exist were all written (`ok`). The other refusals (text, Google source or link, paused or opted-out source, opted-out link) are triggers or checks and hold on a direct insert. Fix: move the family-on and `observed_at` checks into the `a_good_for_evidence_guard` trigger, or revoke insert and update on the table from `service_role` so the door is the only way in (the pgTAP setup uses direct inserts and would need the door or the owner).
Tests: fail
Verdict: minors only

Reviewer: a fresh session (opus, high effort). It did not write this code and did none of the earlier reviews or checks.
Head reviewed: `origin/oracle/pbp41b` 4357b343. Main compared: `origin/main` 5da80a5 (main moved past a6ffc6bd; see below).

## Round 1 and round 2 majors on the final branch

Probes ran on the branch database and again on the main database, in one transaction each, rolled back. Same result on both.

- Round 1 major 1 (`decided_by`, `held_voices`, `held_until` readable by the app roles): **fixed.** Signed in, `select decided_by from public.good_for_levels` is refused (-1). pgTAP: `pbp_good_for_test.sql` part 4 column-privilege checks pass.
- Round 1 major 2 (a domain or URL takedown never reached `good_for_evidence.link`): **fixed for links.** `private.activity_takedown('all_from_domain', 'https://www.guide.example/')` deleted a link written `https://News.Guide.example:8080/x?y=1#z`, hid its level and kept `notguide.example`; a new link on the domain is refused by the door (55000). Rows from the domain's sources without a link on it remain (finding 2).
- Round 2 major 1 (`www.` with no scheme, `:443`/`:80`): **fixed.** After `admin_add_optout('www.press.example/best-of-nairobi', 'url', null)`: the `https://www.` link, the `:443` link with a closing slash and the `http://PRESS...:80` link with `utm_campaign` and a fragment are all gone (0, 0, 0); `:8443` and `/best-of-nairobi-2` stay (1, 1); anon no longer sees the chip (0); the sheet returns null; the untouched chip stays `strong`; new `https://` and `https://www....:443` links to the page are refused (55000); another page is accepted. Patterns typed `https://press.example:443/best` and `www.press.example:443/y` remove the plain links. pgTAP: part 16 (1) passes.
- Round 2 major 2 (the key dropped the whole query): **fixed.** After an opt-out of `https://blog.example/?p=111`: `?p=111` and `https://www.blog.example/?utm_source=nl&p=111&gclid=1#c` go (0, 0); `?p=222` and `?p=1111` stay (1, 1) and their chip stays `strong`; a new `?p=333` link is accepted, `?fbclid=q&p=111` is refused (55000). `article.php?id=5` goes, `id=6` stays, `id=7` is accepted. Key cases: `blog.example/?p=111` = `https://blog.example?p=111`, a lone `?`, upper case with `www.` and a closing slash, parameter order, two `utm_*` parameters and `:80` all match; `:8080`, a site root against `/?p=1`, and `/a:443/b` against `/a/b` do not (all correct). pgTAP: part 16 (2) passes.

## Changes since the round 2 head (5230d05f), read

- fix2 (`git diff 5230d05f 61b0685a`): new `goodfor_url_key` (optional scheme, `www.`, default ports, query kept without `utm_*`, `fbclid`, `gclid`, sorted), a stricter link check on the table, README matching rules, pgTAP part 16. Result: correct; both round 2 majors fixed (above). The check after round 2 (`.review/pbp41b-c2.md`) recorded its minors; they are listed below, not recounted.
- Conflict resolution (`git diff 44ae7e3d f2786a2a -- . ':!.handover'`): one hunk in `supabase/tests/001_coverage_test.sql`; the markers are gone and the "fixture has rows" list holds `good_for_reports` and pex20's `activities`, `activity_sources`, `activity_field_values` once each; the five pex20 checks are kept. Result: correct; `001_coverage_test.sql` passes 1563 of 1563.
- fixm (`git diff e6a40084 origin/oracle/pbp41b -- . ':!.handover' ':!.review'`): only `supabase/tests/pbp_good_for_test.sql`; 25 setup calls that printed a bare `ok` line (7 `pg_temp.write`, 18 `pg_temp.addev`) are wrapped in `is(..., 'ok', 'setup: ...')`. Arguments unchanged (one lost space at line 431, harmless). Result: correct; pg_prove now passes 468 of 468 on the branch. Main's copy still fails the same way (parse errors, "Failed -25/443"), so main needs this file.

## Comparison with main

- `git diff origin/main origin/oracle/pbp41b -- <the six files>`: one file differs, `supabase/tests/pbp_good_for_test.sql` (fixm, 32 insertions, 31 deletions). The migration, `001_coverage_test.sql`, `012_deletion_test.sql`, `supabase/README.md` and `b25_001_rights_test.sql` are the same on both. Same result against a6ffc6bd and against today's main 5da80a5.
- Main has no commit after d9c50c18 that touches `supabase/` or `packages/ranking/` (`git log d9c50c18..origin/main -- supabase packages/ranking` is empty). The only migration on main and not on the branch is `20261206100000_g2_05_vote_keys.sql` (votes keys; touches neither retention nor accounts).
- `private.retention_sweep`: defined in b08_09, b08_19 and this migration only. The good-for body equals b08_19's word for word plus the one `good_for_reports` step (compared by diff), and no later file redefines it. Probe on both databases: a report 181 days old and one 179 days old; `private.retention_sweep() -> 'good_for_reports'` is 1 and one report is left.
- Account deletion: `private.delete_account` and `private.delete_due_accounts` were last defined in b08_19, before this migration; the `users_pbp41_deleted` trigger is present and enabled on both databases, and `012_deletion_test.sql` (which deletes an account with a good-for report and evidence) passes 49 of 49 on both.
- All eleven good-for triggers (purge, opt-out, link refusal, source switch, place and event removed and deleted, Take changed, Takes audience, user deleted) exist and are enabled on both databases.

## Other probes (all as expected, branch and main)

- Write door: an extra `caption` key 22023; `maps.app.goo.gl` and `google.co.ke` links 23514; a source named `google_r3` 23514; a paused source 55000; family 7 55000; observed an hour ahead 22023; a fact holding `www.` 23514; a plain row `ok`.
- App roles: anon and signed in cannot read `good_for_evidence` (voice_fp) or `good_for_samples` (-1); signed in cannot call `ranking.goodfor_voice`, anon cannot call `goodfor_evidence_public` (42501); the service key cannot read `private.goodfor_secret` (42501).

## Recorded minors still open (not counted)

- Round 1 minor 3: the door does not check that a family 1 or 2 Take is live, public and about the item, and takes `voice_fp` on trust.
- Round 1 minor 4: a link is allowed on families 1 to 3 and reaches the public sheet (probe: a family 1 row with a link is still written, `ok`).
- Round 1 minor 5: a paused or opted-out (not purged) source leaves its levels shown (finding 2 is the takedown case of it).
- Round 1 low 7 (file name differs from doc 21 part 10) and low 8 (purge adds no good-for counts to `purge_runs.report`).
- Round 2 minor 4 (an opt-out whose pattern exists under another scope inserts nothing; the nightly opt-out check skips `good_for_evidence`; a write racing the opt-out) and minor 5 (a curator can opt out a public suffix such as `co.ke`). The README names both as left open.
- Check 2 minor 3 (only `utm_*`, `fbclid`, `gclid` count as tracking; probe: `?mc_cid=1` still does not match the plain page) and lows 4 to 6.
- Fixed since: round 1 minor 6 (merge conflict, by resolvm), round 2 minor 3 (host forms, by fix2's link check), round 2 low 6 (README rules, by fix2).

## Tests run

Database: Docker image `supabase/postgres:17.4.1.054` (container on port 5185, started and removed by this session), plus a test-only stand-in (not committed): `auth.jwt()`, the `public`, `file_size_limit`, `allowed_mime_types`, `avif_autodetection` columns of `storage.buckets`, `realtime.messages` with a default partition, `realtime.topic()`, `realtime.send()`. pgTAP 1.2.0 from the image. Two databases copied from the image's `postgres`; every migration applied in name order (`ON_ERROR_STOP`), then `supabase/seed.sql`; each build under `timeout 900`. Runner: `supabase/pg_prove:3.36` image, each run under `timeout 900`. `b25_001_rights_test.sql` ran from a copy of the test folder with `_fixtures.psql` copied as `_b08_fixtures.psql`, as `packages/ranking/scripts/run-sql-tests.sh` does.

Branch `origin/oracle/pbp41b` 4357b343 (64 migrations and seed applied):
- `supabase/tests/pbp_good_for_test.sql`: PASS, Tests=468, 0 failed
- `supabase/tests/001_coverage_test.sql`: PASS, Tests=1563, 0 failed
- `supabase/tests/012_deletion_test.sql`: PASS, Tests=49, 0 failed
- `packages/ranking/sql-tests/b25_001_rights_test.sql`: FAIL, Tests=14, failed 2 (tests 5 and 14, finding 1)

Main `origin/main` 5da80a5 (65 migrations and seed applied), main's own copies of the files:
- `pbp_good_for_test.sql`: FAIL, 468 run against a plan of 443 ("Tests out of sequence"; fixed by fixm on the branch)
- `001_coverage_test.sql`: PASS; `012_deletion_test.sql`: PASS
- `b25_001_rights_test.sql`: FAIL, the same tests 5 and 14

Not run: the full suite (by the brief); a real Supabase stack (PostgREST column grants not exercised). No GitHub Actions.
