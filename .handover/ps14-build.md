Status: finished
Model and effort I ran as: sonnet (claude-sonnet-5-5), high
What I did: collections can now be built and published on every database (events too); the web has collection pages and home tiles that only show when there is something behind them; the phone handles a broken link kindly.
Also: a demo seed for staging that is run by hand (dry run unless asked). I did not run it on staging.
Note: the test command is NOT all green. The failures also happen without my change (details under "Tests run").

## Read this first

1. **On staging, collections will still look empty after this is deployed.** Nothing is published there, and I did not publish anything.
2. **The console cannot publish on a deployed server.** The API has no `POST /admin/actions/{name}` route, and the console's local stand-in is off in production. This was so before my change. Publishing is tested at the database and with the local stand-in only.
3. **Running the demo seed is Nilay's yes.** No person has checked those venues. With the data the repo says staging holds today (Overture places, no opening hours, no events), it would publish **none**.

## What a person saw before, and why

### The 12 curated collections

Same cause for all twelve: the SQL that builds and publishes a collection was never in `supabase/migrations`, so a database built from migrations could not publish one. On the web the home page never listed any of the 12. On the phone, Explore had no collections. (The shared local database held 1 collection, not published.)

| Collection | Needs | Second fault | Can the demo seed fill it from open data? |
| --- | --- | --- | --- |
| friday-westlands | 10 places | none | No: no stated group size |
| big-table | 12 places | none | No: no stated group size |
| sunday-brunch | 10 places | none | Only once opening hours are loaded; may be too few |
| rooftops | 8 places | none | No: no venue-confirmed rooftop |
| under-1500 | 15 places | none | No: no checked prices |
| after-work | 10 places | none | Only once opening hours are loaded |
| live-music-week | 6 events | could never be filled: the console refused events | No, until verified events are loaded |
| day-pass | 6 places | none | No: no live hotel offers |
| family-saturday | 10 places | none | Only once opening hours are loaded |
| birthday-night | 10 places | none | No: no cake or set-up facts |
| new-this-month | 5 places | none | No: no checked openings |
| big-events-2027 | 8 events | could never be filled: the console refused events | No: no confirmed 2027 dates |

### The six web home tiles

They were fixed links, shown whether or not there was anything behind them. I ran the five Ask questions on made-up data (one matching place or event for each theme, plus four plain places), with Ask's built-in rules and no paid model.

| Tile | Where it went | What came back | Now (no collection published) |
| --- | --- | --- | --- |
| Date nights | Ask "dinner for 2" | 8 places, mostly nothing to do with dates | places tagged good for dates |
| Big groups | Ask "dinner for 10" | nothing, although a big-groups place existed | places tagged for big groups |
| Sunday brunch | Ask "brunch" | 1 brunch place (right) | brunch places |
| Live music | Ask "live music tonight" | "couldn't find live music tonight", then the next gig | coming music events and music venues |
| Rooftops | Ask "rooftop" | nothing, although a rooftop place existed | places tagged rooftop |
| Business this month | Explore, category business (read from code, not run) | a list of places, not this month's events | business events this month |

A tile with nothing behind it is now hidden. When any curated collection is published, the home page shows those instead.

## Files changed

- `supabase/migrations/20261208171000_ps14_collections.sql` (new; the old console SQL moved here, plus events)
- `apps/admin/src/collections/`: `EventsCollection.tsx` (new), `contract.ts`, `data.ts`, `rules.ts`, `sql/b21_02_collections.sql` (now a short note)
- `apps/admin/app/(console)/collections/page.tsx`, `[id]/page.tsx`
- `apps/admin/test/collections/`: `collections.db.test.ts`, `harness.ts`, `pages.unit.test.tsx`
- `apps/api/test/contract/collections-feed.test.ts`, `collections-web.test.ts` (new)
- `apps/web/app/(consumer)/page.tsx`, `collections/[id]/page.tsx` (new), `sitemap.ts`
- `apps/web/src/consumer/`: `lib/collections.ts` (new), `components/CollectionRows.tsx` (new), `components/cards.tsx`
- `apps/web/test/collections.test.ts` (new)
- `apps/mobile/src/features/explore/hub/feeds.ts`, `__tests__/feedsScreens.test.tsx`
- `ops/tools/seed_demo_collections.py` (new), `ops/tools/tests/test_seed_demo_collections.py` (new)
- `infra/staging/seed-demo-collections.sh` (new), `infra/staging/test-staging.sh`
- `ops/collections/README.md`

Wiring files touched: `infra/staging/test-staging.sh` (two checks: the seed is not in the deploy, and is a dry run by default). No `packages/` files.

## Tests run and result

All pnpm and vitest runs went through the heavy-test gate. The turbo command was run in parts, because a whole run did not fit the time limit.

