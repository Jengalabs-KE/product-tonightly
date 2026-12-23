Status: finished
Model and effort I ran as: opus (claude-opus-5-6), medium
What I did: fixed finding 1 of `.review/optoutc-r1.md`. An opt-out pasted from the Facebook app, an ad or a ticket site now stops the page it was pasted for.
The list of tracking parameters is longer, and the same in Python, SQL and TypeScript. Tests came first (commit f5c941d87), then the fix (4ee3be3e9).

The list is now: `utm_*`, `gad_*`, `igsh`, `igshid`, `fbclid`, `mibextid`, `_rdc`, `_rdr`, `gclid`, `gbraid`, `wbraid`, `srsltid`, `msclkid`, `ttclid`, `mc_cid`, `mc_eid`, `si`, `aff`, `ref`.

Files changed:
- `services/discovery/src/discovery/optout_link.py`, `services/discovery/README.md`
- `services/discovery/tests/fixtures/optout_links.json`, `tests/test_optout_link.py`, `tests/test_store_freshness_takedown.py`
- `services/agents/src/live/opt-out.ts`
- `supabase/migrations/20261223220000_optout_p1_01_link_rule.sql`, `supabase/tests/optout_p1_links_test.sql`, `supabase/README.md`
- `.handover/optoutc-fix1.md`

Wiring files touched: the migration above, edited in place (the list and two comments; grants and `search_path` unchanged).

## Tests run and result

All through the heavy gate. The database was built with `apps/api/scripts/test-db.sh` from all 134 migrations, before the fix. The edited migration was then run again on top of it. The database is dropped.

Before the fix, with the new tests:
- `services/agents`, `vitest run test/opt-out.test.ts test/opt-out-shared.test.ts`: `Tests 29 failed | 199 passed (228)`
- Python with the SQL comparison: the new rows failed, `test_the_sql_rule_gives_the_same_answers` failed, and the new takedown test failed on SQLite and Postgres
- The new rows of `optout_p1_links_test.sql` were not run on the old rule

After the fix:
- `python -m pytest services/discovery/tests/test_optout_link.py services/discovery/tests/test_basics.py services/discovery/tests/test_store_freshness_takedown.py`, with `DISCOVERY_TEST_DATABASE_URL`: `560 passed in 9.70s`, none skipped
- `services/agents`, `vitest run test/opt-out.test.ts test/opt-out-shared.test.ts`: `Test Files 2 passed (2)`, `Tests 228 passed (228)`
- `turbo run typecheck lint --filter=@tonightly/agents`: `Tasks: 2 successful, 2 total`
- `supabase test db` on `optout_p1_links_test.sql`: `Files=1, Tests=60 ... Result: PASS`

## Self-check against the brief

- **Every named parameter makes no difference, in three languages:** yes. Each has its own `keys` row in the shared list, and Python, SQL and TypeScript pass it. The made-up-links comparison of Python and SQL now holds some of them too.
- **The review's failing inputs are stopped:** yes. They are `covers` and `hits` rows; the two profile links are there as url and as handle. TypeScript has no `hits` test, because the Ask does not ask that question.
- **A ticket link taken down with `aff` stays blocked:** yes. `test_takedown_by_item_holds_under_another_affiliate_link` checks it without `aff`, with another `aff`, and from the saved list. Another page with the same `aff` is not blocked.
- **`?id=1` does not stop `?id=2`; `p`, `lang`, `site`, `affiliate` still count:** yes, `keys` and `covers` rows. So do look-alikes such as `gadget`, `mc_city` and `_rdrx`.
- **The three lists and the two READMEs name the same parameters:** yes. In `supabase/README.md` the full list is under "Opt-out check"; the good-for part now points to it instead of repeating it.
- **Hand-over finished:** committed, not pushed, because this is a server session.

Known limits:
- A tracking parameter that is on nobody's list yet still makes an opt-out narrow. The READMEs and the code comments now say so.
- `si` and `aff` never count, on any site. If a site uses one of them to name a page, an opt-out for one such page stops them all. That is the safe side.
- Good-for evidence uses the same spelling, so an opt-out there now also removes evidence whose link differs only by one of the new parameters.
- Findings 2 to 7 are not touched, as the brief says. Neither is the conflict with `main` in `apps/admin/test/db/harness.ts`.

What is left or risky: `?lang=en` is still narrow. That is Nilay's choice, recorded in `.handover/optout-fix1.md`.

## Founder said
nothing
