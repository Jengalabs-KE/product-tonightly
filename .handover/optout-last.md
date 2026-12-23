# optout-last hand-over

Status: finished
Model and effort I ran as: opus, medium
Branch: `claude/optout-last-fixes-gfdzyn` (from `oracle/optoutc`, with `origin/main` 90af69386 merged in)

## What changed

The last check (`.review/optoutc-r2.md`, also on this branch) named one major. It is fixed.

**Before:** a Facebook or Instagram link for a page without a user name did nothing as an opt-out when it was pasted with a parameter our list did not know (`__cft__`, `locale`, `rdid`, `img_index`).

**Now:** on the listed social sites, only `id`, `fbid`, `story_fbid`, `gid`, `set`, `v`, `q` and `u` name a page. Every other parameter is dropped, known or not. The rule is the same in Python, SQL and TypeScript. Other sites work as before.

**One guard I added to the review's fix.** With every parameter gone, `facebook.com/?locale=en_GB`, `/profile.php?locale=en_GB` or `/events/?locale=en_GB` would stop every page on Facebook, every profile or every event. When a link names nothing like this, its parameters stay, as they do today, so it stops only itself.

Files:
- `services/discovery/src/discovery/optout_link.py`, `services/agents/src/live/opt-out.ts`
- `supabase/migrations/20261223220000_optout_p1_01_link_rule.sql`: edited in place, same number; only `private.optout_url_key` and comments changed
- `services/discovery/tests/fixtures/optout_links.json` (the shared list), `services/discovery/tests/test_optout_link.py`, `supabase/tests/optout_p1_links_test.sql`
- `services/discovery/README.md`, `supabase/README.md`
- `apps/admin/test/db/harness.ts`: the one merge conflict, resolved as the review says

## Tests run

The database was the real local Supabase one, built in this session from every migration on the merged branch. No server was needed.

New tests on the old rule (they failed first):
- Python and SQL comparison, `test_optout_link.py`: `58 failed, 558 passed`
- TypeScript, two opt-out files: `Tests 24 failed | 242 passed (266)`
- SQL, `optout_p1_links_test.sql`: 8 not ok, 62 ok, of 70

After the fix:
- Discovery `test_optout_link.py`, `test_basics.py`, `test_store_freshness_takedown.py`, with the database: `675 passed in 9.65s`
- Agents `opt-out-shared.test.ts`, `opt-out.test.ts`: `Test Files 2 passed (2)`, `Tests 266 passed (266)`; typecheck and lint pass
- SQL, run with `psql`: opt-out links 70 of 70 ok, good-for 468 of 468 ok, takedown drill 175 of 175 ok
- Console database tests (the merged harness): `Test Files 8 passed (8)`, `Tests 154 passed (154)`; admin typecheck and lint of the harness pass
- `test_optout_links.py` in the importers: ingest `33 passed`, own import `23 passed`, Google Maps `16 passed`
- One-off comparison on 9,000 made-up links and 9,000 pairs: no difference between Python, SQL and TypeScript

Not run: the full suite (as the brief says), the vendor import, venue crawl and scraper tests, a real discovery tick.

## Done when

- **Start from `origin/oracle/optoutc`, merge current `origin/main`:** done.
- **Last check copied into the branch:** done, `.review/optoutc-r2.md`.
- **Only the majors fixed, each with a test that failed first:** done, one major.
- **Database, Python and TypeScript rules the same:** done, on the shared list and on 9,000 made-up links.
- **Reserved step numbers kept:** done. No number is used twice.
- **Minors listed as left:** below.

## Known limits

- An opt-out for a social link with two parts in its path, whose real name sits in a parameter not on the short list, now stops every link with that path. Example: `x.com/intent/user?screen_name=a` also stops `?screen_name=b`. The same goes for `facebook.com/groups/7/?multi_permalinks=5`, which stops the whole group. This blocks more, never less.
- A social link that names nothing stays narrow: `facebook.com/?locale=en_GB` does not stop `facebook.com`. That is the guard above.
- The migration was edited in place. A database that already ran the older version needs this file run again; it is safe to run again.

## What is left (from the last check, not touched)

- Finding 2, minor: ad and mail parameters on other sites (`_gl`, `_ga`, `gclsrc`, `dclid`, `_hsenc`, `_hsmi`, `twclid`, `yclid`).
- Finding 3, minor: `web.` and `mbasic.facebook.com` are not read as `www.`
- Finding 4, minor: YouTube is not a listed social site.
- Finding 5, minor: the takedown command drops the query.
- Finding 6, low: the handle `@discover` stops `tiktok.com/discover/...`.
- Finding 7, low: `m.www.` and a hidden mark at the end of a path.

## Founder said

nothing
