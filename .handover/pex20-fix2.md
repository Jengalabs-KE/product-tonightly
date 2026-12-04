Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed round 2 majors 1 to 4 in the pex_01 migration and the console; each has a test that failed before the fix.
Database: a purge or an opt-out now beats a takedown or pause reason on a hidden card; reject, correct and unpause show a card only when its facts are readable and no request holds it; a takedown hide also marks cards hidden by a pause; a domain removal runs only on the founder's `remove`.
Console: `takedown.targets`, `takedownDetail`, `listingSearch` and the picker take things to do.

Files changed:
- supabase/migrations/20261206121300_pex_01_activities.sql
- supabase/tests/pex_activities_test.sql
- apps/admin/src/contract/admin.ts
- apps/admin/src/server/data.ts
- apps/admin/src/lib/columns.ts
- apps/admin/app/(console)/takedowns/[id]/page.tsx
- apps/admin/app/(console)/takedowns/[id]/TargetPicker.tsx
- apps/admin/test/unit/contract.test.ts
- apps/admin/test/db/actions.test.ts
- apps/admin/test/db/harness.ts
- .handover/pex20-fix2.md

Wiring files touched: supabase/migrations/20261206121300_pex_01_activities.sql (edited in place), apps/admin/src/contract/admin.ts

Tests run and result (scratch PostgreSQL 16 on port 5183, PostGIS 3.4.2, pgvector 0.8.0 built from source, pgTAP, hand-made stand-ins for the Supabase roles and schemas; all 49 migrations in name order):
- pg_prove pex_activities_test.sql, 001_coverage_test.sql, 005_purge_drill_test.sql, 010_purge_guard_test.sql: pass. "All tests successful. Files=4, Tests=1833" (the review's run was Tests=1770; pex_activities_test.sql alone is now 243 tests, was 180).
- pg_prove 011_field_provenance_test.sql, 012_deletion_test.sql, b27_vendor_import_test.sql: pass. "Files=3, Tests=103".
- Before the fix the new tests failed: 25 of 242 failed on the unfixed migration (all in sections 16 and 17).
- pnpm --filter @tonightly/admin test: pass. "Tests 22 passed (22)".
- pnpm --filter @tonightly/admin typecheck: pass. pnpm --filter @tonightly/admin lint: pass.
- pnpm --filter @tonightly/admin test:db (ADMIN_TEST_DB_URL pointed at the scratch database): "Tests 1 failed | 99 passed (100)". The one failure is rights.test.ts "the app roles can call no admin function; the service key can call only the actions" (private.admin_remove_activity: expected service_role false). It fails the same way on the branch without my changes (I stashed and re-ran), so it is not caused by this part. See "What is left or risky".
- Not run: the full repo suite, the Docker `supabase test db`.

Findings:
1. fixed. pex_activities_test.sql 16a (hide, purge the title source, reject: card stays `hidden:source_purged`, anon reads 0, no document holds "secret", the purge report counts the card) and 16b (title source paused, then `correct`: card stays `hidden:source_paused`, anon reads 0, no document; unpause brings it back).
2. fixed. 16d (pause, takedown hide, unpause: card is `hidden:takedown`, then live after reject), 16e (V paused, W opted out, V unpaused: card stays hidden for `source_purged`, anon reads 0), 16f (W only paused: stays hidden until W is also unpaused, then live).
3. fixed. apps/admin/test/unit/contract.test.ts "a takedown can name a thing to do..." (contract enum, loaders and picker) and apps/admin/test/db/actions.test.ts "a thing to do can be a target; saving the same list again keeps it; reject shows it again".
4. fixed. pex_activities_test.sql section 17 (curator `hide`, `correct`, `remove` with a domain opt-out delete no link and pause no source; the new-link block still refuses; the founder's `remove` still removes and pauses) and 17b (curator refused `co.ke` with 42501, also as a link in capitals; the founder may).

Self-check against the brief:
- Hide, purge title source, reject: card hidden, anon 0, no document, report counts it: tests 16a.
- Paused title source and `correct`: not served: 16b.
- Pause, takedown hide, unpause: stays `hidden:takedown`: 16d.
- V paused, W opted out or paused, V unpaused: stays hidden; with all four facts readable it goes live: 16e, 16f.
- Reject of an ordinary takedown with facts readable shows the card: 16c, and the older test that rejects card n(23).
- Console accepts an activities target, loaders return it, saving keeps it: contract.test.ts and actions.test.ts.
- Curator `hide` or `correct` with a domain opt-out deletes nothing and pauses nothing; the link block refuses: section 17.
- Curator cannot use a public suffix; founder `remove` with a domain opt-out removes: 17b and 17.
- Place and event takedowns as before: coverage, purge, admin tests above all pass; the older sections 8 to 15 of pex_activities_test.sql pass.

Known limits:
- Test changed (finding 4): in pex_activities_test.sql section 15 the line that asserted "a curator's opt-out removed the activity links on that domain" now asserts that a curator's opt-out pauses no source (the card on that domain was removed, so its link goes with it either way). No other older expectation was changed.
- Public suffixes are found by a pattern (a name with no dot, `co|com|org|net|gov|edu|ac|or|ne|go|sc|me|...` plus a two-letter code, and a few generic top-level names), not the full public suffix list. A suffix outside the pattern is not caught.
- A card hidden for `source_paused` stays hidden on unpause while any takedown request that names it is open, even one still in `received` (not hidden). If that request is later rejected without a hide, the card stays `hidden:source_paused` until the source is paused and unpaused again, or a person shows it.
- A takedown hide marks only cards hidden for `source_paused`. A card hidden for another reason (purge, domain removal, stale) is listed in the audit row as already hidden and is not changed; a reject therefore never shows it.
- Minors 5, 6, 7 of the review are not touched (as the brief says).

What is left or risky:
- apps/admin/test/db/rights.test.ts fails on a stack where the pex_01 migration is applied: it expects only B21's action functions to be callable by `service_role`, and the pex migration grants execute on `private.admin_remove_activity`, `activity_remove_by_domain`, `activity_takedown`, `activity_recompute_fields` and `ranking.refresh_activities` to `service_role` on purpose (jobs for the service key). Fix needed in apps/admin/test/db/rights.test.ts: add those names to the allowed list for `service_role`. I did not change it because the brief says never to weaken an older test. It is not in this part's findings.
- apps/admin/test/db/harness.ts now re-applies the three functions the pex migration redefines after B21's migrations (only when `public.activities` exists), because B21's re-apply put the old versions back and hid the activities target from the db tests.
- The full-repo suite and Docker `supabase test db` (PostgreSQL 17) were not run.

## Founder said
nothing
