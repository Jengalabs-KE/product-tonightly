Status: finished
Model and effort I ran as: Opus 5.5, medium

What I did: Every place now gets a Plansy kind (restaurant, bar, club, lounge, cafe, rooftop, live_music, event_venue, everyday). A pure mapping from Overture, OSM and Foursquare categories comes first. A small model checks only the unclear ones, with a cache and a daily cap. Doubtful ones go to a new admin page, "Categories". Everyday places move to category `other` as our own value. A person's decision is never overwritten.

Files changed:
- services/ingest/tonightly_ingest/categories.py (kind mapping added; the old 10-category mapping is unchanged)
- services/ingest/tonightly_ingest/categorise.py (new: the job, `python -m tonightly_ingest.categorise`)
- supabase/migrations/20261209140300_ps203_place_kinds.sql (new)
- apps/admin/app/(console)/categories/page.tsx, kinds.ts (new)
- apps/admin/src/contract/admin.ts, src/lib/roles.ts, src/server/data.ts
- services/ingest/tests/test_categories.py, test_categorise.py (new), test_categorise_db.py (new)
- apps/admin/test/unit/categories.test.ts (new), test/db/categories.test.ts (new), test/db/rights.test.ts (one line: a dummy input for the new action)
- supabase/tests/ps203_place_kinds_test.sql (new)

Wiring files touched: supabase/migrations/20261209140300_ps203_place_kinds.sql, apps/admin/src/contract/admin.ts (new action `placeKind.set`, `PLACE_KINDS`), apps/admin/src/lib/roles.ts (new screen `categories`; Nav.tsx reads SCREENS, so it did not need a change), apps/admin/src/server/data.ts (`placeKindQueue`, `placeKindCounts`). Not touched: actions.ts and api/local.ts (the generic action door already covers the new action).

Tests run and result:
- `python3 -m pytest -q tests/test_categories.py tests/test_categorise.py tests/test_overture.py tests/test_osm.py` (in services/ingest): pass. `105 passed in 0.18s`
- `ruff check tonightly_ingest tests`: pass. `All checks passed!`
- `pnpm turbo run lint typecheck --filter=./apps/admin`: could not run in this cloud container. Turbo fails before any task starts: `@tonightly/fixtures#build: ERROR unable to spawn child process: Exec format error (os error 8)`. This is the container, not the code: `pnpm --filter @tonightly/fixtures build` works on its own. So I ran the same package scripts directly:
  - `pnpm --filter @tonightly/admin lint` (eslint .): pass, no findings
  - `pnpm --filter @tonightly/admin typecheck` (tsc --noEmit): pass, no errors
- `pnpm --filter @tonightly/admin test` (unit project): pass. `Test Files 4 passed (4)` / `Tests 44 passed (44)`
- SQL files: no database was started, as the brief says. The migration and the SQL test parse cleanly with the libpg_query parser (pglast), including the four plpgsql bodies. That checks syntax only, not behaviour.

Database tests owed (server gate). The ps203 migration must be applied first, for example with `supabase migration up` or the usual reset:
- `supabase/tests/ps203_place_kinds_test.sql` (pgTAP, `supabase test db`): a new place is pending; everyday moves the category to `other` as our value; a reload does not undo it; a changed source category is sorted again; a venue's value wins; museums stay outside; a person's decision is kept, even against a direct update; a Places-screen category edit is not moved by the job; the action is refused for the wrong role and for values off the list, and it writes an audit row; read rights.
- `apps/admin/test/db/categories.test.ts` and `apps/admin/test/db/rights.test.ts`: `pnpm --filter @tonightly/admin test:db`. rights.test.ts now loops over `placeKind.set` too, so it needs the ps203 migration on that database.
- `services/ingest/tests/test_categorise_db.py`: `DATABASE_URL=... python3 -m pytest -q tests/test_categorise_db.py` (in services/ingest).

Server steps:
1. Apply the migration.
2. Run the database tests above.
3. Dry run: `python3 -m tonightly_ingest.categorise --area nairobi --dry-run` (in services/ingest). It reads and maps only. It writes nothing and asks no model.
4. Real run: the same command without `--dry-run`. With no model set, it sorts everything the mapping can and leaves the rest pending.
5. To turn on the model check, set `TILLY_MODEL_PROVIDER=openai-compat`, `TILLY_MODEL_BASE_URL`, `TILLY_MODEL_SMALL` and, if the host needs one, `TILLY_MODEL_API_KEY`. These are the same names the agents use. Use a free host or a small open model on our server; nothing paid (decision 40). Optional settings: `CATEGORISE_DAILY_CALLS` (default 500 calls of 20 places each) and `CATEGORISE_CONFIDENCE` (default 0.75).