- `pnpm turbo run lint typecheck --filter=...[origin/main]`: **pass**. `Tasks: 14 successful, 14 total`
- Web tests (turbo): **pass**. `Test Files 42 passed (42)`, `Tests 712 passed (712)`
- Admin unit tests (turbo): **pass**. `Test Files 3 passed (3)`, `Tests 38 passed (38)`
- Admin collections tests, after the last code change: **pass**. `Test Files 5 passed (5)`, `Tests 89 passed (89)`
- Mobile tests (turbo): **2 fail**. `Tests 2 failed | 1203 passed | 3 skipped (1208)`
- API tests, whole package: **14 fail**. `Tests 14 failed | 704 passed | 11 expected fail | 2 skipped (731)`
- Admin database tests: **1 fail**. `Tests 1 failed | 110 passed (111)`
- Database security tests (`supabase test db`): **1 file fails**. `Files=31, Tests=3850`, `Result: FAIL`
- `python3 -m unittest ops/tools/tests/test_seed_demo_collections.py`: **pass**. `Ran 15 tests`, `OK`
- `bash infra/staging/test-staging.sh`: **pass**
- `packages/ranking`: not run; no file there changed.

### The failures, and how I know they are not from this work

- **Mobile, 2:** `shell/__tests__/shell-walk.test.tsx` (light theme walk) and `features/plan/__tests__/sheet.test.tsx` (WhatsApp button). Same 2 fail with main's version of the one phone file I changed.
- **API, 14:** `scenarios/shapes-bc.test.ts`, `contract/buzz.test.ts`, `contract/plans-cancel.test.ts`. Same count, `14 failed | 32 passed`, on a database with my migration's objects removed. The messages are about plan timers, check-in times and buzz order. I did not find the cause.
- **Admin database, 1:** `test/db/rights.test.ts` allows the service key only on listed admin functions. Main's good-for migration adds `private.admin_goodfor_decide`, `_list` and `_sample`, which are not listed. My new functions follow the rule (checked one by one).
- **Security tests, 1 file:** `pbp_good_for_test.sql` reports tests out of sequence with 0 failed checks. Same without my migration's objects.

## Self-check against the brief

- A published collection of places opens from the list and shows places: yes. `collections-feed.test.ts`, "of places is listed and opens with its places".
- A published events collection opens with upcoming events: yes. Same file, "of events ... not the ones that are over".
- Publishing from the console makes it appear in the feed: yes at the database, through the console's own action functions (`collections.db.test.ts`, "a published collection of venues / events is listed and opens"). Not on a deployed server (see "Read this first", 2).
- Every web home tile opens a non-empty page about its title, with and without published collections: yes. `apps/web/test/collections.test.ts`, and `collections-web.test.ts` runs the same code against the real API.
- A phone collection card opens that collection by ID and lists it: yes. `feedsScreens.test.tsx`, "opening a collection asks the route for that collection".
- Unknown, unpublished or emptied says so kindly: yes, web and phone tests, including a cut-off link.
- Demo seed refuses a non-staging database, is safe to rerun, never overwrites a person's collection, and can undo: yes. 15 tests, on a throwaway local database.
- Hand-over says finished and is committed: this file.

Known limits:

- A collection page orders items by the feed score (events: soonest first), not the curator's order.
- The web keeps a page for 5 minutes, so a change can take that long to show.
- The built-in occasion tiles use tags and categories. "Sunday brunch" does not check Sunday opening hours.
- The demo seed applies the `must` and `never` rules only, not `prefer` or `spread`.
- A demo collection cannot be unpublished from the console. Publishing the real one takes it down, or run the seed with `--undo --apply`.
- The console's event search was tested with stand-in data reads, not against the real data API.
- Browser (end-to-end) tests were not run. Nothing was checked on staging.

What is left or risky:

- **Console actions route** (outside my files): add `POST /admin/actions/{name}` in `apps/api`, running the action as the signed-in staff member. The console also needs deploying. Until then nobody can publish a real collection on a deployed server.
- **Opening hours and events** need loading before the demo seed can fill anything.
- **`apps/admin/e2e/collections-setup.ts`** (outside my files): line 26 should read `../../../supabase/migrations/20261208171000_ps14_collections.sql`. Then delete `apps/admin/src/collections/sql/b21_02_collections.sql`, which is now only a note.
- **Web end-to-end test `f02-home-and-ask`** expects the heading "Collections for every occasion". The heading is now hidden when there is nothing to show.
- **`ops/collections/collections.toml`** line 11 (outside my files) still says events are filled from the events feed. It should say they are picked by hand in the console.
- **Rights test on main:** someone should check the three good-for functions check the staff role themselves, then list them in `rights.test.ts`. I did not widen a security test for code I did not write.
- **Sibling work:** the occasion tiles use the same search that ps13 is changing. Re-run `collections-web.test.ts` after both are merged.

## Founder said

nothing
