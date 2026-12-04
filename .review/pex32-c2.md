# pex32 targeted check 2 (fix2 against round 2 finding 1)

Check: 2
Fixed: 1
Still open: 0
Tests: pass

Finding 1 is fixed: every form the finding names is now refused at both doors, and each has a test that fails without the fix. Evidence, on a fresh scratch database (PostgreSQL 16, all 59 migrations in name order):
- `ranking.affinity_item` returns null for an event from each of the 21 named organisers and for "Test Idd Dinner" (organiser "Test Plain Co"), and for the place "Test Grace Ministry Centre" (culture, cultural-centre). `ranking.learnable_tag('kuchu-friendly')` is false for a shared tag. The control organiser "Test Stage Co" is still learned.
- `replace_affinity` writes 0 for each of them (the database cases).
- On a copy of the same database with the old matcher and the old word list put back, the database test fails exactly the 24 new cases (`Tests 24 failed | 47 passed (71)`). So every new case pins the fix.
- Old against new `ranking.is_sensitive`, over all 330 terms in six shapes each (the word, +s, +es, upper case in a sentence, hyphenated with +es, inside a snake_case slug): nothing the old matcher caught is lost. The old list is a prefix of each new group, so no word was dropped.
- Still whole-word: "Transport", "Massive", "Christopher", "Louo", "Praiseworthy" and "Udaku" are not caught; neither are "Test Holiday Bash" or "Test Ministerial Lounge". Null array, empty array, a null word, an empty word and a blank word all give false. A phrase with a plural last word ("Family Plannings") is caught. "live music" and "live-music" are still learnable tags.
- Rights unchanged: no execute on `is_sensitive`, `organiser_sensitive`, `affinity_item` and the other helpers for anon, authenticated, service_role or PUBLIC (ACL `{postgres=X/postgres}`). `replace_affinity`, `affinity_inputs` and `affinity_of` are granted to service_role only, as before.
- Speed: the new matcher is faster, not slower (1,000 calls of four words: 3.6 s new against 13.9 s old).
- Rules: only the four listed files changed. Names are made up ("Test ..."). Commits are by jenga-cloud with no assistant credit. `main` does not contain the fix.

## New

1. [major] supabase/migrations/20261207121000_pex_05_affinity.sql:30 The finding asked for "Swahili wa- plurals such as wakamba, wakikuyu, ...". The fix added only those six words, so the same form for the other listed groups is still learned as an organiser or place target. On the scratch database these all give `is_sensitive = false`: "Test Wakalenjin Night", "Test Wakisii Night", "Test Wasomali Night", "Test Waembu Night", "Test Wataita Night", "Test Wagiriama Night", "Test Waturkana Night", "Test Wateso Night", "Test Wamijikenda Night", "Test Wapokot Night", "Test Wakuria Night", "Test Wasamburu Night", "Test Waborana Night", "Test Wanandi Night". The Swahili singular is missed too ("Test Mkamba Night", "Test Mluhya Night", "Test Mkikuyu Night", "Test Mjaluo Night"), and so are the everyday Luo forms "Jaluo" and "Joluo". Fix: keep the group key in the `terms` step of `ranking.is_sensitive`, and for the ethnic group also match `'wa' || term` and `'m' || term`. Add "jaluo" and "joluo". Add one case for a wa- plural that is not among the six named words, and one for an m- singular.
2. [minor] supabase/migrations/20261207121000_pex_05_affinity.sql:26-31 Other everyday forms are still missed. Hashtags with a year or joined words: "RejectFinanceBill2024" (the 2024 hashtag itself; `ranking.norm` keeps the digits joined to "rejectfinancebill"), "OccupyParliament", "GenZ", "SabaSaba". The Swahili spelling "Iddi". Disability and health words: "Deaf", "Autistic", "Mental Wellness". The hand-over lists joined hashtags as a known limit. Fix: in `is_sensitive`, split letters from digits in the given text before matching. Add "occupyparliament", "sabasaba", "iddi", "deaf", "autistic" and "mental wellness". Put "genz" beside "gen z" for the advocate.
3. [low] packages/ranking/test/db/affinity.test.ts:295-306 The new database cases check the learner's outcome and `replace_affinity`. Because `replace_affinity` checks again, a leak in `ranking.affinity_item` alone would not fail any case. Today both doors use the same `is_sensitive`, and a direct probe shows `affinity_item` refuses every named form. Fix: add one pgTAP line asserting `ranking.affinity_item(null, <event>) is null` for a named form, and the same for the place.

## Tests

- `pnpm --filter @tonightly/ranking exec vitest run test/affinity.test.ts`: pass, `Tests 34 passed (34)`. This needed `@tonightly/geo` and `@tonightly/fixtures` built first.
- `RANKING_DB=1 pnpm --filter @tonightly/ranking exec vitest run --config vitest.db.config.ts test/db/affinity.test.ts` on the fixed scratch database: pass, `Tests 71 passed (71)`.
- The same test on a copy with the pre-fix matcher and list: `Tests 24 failed | 47 passed (71)`. All 24 failures are the new cases, as expected.
- `pg_prove supabase/tests/pex_affinity_test.sql` (search_path public, extensions): pass, `Files=1, Tests=149`, `Result: PASS`.
- Scratch setup: PostgreSQL 16 on port 5186, PostGIS 3 and pgTAP from apt, pgvector 0.8.0 built from source (apt has only 0.6, which lacks sparsevec), and a plain-table stand-in for Vault. No other suites were run.