"On arrival", the one-line command for the scheduled jobs (row 2.12 wires it). Run it after each loader run, or hourly:
`cd services/ingest && python3 -m tonightly_ingest.categorise --area nairobi --limit 5000`
A place with no kind row is pending, so new places from any loader or the app are picked up without changing a loader. A place whose source changes its subcategory is sorted again, unless a person decided it.

Reading of T21 used (Nilay can change it):
- The kind is a separate field. `places.category` stays what screens read.
- everyday → category `other`. A going-out kind on a place in `other` → the matching category: restaurant and cafe → food; bar and rooftop → drinks; club, lounge and live_music → nightlife; event_venue → events.
- Museums, parks, spas, gyms, hotels, getaways, cinemas and casinos get no kind. They keep their category and are marked "outside the list". They are never set to everyday.
- Offices (coworking_space, business_center) are everyday. So the coworking places that the old mapping put in `business` now leave going-out lists. Conference, convention and exhibition centres are event_venue.
- Category changes are written as source `staff` with licence `ours`, through `place_field_values` and the recompute. A venue's own answer still wins.
- The staff action takes the nine kinds plus `outside`. Without `outside`, a person in the queue looking at a gallery could only call it "everyday", which this brief forbids. `outside` is refused for a place in `other`: a person must set its category on the Places screen first. The brief said "only the nine values"; this is the one addition. Remove it from `PLACE_KIND_DECISIONS` and the SQL check if you want the strict nine.

Self-check against the brief:
- Every mapped source category gives the right kind; offices are everyday; museums and parks stay going-out with no kind: yes. Tested in `tests/test_categories.py`: 49 cases, plus sweeps of every Overture node and every OSM tag the importer knows. All the old cases still pass.
- Only unclear places reach the model, and the prompt holds no phone, address or person data: yes. `test_categorise.py` reads the fake model's input. Only name, source words and area go in. Place IDs are batch numbers.
- A bad, off-list or low-confidence answer, including an instruction-like business name, goes to review and changes nothing: yes, tested. Instruction-like names are never sent to the model at all.
- With no model, or with a rate limit or error, the run finishes and the rest stay pending: yes, tested.
- A person's decision is never overwritten, and a source reload does not undo an everyday ruling: written in the SQL and admin database tests. Owed: not run here.
- A new place with no row is picked up by the next run: written in the SQL and Python database tests. Owed.
- The admin action accepts only the fixed values and only staff roles, with an audit entry: the unit test on the contract passes. The database test is owed. It takes nine plus `outside`, see above.
- Hand-over lists the owed tests and the server steps, says finished, and is pushed: yes.

Known limits:
- Foursquare: the loader (ps201) is not on this branch. I read its labels from `place_sources.raw_facts -> 'categories'` (or `'fsq_category_labels'`), for sources keyed `foursquare`, `fsq` or `fsq_os`. Label paths like "A > B > C" use the last part. If ps201 stores them differently, change `private.place_kind_pending`.
- Overture `everyday` roots: I listed both the current and the older root names. A root not on the list goes to the model.
- The instruction check on names is a word list. It may send a few harmless names (for example one with "answer" in it) to a person. A cleverer name could still reach the model, but the answer must still be one of the ten values and at or above the confidence line.
- The cache and the daily call count live in one JSON file, `services/ingest/data/categorise/answers.json` (git-ignored). Two runs at the same time could both spend calls.
- The Categories page shows the 200 oldest items, with a count of the rest. There is no filter by area yet.
- I did not look at the Categories page in a browser: no database was allowed here.

What is left or risky:
- ps13 owns the "going-out only" filter. Nothing more is needed from it for this part, because everyday places now sit in `other`, which the app already hides.
- 001_coverage_test.sql was not changed. `place_kinds` is staff-read only and RLS is on, so it should still pass. Check it at the gate.
- Turbo cannot spawn tasks in this cloud container (Exec format error). Nothing to fix in the repo, but other cloud parts will hit the same thing.

## Founder said
nothing
