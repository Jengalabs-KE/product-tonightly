Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium (as set by the brief)
What I did: Fixed the one major of review round 1. A tag is now learned only if it is a shared tag or a category, at both doors.
The sensitive list is wider (faith, health, sex or sexual orientation, ethnic or community, politics). Added tests; they failed first (12), then passed.

Files changed:
- supabase/migrations/20261207121000_pex_05_affinity.sql (new `ranking.learnable_tag`, used by `affinity_item` and `replace_affinity`; wider word list)
- supabase/tests/pex_affinity_test.sql
- packages/ranking/test/db/affinity.test.ts
- .handover/pex32-fix1.md

Wiring files touched: supabase/migrations/20261207121000_pex_05_affinity.sql

Tests run and result (heavy commands through the gate):
- `vitest run test/affinity.test.ts` (packages/ranking): pass, "Test Files 1 passed (1), Tests 34 passed (34)"
- `RANKING_DB=1 vitest run --config vitest.db.config.ts test/db/affinity.test.ts` (own database tonightly_b25_pex32fix1): pass, "Test Files 1 passed (1), Tests 47 passed (47)". Before the fix: "Tests 12 failed | 35 passed (47)".
- supabase/tests/pex_affinity_test.sql (fresh database from the Supabase image): pass, 1..112, no "not ok"
- supabase/tests 001, 006, 012 (same database): pass, 1..1496, 1..70, 1..47, no "not ok"
- `run-sql-tests.sh` (packages/ranking/sql-tests): pass, "total 213 checks, 0 failed, 0 files with problems"
- `pnpm --filter @tonightly/ranking typecheck`: pass. `pnpm --filter @tonightly/ranking lint`: pass.
- Not a result for this change: `run-sql-tests.sh supabase/tests` on the stand-in database (after the DB tests had loaded fixtures into it) showed 4 "not ok" in 002 and stopped at 003. I did not run it on the unchanged base. I ran the files above on the real-image database instead.
- My two test databases were dropped afterwards.

Self-check against the brief:
- Shown cases neither produced nor accepted: tests "a community organiser", "a party organiser", "a church-run crew...", 'the subcategory "praise"', 'the subcategory "maandamano"' in test/db/affinity.test.ts. Each checks the re-learn rows and that `replace_affinity` writes 0. The review says "six" but names five targets; I covered those five.
- Tag only from `public.tags` (status shared) or a category: tests "an unknown free-text subcategory is not a tag" and "a pending tag is not learned".
- Organiser only after the same check, including their other listings: the church-run crew test, and the five group tests.
- One Kenyan example per group refused: the `it.each` "faith / health / sex or sexual orientation / ethnic or community / politics".
- Ordinary live music and organiser still learned: test "an ordinary live-music listing and organiser are still learned..." plus the 3-saved-live-music test (database), and the existing learner tests in test/affinity.test.ts (unit, unchanged).
- Personalisation switch: still ships off; tests turn it on only inside rolled-back transactions.
- Hand-over finished and committed: this file.

Known limits:
- A word list cannot catch everything. Organiser names are still free text. A church, community or party group whose name and listings hold no listed word is still learned (for example a church known only by a brand name such as "Mavuno" with no faith word in any listing).
- The check reads titles, categories, subcategories, organiser, venue, performers and place words. It does not read event descriptions.
- We now learn less. Subcategories that are not shared tags (for example lounge, karaoke, comedy, quiz, jazz, club) are no longer learned as tags. The category, place, organiser and area still are. If these should count, add them to `public.tags` as shared tags (a founder or product choice).
- Whole-word matching also blocks some ordinary names: mass, holy, revival, meru, embu, kamba, kuria, trans (Trans Nzoia), jubilee, wiper, bishop, sheikh, anxiety, kesha. An item that hits the list teaches nothing at all.

What is left or risky:
- For the advocate to check: the whole list in `app_config` `ranking.sensitive`, including the new community, party, faith, health and sex words.
- Left off on purpose, for the advocate to decide: swahili, indian, asian (also cuisines or languages); christmas, easter, lent, choir (many ordinary events); dawa (also a cocktail); "youth league" on its own (also sport).
- The list is written by hand and party names change; it needs an owner.
- A database that already ran the earlier version of this migration keeps the old list and needs a reset (the migration is not on main).
- The review's minors and lows (findings 2 to 7) are not touched.

## Founder said
nothing
