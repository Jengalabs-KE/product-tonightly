Status: finished
Model and effort I ran as: Sonnet 5.5, high

What I did: copied the seven files of the finished pex32 build (d6c6ed73) onto this branch, unchanged, and committed them (2453354c).
Re-ran the tests with the database. No code needed fixing and no scope was added. The personalisation switch is still OFF.
Nothing pushed, nothing merged, nothing deployed.

Files changed:
- supabase/migrations/20261207121000_pex_05_affinity.sql (new)
- packages/ranking/src/affinity.ts (new)
- packages/ranking/src/index.ts
- packages/ranking/sql-tests/b25_001_rights_test.sql
- packages/ranking/test/affinity.test.ts (new)
- packages/ranking/test/db/affinity.test.ts (new)
- supabase/tests/pex_affinity_test.sql (new)
- .handover/pex32-build2.md (this file)

Wiring files touched: supabase/migrations/20261207121000_pex_05_affinity.sql; packages/ranking/src/index.ts

Tests run and result (4 Dec 2026, through the heavy gate; own databases, dropped afterwards):
- `pnpm --filter @tonightly/ranking test`: pass. "Test Files  11 passed (11)", "Tests  226 passed (226)"
- `pnpm --filter @tonightly/ranking test:db`: pass. "Test Files  7 passed (7)", "Tests  82 passed (82)"
- `pnpm --filter @tonightly/ranking test:sql`: pass. "total 213 checks, 0 failed, 0 files with problems"
- `bash packages/ranking/scripts/run-sql-tests.sh supabase/tests`: only the known failure. "total 2973 checks, 1 failed, 1 files with problems"
  - `FAIL 015_b09_api_test.sql: 34 ok, 1 not ok` / "not ok 14 - the service key makes an account anchor"
  - pex_affinity_test.sql: 84 checks pass.
  - Same command on unchanged origin/main (16c15746), own database: "total 2873 checks, 1 failed, 1 files with problems", same file and same line.
