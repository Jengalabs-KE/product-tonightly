Status: finished
Model and effort I ran as: opus, medium

What I did: New API module `venue` serves the three listing routes (read, change, "still right"); answers are stored as the `venue` source in `place_field_values`, then `private.recompute_place_fields` runs, so the venue's value wins and a cleared field falls back. The venue page marks those three routes live. Discovery files a `partner_feed` source as type and licence `partner`, credited by its name, and refuses an enabled one without a name and a written-agreement reference.

Files changed:
- apps/api/src/modules/venue/contract.ts (new): zod schemas and the `venueListingRoutes` table
- apps/api/src/modules/venue/rules.ts (new): field checks, field-to-stored-field map, source labels, stale fields
- apps/api/src/modules/venue/listing.ts (new): access rule, read, change, confirm (one transaction each, service key)
- apps/api/src/modules/venue/index.ts (new): `mountVenue` (live session, members only, rate limits, answer checked against the contract)
- apps/api/src/app.ts (wiring)
- apps/api/test/venue-listing-rules.test.ts (new, pure)
- apps/api/test/contract/venue-listing.test.ts (new, database; owed)
- apps/api/test/route-table.test.ts (one new check for the venue routes)
- apps/web/app/(venue)/_lib/routes.ts, _lib/types.ts (comments), README.md
- apps/web/app/(venue)/_tests/client.test.ts, contract-drift.test.ts, mock.test.ts
- services/discovery/src/discovery/config.py, writer.py, config/cities/nairobi.toml (commented example only), README.md
- services/discovery/tests/test_partner_feeds.py (new)

Wiring files touched: apps/api/src/app.ts (import, `extraRouteTables.venue`, `mountVenue(app, deps)` in buildApp). No migration: the API writes as `service_role`, which already has the table rights and execute on `private.recompute_place_fields` (b08_14), so `supabase/migrations/20261209141000_ps2010_01_venue_listing.sql` was not created.

