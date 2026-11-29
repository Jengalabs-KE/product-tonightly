# Local database (Supabase)

Postgres 17 with PostGIS and pgvector, plus Auth, Storage, Realtime and Studio, all in Docker.

## Run it

```bash
pnpm db:start      # starts the stack, every port on 127.0.0.1 only
pnpm env:local     # writes .env.local files with the local URL and keys
pnpm db:reset      # rebuilds the database from supabase/migrations (wipes local data)
pnpm import:nairobi  # loads Nairobi places again after a reset
pnpm exec supabase test db   # runs the policy, purge and data-rights tests in supabase/tests
pnpm db:stop
```

Always start with `pnpm db:start`, not `supabase start` on its own. The plain CLI binds ports to all
network interfaces; our script makes the Docker network bind to 127.0.0.1 and stops the stack if any
port is exposed.

| What | Address |
|---|---|
| API (REST, Auth, Storage) | http://127.0.0.1:54421 |
| Postgres | postgresql://postgres:postgres@127.0.0.1:54422/postgres |
| Studio | http://127.0.0.1:54423 |
| Mail test inbox | http://127.0.0.1:54424 |

## Schema v1 (B08)

Schema v1 is `plan/02-data-model.md` as migrations. It extends B01's schema v0 in place, so the
ingest loader and the web map keep working.

| File | What it holds |
|---|---|
| `20261129000000_schema_v0.sql` | B01: places, sources, events, users, crews, plans, pitches, votes, takes, saves, map reads |
| `…100000_b08_01_foundation.sql` | Deny-by-default grants, history trigger, append-only and hash-chain triggers, chain check |
| `…100100_b08_02_reference_and_people.sql` | Cities, areas, categories, tags, `app_config`; accounts, profiles, sensitive profile, consent, devices, follows, blocks, staff roles, data requests, `audit_log` |
| `…100200_b08_03_places.sql` | Sources, per-field values, external IDs, ratings, review excerpts, photos, menus, tags, stats, claims, venue staff, opt-ins, deals |
| `…100300_b08_04_events.sql` | Series, events, sightings, sessions, venue changes, submissions |
| `…100400_b08_05_crews_plans.sql` | Crews, Plans, members, availability, private needs, pitches, votes, results, chat, parties; `plan_vote_totals` and `plan_pitches` views |
| `…100500_b08_06_bookings_payments.sql` | Bookings, booking events (audit), messages, approvals, timers, Square up, payment intents, payment events (audit), refunds, deposit rules; `venue_bookings` view |
| `…100600_b08_07_takes_social_messaging.sql` | Takes, media, drafts, reactions, comments, venue replies, visits, saves, lists, reports, moderation, notifications, WhatsApp |
| `…100700_b08_08_ops_agents_analytics.sql` | Discovery runs, candidates, verification queue, spot checks, merges, field reports, takedowns, opt-outs, demand, purge runs, agent runs and `agent_actions` (audit), pauses, usage, budgets, caches, evals, `events_raw` (by day), `pseudo.pseudonym_keys`; `my_agent_actions` view |
| `…100800_b08_09_data_jobs.sql` | Winning values, purge by source, review-text clean-up, retention sweep, audit trim, opt-out check, personal data map, data export, account deletion |
| `…100900_b08_10_reference_seed.sql` | Nairobi, the nine launch areas (names only), categories, tags, `app_config` launch values |

`seed.sql` is empty on purpose: reference data is a migration because staging and production need it,
and test people live only inside the tests.

### Safe by default

- Row-level security is on for every table. The app roles (`anon`, `authenticated`) get **no** table
  or function rights unless a migration grants them. This also holds for tables added later: Supabase's
  automatic grants are switched off for migrations, so **a new table is invisible until you grant it**.
- Clients never hold power. Almost every write goes through the API with the service key. The only
  tables a signed-in user may write directly are their own `user_profiles`, `user_sensitive`, `saves`
  and `notification_prefs`, and four columns of their own `users` row (first name, photo, city, language).
- Signed-out visitors can read only public listing data (live places, events, deals, public Takes,
  public lists, reference data, public settings, public profiles).
- Some columns are never readable by the apps: `pitches.pitched_by` (use the `plan_pitches` view),
  `party_details.private_address_enc`, and payment provider references and receipt hashes.
- Views that filter on purpose: `public_profiles`, `plan_vote_totals`, `plan_pitches`, `venue_bookings`,
  `my_agent_actions`. They run as their owner, so each one checks who is asking itself.
- Policy helpers (`private.is_plan_member` and friends) answer only yes or no about the caller. The
  jobs (`private.purge_source`, `private.delete_account`, `private.export_user_data`,
  `private.retention_sweep`, `private.use_approval`) are for the service key only.

### Who sees what (plan/01 section 6.2)