- `pnpm --filter @tonightly/ranking typecheck` and `lint`: pass (no messages).
- Wider check from CLAUDE.md rule 11, `pnpm turbo run lint typecheck --filter=...[origin/main]`: pass. "Tasks:    18 successful, 18 total"
- API tests, because the API depends on ranking:
  - On this branch (base 3e2236e0): FAILED. Scenario walks under apps/api/test/scenarios failed (seen: shapes-bc 11 failed, sc-05 2 failed, sc-01 3 failed; the output was cut, so I have no total).
  - On a scratch copy of origin/main 16c15746 with these seven files laid over it: pass. "Test Files  48 passed (48)", "Tests  513 passed | 15 expected fail (528)"
  - The two trees differ only in apps/api/test/scenarios/driver.ts and sc-05.test.ts (main's commit "plan scenario walks follow the lock timers"). So I read the failures as the older base, not this change. I did not run the API tests on 3e2236e0 without this change.

Migration version: free. `git fetch origin` then `git ls-tree --name-only origin/main supabase/migrations/` (origin/main = 16c15746). The newest is 20261207120600; nothing holds 20261207121000. No rename.
```
supabase/migrations/20261129000000_schema_v0.sql
supabase/migrations/20261130100000_b08_01_foundation.sql
supabase/migrations/20261130100100_b08_02_reference_and_people.sql
supabase/migrations/20261130100200_b08_03_places.sql
supabase/migrations/20261130100300_b08_04_events.sql
supabase/migrations/20261130100400_b08_05_crews_plans.sql
supabase/migrations/20261130100500_b08_06_bookings_payments.sql
supabase/migrations/20261130100600_b08_07_takes_social_messaging.sql
supabase/migrations/20261130100700_b08_08_ops_agents_analytics.sql
supabase/migrations/20261130100800_b08_09_data_jobs.sql
supabase/migrations/20261130100900_b08_10_reference_seed.sql
supabase/migrations/20261130101000_b08_11_b05_site_forms.sql
supabase/migrations/20261130101100_b08_12_b02_discovery.sql
supabase/migrations/20261130101200_b08_13_b11_areas.sql
supabase/migrations/20261130101300_b08_14_rights.sql
supabase/migrations/20261130101400_b08_15_review_profile_guards.sql
supabase/migrations/20261130101500_b08_16_review_plan_privacy.sql
supabase/migrations/20261130101600_b08_17_review_source_switch.sql
supabase/migrations/20261130101700_b08_18_review_field_provenance.sql
supabase/migrations/20261130101800_b08_19_review_deletion.sql
supabase/migrations/20261130101900_b08_20_review_payments.sql
supabase/migrations/20261130102000_b08_21_review_small_guards.sql
supabase/migrations/20261130110000_b09_01_api.sql
supabase/migrations/20261130120000_b32_warehouse.sql
supabase/migrations/20261201120000_b25_01_search_docs.sql
supabase/migrations/20261201120100_b25_02_search.sql
supabase/migrations/20261201120200_b25_03_feeds.sql
supabase/migrations/20261201120300_b25_04_taste_embeddings_rights.sql
supabase/migrations/20261202120000_b24_01_notify.sql
supabase/migrations/20261202130000_b31_01_parties.sql
supabase/migrations/20261202130100_b31_02_submissions.sql
supabase/migrations/20261202140000_b22_01_whatsapp.sql
supabase/migrations/20261202150000_b30_01_takes_trust.sql
supabase/migrations/20261202160000_b24_02_notify_whatsapp_outbox.sql
supabase/migrations/20261202170000_b21_01_admin_actions.sql
supabase/migrations/20261202180000_founder_decisions_30nov.sql
supabase/migrations/20261203120000_b46_01_buzz.sql
supabase/migrations/20261203121000_b26_01_discovery_live.sql
supabase/migrations/20261203122700_b27_01_vendor_import.sql
supabase/migrations/20261203123000_b46_02_buzz_hourly.sql
supabase/migrations/20261203130000_b28_01_tilly_live.sql
supabase/migrations/20261203130100_b46_03_buzz_first_seen.sql
supabase/migrations/20261204120000_b42_01_night_squareup_storage.sql
supabase/migrations/20261204130000_g2_01_group_loop.sql
supabase/migrations/20261204130100_g2_02_holds_approvals.sql
supabase/migrations/20261204130200_g2_03_swap_cancel_gate.sql
supabase/migrations/20261205120000_g4_01_self_booking.sql
supabase/migrations/20261205130000_plfeeds_event_collections.sql
supabase/migrations/20261205150000_g2_04_review_fixes.sql
supabase/migrations/20261206121000_pex_02_dayparts.sql
supabase/migrations/20261206121100_lo_01_linkout_counts.sql
supabase/migrations/20261206121200_g3_01_pilot_events.sql
supabase/migrations/20261206130000_pltrend_01_trending_now.sql
supabase/migrations/20261206160000_pltrend_02_trending_schedule.sql
supabase/migrations/20261206160100_pltrend_03_inputs_people_rsvp.sql
supabase/migrations/20261207100000_b46_04_buzz_tracking_plan.sql
supabase/migrations/20261207120500_pex_07_consent_switch.sql
supabase/migrations/20261207120600_pex31_for_you_consent.sql
```

Self-check against the brief (each test named ran and passed today; I also read the code and tests):
- 3 saved live-music events, live music higher tonight: test/affinity.test.ts "sees live music higher tonight"; from real rows, test/db "puts live music higher tonight".
- Same lift in every window: test/affinity.test.ts "gets the same lift in the %s window", run once per EXPLORE_WINDOWS entry (six).
- Consent off equals the non-personal order: "with consent off the order equals the non-personal order item for item" (same objects, same order, every window).
- Switch at default, no personal order even with consent on: "with the switch at its default, personalisation is OFF..." (unit and database); "the migration ships the switch off"; pgTAP "the switch ships OFF".
- A "no" or withdrawal deletes affinity and seen rows at once, re-learn writes nothing: pgTAP "a withdrawal deletes their affinity and seen rows at once"; test/db "a withdrawal deletes affinity and seen rows at once, and re-learn then writes nothing".
- Account deletion: pgTAP "deleting the account deletes affinity and seen history" and "...and hides and place follows".
- Nothing sensitive learned: test/db "a saved halal place and a faith event write no row", nine more cases, two organiser cases, and the database refusing a sensitive target it is handed.
- Hides remove the item, consent on or off: test/affinity.test.ts "remove the item with consent %s".
- Each signal with a table feeds affinity, `ask_texts` never read: test/db one case per signal and the parsed Ask (with `ask_texts` renamed away); the grep test; pgTAP "no affinity function reads the typed words". The only mention in the migration is the data export, copied from its one earlier definition.
- Export has the new rows: pgTAP "the export has their affinity / seen history / hides / follows".
- No real people in fixtures: test "these fixtures hold no real people". That test covers the unit fixtures only; I read the database and pgTAP fixtures and they use invented "Test ..." places and test persons.
- Migration version free: the output above.
- Hand-over finished and committed: this file.

Known limits (carried from the first part's hand-over):
- Stricter than doc 20 part 6: a place or event that carries ANY sensitive word or tag teaches nothing at all. A restaurant tagged halal or gluten-free teaches nothing, not even its area.
- Sensitive matching reads names, categories, tags, titles, organisers, performers and venue text. It does not read descriptions. A sensitive venue that says so in none of those is not caught.
- It matches words, mostly English with a few Swahili, so some harmless names are skipped too (for example "pride" or "recovery").
- The sensitive list is a first draft for the advocate to check.
- With the switch off, re-learn writes nothing. After it is turned on, everyone with a yes needs one re-learn before any order is personal.
- The code folds accents slightly differently from the database (letters such as "ø"). The effect is a missed match, never a wrong one.
- A listing that is hidden (not removed), for example by a source purge, keeps its hides, follows and learned rows. Merged places are not repointed.
- Hiding a place does not hide the events held there. Hiding a thing to do removes it but teaches nothing.
- Visits count as a signal (doc 20's consent map names them), though the first part's brief list did not.
- `item_hides` names the item as place_id, event_id or activity_id (as `saves` does), not as "kind and item".

Noticed in this re-read (not changed):
- A Take the person tagged with a sensitive word is skipped, but a save of the same place still teaches if the place's own words are not sensitive.
- Doc 20 part 7 says the owner reads and writes their own hides and follows. In the build a person can only read them; the API writes them with the service key.

What is left or risky:
- Collect onto current main. On the older base 3e2236e0 the API scenario walks fail (see Tests); with current main's two test files they pass.
- Added beyond the first brief: `ranking.affinity_of(person)` and `readAffinity`. No role can read `ranking.affinity`, so without it the Explore route could not order anything. It returns no score unless switch and consent are both on.
- Out of scope, not built: hides and follow API routes; nightly and 5-minute re-learn job; 30-day seen-history sweep; "why" reasons (pex34); `GET /explore` (pex35).
- Writing `item_seen` from a route is not built. No role has rights on the table, so that part needs a new database function (the table already refuses rows without a yes).
- pex35 must put `tags`, `placeId` and `organiser` on its candidates (ExploreCandidate has none), pass the person's hides, and decide whose hides apply to a Plan request.
- No table yet, so not a signal: organiser follows (promoter accounts), things to do. Friends' activity is deliberately not learned.
- pex20 (things to do) must add the `activity_id` foreign keys on `item_hides` and `ranking.item_seen`, and delete rows for a removed activity.
- `015_b09_api_test.sql` check 14 fails on unchanged main too; not fixed here.
- Live only after the advocate has checked the consent words (decision D7). The switch stays off until then.

## Founder said
nothing
