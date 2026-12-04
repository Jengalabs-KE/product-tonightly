Status: finished
Model and effort I ran as: Sonnet 5.5, high

What I did: built learned affinity, seen history, hides, venue follows and the sensitive list in one migration, with the switch OFF.
Added `affinity.ts` (learn, re-learn one person, read, lift Explore candidates) and exported it.
Added unit, database and pgTAP tests. Nothing pushed, nothing deployed.

Files changed:
- supabase/migrations/20261207121000_pex_05_affinity.sql (new)
- packages/ranking/src/affinity.ts (new)
- packages/ranking/src/index.ts
- packages/ranking/sql-tests/b25_001_rights_test.sql (three new service-key functions added to the allowed list)
- packages/ranking/test/affinity.test.ts (new)
- packages/ranking/test/db/affinity.test.ts (new)
- supabase/tests/pex_affinity_test.sql (new)

Wiring files touched: supabase/migrations/20261207121000_pex_05_affinity.sql; packages/ranking/src/index.ts

Tests run and result (private databases, dropped afterwards):
- `pnpm --filter @tonightly/ranking test`: pass. "Test Files  11 passed (11)", "Tests  226 passed (226)"
- `pnpm --filter @tonightly/ranking test:db`: pass. "Test Files  7 passed (7)", "Tests  82 passed (82)"
- `bash packages/ranking/scripts/run-sql-tests.sh` (test:sql): pass. "total 213 checks, 0 failed, 0 files with problems"
- `bash packages/ranking/scripts/run-sql-tests.sh supabase/tests`: one failure that was there before. "total 2973 checks, 1 failed, 1 files with problems"
  - `FAIL 015_b09_api_test.sql: 34 ok, 1 not ok` / "not ok 14 - the service key makes an account anchor".
  - Same line on a database built without this change: "total 2873 checks, 1 failed, 1 files with problems".
  - pex_affinity_test.sql 84 checks, 001_coverage 1496, 006_data_rights_retention 70, 012_deletion 47: all pass.
- `pnpm --filter @tonightly/ranking typecheck` and `lint`: pass (no messages).

Self-check against the brief:
- 3 saved live-music events, live music higher tonight: test/affinity.test.ts "sees live music higher tonight"; from real rows in test/db "puts live music higher tonight".
- Same lift in every window: test/affinity.test.ts "gets the same lift in the %s window", one case per EXPLORE_WINDOWS entry.
- Consent off, order equals non-personal order: "with consent off the order equals the non-personal order item for item".
- Switch at default, personalisation OFF: "with the switch at its default..." (unit and database), "the migration ships the switch off...", pgTAP "the switch ships OFF".
- No or withdrawal deletes at once, re-learn writes nothing: pgTAP "a withdrawal deletes their affinity and seen rows at once"; database test "a withdrawal deletes affinity and seen rows at once, and re-learn then writes nothing".
- Account deletion: pgTAP "deleting the account deletes affinity and seen history" and "...and hides and place follows".
- Nothing sensitive learned: database test "a saved halal place and a faith event write no row", plus nine more cases and the database's refusal of a sensitive target.
- Hides remove the item, consent on or off: test/affinity.test.ts "remove the item with consent %s".
- Each signal with a table feeds affinity: database test, one case per signal (save, three Take grades, plan win, RSVP plan, party, visit, follow, hide) and the parsed Ask. `ask_texts` is renamed away during the Ask case; a grep test and a pgTAP check show the affinity code never names it.
- Export has the new rows: pgTAP "the export has their affinity / seen history / hides / follows".
- Fixtures hold no real people: invented "Test ..." names; test "these fixtures hold no real people".
- Hand-over finished and committed: this file.

Known limits:
- Stricter than doc 20 part 6: a place or event that carries ANY sensitive word or tag teaches nothing at all. A restaurant tagged halal or gluten-free teaches nothing, not even its area.
- Sensitive matching reads names, categories, tags, titles, organisers, performers and venue text. It does not read descriptions. A sensitive venue that says so in none of those is not caught.
- It matches words, mostly English with a few Swahili, so some harmless names are skipped too (for example a name with "pride" or "recovery").
- The sensitive list is a first draft for the advocate to check.
- With the switch off, re-learn writes nothing. After it is turned on, everyone with a yes needs one re-learn before any order is personal.
- The code folds accents slightly differently from the database (letters such as "ø"). The effect is a missed match, never a wrong one.
- A listing that is hidden (not removed), for example by a source purge, keeps its hides, follows and learned rows. Merged places are not repointed.
- Hiding a place does not hide the events held there. Hiding a thing to do removes it but teaches nothing.
- Visits count as a signal (doc 20's consent map names them), though the brief's list did not.
- `item_hides` names the item as place_id, event_id or activity_id (as `saves` does), not as "kind and item".

What is left or risky:
- Added beyond the brief: `ranking.affinity_of(person)` and `readAffinity`. No role can read `ranking.affinity`, so without it the Explore route could not order anything. It returns no score unless switch and consent are both on.
- Out of scope, not built: hides and follow API routes; nightly and 5-minute re-learn job; 30-day seen-history sweep; "why" reasons (pex34); `GET /explore` (pex35).
- Writing `item_seen` from a route is not built. No role has rights on the table, so that part needs a new database function (the table already refuses rows without a yes).
- pex35 must put `tags`, `placeId` and `organiser` on its candidates (ExploreCandidate has none), pass the person's hides, and decide whose hides apply to a Plan request.
- No table yet, so not a signal: organiser follows (promoter accounts), things to do. Friends' activity is deliberately not learned.
- pex20 (things to do) must add the `activity_id` foreign keys on `item_hides` and `ranking.item_seen`, and delete rows for a removed activity.
- `015_b09_api_test.sql` check 14 fails without this change too; not fixed here.

## Founder said
nothing