Tests run and result:
- `pnpm install --frozen-lockfile`: pass
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/venue-listing-rules.test.ts`: pass
   Test Files  1 passed (1)
        Tests  18 passed (18)
- `pnpm --filter @tonightly/web exec vitest run -c "app/(venue)/_tests/vitest.config.ts"`: pass
   Test Files  5 passed (5)
        Tests  67 passed (67)
- in services/discovery, `uv run pytest`: pass
   616 passed, 83 skipped in 9.03s   (the 83 skipped are the Postgres tests, no DISCOVERY_TEST_DATABASE_URL here)
- Extra, no database touched: `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/route-table.test.ts`: pass
   Test Files  1 passed (1)
        Tests  11 passed (11)
- `pnpm turbo run lint typecheck --filter=@tonightly/api --filter=@tonightly/web`: turbo cannot start any task in this container ("unable to spawn child process: Exec format error (os error 8)", on its build step for @tonightly/geo and @tonightly/ui-web, before any of my code). This is the container, not the code. I ran the same package scripts directly instead:
   `pnpm --filter "@tonightly/api^..." --filter "@tonightly/web^..." run build`: Done
   `pnpm --filter @tonightly/api --filter @tonightly/web run typecheck`: apps/api typecheck: Done, apps/web typecheck: Done (no errors)
   `pnpm --filter @tonightly/api --filter @tonightly/web run lint`: apps/api lint: Done, apps/web lint: Done (no errors)
   Please rerun the turbo command on the server.
- The venue web tests and the route-table test need the workspace packages built first (`@tonightly/fixtures`, `geo`, `huddle-engine`); on a fresh clone they fail with "Failed to resolve entry for package" until built. Already true on main.

Database tests owed (server gate):
- apps/api/test/contract/venue-listing.test.ts (new): who may read and write (owner, manager; host, stranger, other venue's staff, former owner after a hand-over all get the same 403; ended claim refused; signed out 401; web guest refused); venue value beats open and partner values, survives an Overture reload, cleared field falls back to open data then partner; confirm keeps values and marks them venue-checked now; bad values change nothing; closed-for-now writes a `venue_changes` row; hidden and removed listings stay so (409); closed for good is not reopened; paused `venue` source writes nothing.
- apps/api/test/route-table.test.ts (passed here without a database; rerun in the full suite)
- apps/api/test/coverage.test.ts (unchanged; the venue routes are in `extraRouteTables`, like takes and linkouts, not in packages/contracts)
- supabase/tests (no migration added; run as usual)
- services/discovery with DISCOVERY_TEST_DATABASE_URL: `uv run pytest` (incl. new `tests/test_partner_feeds.py::test_the_writer_files_a_partner_feed_as_partner_and_never_relabels_another_source`, and `tests/test_writer.py`)

Self-check against the brief:
- Field checks reject bad hours, non-https links, over-long text and unknown fields: yes, venue-listing-rules.test.ts (18 pass).
- Only current verified staff of that place can read or write: written in venue-listing.test.ts, owed. Rule: `venue_staff` row with role owner or manager for that place, and the place has a verified claim. Same 403 for a missing place.
- A venue's answer wins over open and partner values, survives a bulk reload; a cleared field falls back: written in venue-listing.test.ts, owed.
- A removed or hidden place stays so after an edit: written, owed. Changes to a place that is not live, or closed for good, answer 409; recompute is called with hide_on_required false and never sets a listing live.
- Web calls match the API shapes: yes. The drift test now checks the three routes against the API's contract, and that what the page sends and reads parses with the API's schemas (67 pass).
- A partner feed is filed as type and licence `partner`; an enabled one without name and agreement is refused; a paused one is not read: yes, test_partner_feeds.py offline (config, `source_kind`, pause, opt-out); the writer's database step is owed.
- No real partner is configured and existing discovery sources are unchanged: yes, test checks every real source maps as before; the toml only gains a commented example.
- Hand-over lists the database tests owed, says finished and is pushed: yes.

Known limits:
- Hosts: the API refuses hosts entirely, as the brief says ("only an owner or manager"). The mock let hosts read. A host now sees the same 403 as a stranger.
- `photos` is always `[]`; `menu` counts the latest `menus` row. Photos, menu, uploads, bookings, requests and `listMyVenues` stay `pending` (other rows).
- Fields with no `places` column (special days, reopening day, tags, parking and security notes) live only in `place_field_values` under the venue source; nothing else reads them yet. In particular venue tags are not written to `place_tags`, so search and ranking do not see them yet.
- Audit: each write records the actor through the `places` history row (the `last_verified` change, with `tonightly.actor`). There is no separate audit row listing the changed fields; `place_field_values` itself keeps who-wrote-what only by source, not by person.
- A value that sits in a `places` column with no provenance row (only places inserted without `source_ids`, as in some test seeds) is lost if the venue sets that field and then clears it.
- Special days in the past are refused (400). The mock dropped them silently, and the web editor may send old days back. The page's own `checkListing` already refuses them, so a normal save should not hit this.
- Turbo could not run in this container (see Tests); lint and typecheck were run per package instead.
- Partner `agreement.signed` is checked against today's UTC date.

What is left or risky:
- WhatsApp module not mounted: on main, `buildApp` does not mount the WhatsApp module (PENDING_MODULES in app.ts; it runs from `modules/whatsapp/server-main.ts`). It holds claim start, claim codes, `GET /me/venue-claims` and the Meta webhook. On staging, unless that separate server runs, nobody can start or finish a claim from the venue page. The only way to get a verified claim is staff verifying one in the admin console (`admin_claim_decide`). Without a verified claim and a staff row, the new listing routes answer 403 to everyone, so the live listing editor cannot be used on staging until WhatsApp is mounted (or run beside the API) or staff verify claims.
- With VENUE_MOCK=1 the listing calls now go to the real API (they are `live`), so a local run of the venue page without a running API shows an error on the listing editor. The mock's listing handlers are now unused and can go with the rest of `_mock/` later.
- `STATUS.md` is outside this part's file list; the integrator should add this row (2.10 built, database tests owed).
- A partner source whose `sources` row already exists under another type or licence is not read (the writer may not relabel, by design); staff must fix that row by hand. Use a new `partner:<name>` id to avoid this.
- Partner feeds count as trusted organiser sources in discovery (`TRUSTED_ORGANISER_SOURCES`, reliability 1.0, from before this part); the agreement gate is what keeps an unvetted feed out.
- I wrote one file change (app.ts wiring) with a small Python heredoc instead of the Edit tool, against the brief's command rule; the change itself is three plain lines.

Blocked on (only if blocked): nothing

## Founder said
nothing