| Data | Read | Write |
|---|---|---|
| Live places, events, deals, public Takes and lists | Everyone | API, discovery writer |
| Hidden or candidate listings, sources, field values, raw source facts | Staff | API |
| Account row | Owner; ops, moderators and the founder for support | API; owner for four columns |
| Public profile | Everyone, minus blocked pairs | Owner (`user_profiles`) |
| Sensitive profile | **Owner only** (no staff policy) | Owner |
| Crew, Plan, members, chat, results | Members (approved) | API |
| Private needs | **Owner only**, not even the organiser | API |
| Votes | Your own; everyone's only with open voting on; totals for members through `plan_vote_totals` | API |
| Pitches | Members; the pitcher only through `plan_pitches` when allowed | API |
| Bookings | Plan members; organiser for venue messages; venue staff through `venue_bookings` | API |
| Payments | Payer and organiser (status and amount) | API |
| Private parties | Host, co-hosts, accepted guests; the address never | API |
| Queues, moderation, takedowns, agent logs | Staff by role | API |
| Audit tables | Staff (ops, founder); users see their own through `my_agent_actions` | Insert only, for everyone |

### History and audit

- Tables marked **H** in plan/02 (`app_config`, `sources`, `places`, `menus`, `deals`, `events`,
  `deposit_rules`, `takes`) have a `<table>_history` twin. A trigger stores the old row as JSON with
  `valid_from`, `valid_to` and who changed it. Who changed it is `auth.uid()`, or the user the API
  names with `select set_config('tonightly.actor', '<uuid>', true)`.
- Audit tables (`agent_actions`, `booking_events`, `payment_events`, `audit_log`) are append-only for
  everyone, the service key and the database owner included. Each row holds the SHA-256 of the row
  before it, so a gap or an edit shows: `select private.verify_chain('agent_actions')` returns null when
  the chain is whole, or the first broken row. They have no foreign keys, so they outlive what they
  describe. After 7 years the sweep removes the oldest rows and leaves an anchor in `audit_anchors`.
- `consents`, `venue_changes` and `user_approvals` are append-only too (an approval may only be marked
  used, once, before it expires).

### Data jobs

| Job | Call | Notes |
|---|---|---|
| Purge by source | `select private.purge_source('<source id>', '<takedown id or null>')` | Pauses the source, deletes its rows everywhere, recomputes winning values, hides listings with no source left, clears embeddings and cached answers, tombstones the warehouse, writes `purge_runs` and the audit log. Returns the report. |
| Winning values | `select private.recompute_place_fields('<place id>')` | Venue claim, our checks, open data, partner, public page, vendor; then confidence, then date. Vendor import (B27) calls this after a load. |
| Review-text switch | flip `app_config` `vendor_review_text` for a country or city | Hidden at read time at once. `private.delete_switched_off_excerpts()` deletes them later (part of the sweep). |
| Retention sweep | `select private.retention_sweep()` nightly | Applies every "kept for" rule in plan/02 and returns rows removed per table. |
| Account deletion | `select private.delete_account('<user id>', keep_takes)` | Removes or anonymises Takes, deletes the account and sign-in, the pseudonym key and everything linked. Proof records keep a bare ID that links to nothing (`private.user_columns()` lists them). |
| Data export | `select private.export_user_data('<user id>')` | One JSON document from every column in the personal data map. |
| Opt-out check | `select * from private.optout_violations()` | Should return no rows. |
| Analytics partitions | `select private.ensure_events_raw_partitions(7)` | The sweep calls it; the worker may too. |

### Tests

`supabase/tests` (pgTAP, run with `supabase test db`), all inside a rolled-back transaction with
made-up people (`_fixtures.psql`):

- `001_coverage_test.sql`: every table and view, each wrong role. Signed out and signed in as a stranger,
  every insert, update and delete fails; signed out, every non-public table is refused; a stranger sees
  no row about anyone else in any non-public table. Grants and callable functions match the plan exactly.
- `002` to `004`: row-by-row rules (members, organisers, hosts, venue staff, each staff role), the
  review-text switch, approvals, payments, audit chains and tamper detection.
- `005_purge_drill_test.sql`: the purge drill on fixture data.
- `006_data_rights_retention_test.sql`: export, deletion (both Take choices) and the retention sweep.

### Renamed from schema v0

For `packages/core` and anyone reading v0 columns: `users.display_name` → `first_name`,
`users.avatar_url` → `photo_path`, `places.price_level` → `price_band`, `plans.created_by` →
`organiser_id` (`plans.starts_at` dropped for `plan_date` and windows), `pitches.by_concierge` →
`by_tilly`, `takes.user_id` → `author_id`, `takes.rating` → `overall` (half steps), `events.price_from`
→ `price_from_minor`, `events.source` and `source_id` dropped for `event_sources`. Vote values are now
`love`, `in`, `maybe`, `pass` (v0's `yes` → `in`, `no` → `pass`). Plan statuses follow plan/02.

### For later workstreams

- Add **new** migration files only, named with your ID (`…_b25_search.sql`). Do not edit B08's files.
- Grant what you need explicitly, with a policy, and add the table to the lists in
  `tests/001_coverage_test.sql` if it is meant to be public or user-writable.
- The vector index on `places.embedding` and `events.embedding` waits for B25: the size depends on the
  embedding model chosen at the bake-off.
- Area polygons are empty until B11 merges; places get their city from the Nairobi box meanwhile.
