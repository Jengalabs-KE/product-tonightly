# optout-merge-fix1 hand-over

Status: finished
Model: opus, effort medium
Branch: `claude/optout-merge-fix1-rol5pv`. It holds `claude/optout-merge-uiu21d` (30991a80d) and `origin/main` (f58ce8595).

The branch already stood at main, so the opt-out branch was merged into it. The content is the same as the other way round, and no push was forced.

## What changed

**The major is fixed, in Python, SQL and the Ask alike.** Only a parameter that names one thing (`id`, `fbid`, `story_fbid`, `gid`, `eid`, `pid`) can make an opt-out narrower. It does one thing: the same page with another value is another page. Every other parameter changes nothing, so the opt-out stops the page with any parameter and every page below it, as on main.

- An empty value names nothing, and a blank or a hidden mark in a value does not make it another one.
- The pages below an opted-out `?id=` page are stopped too, as on main.
- An opt-out of a whole site never reaches an account through its bare name, also when the opt-out has a `/` in a parameter.
- In the database, the Wikipedia link check now ignores the opt-out's parameters, as the importer already did.

Files: `optout_link.py`, `opt-out.ts`, the migration `20261223220000_optout_p1_01_link_rule.sql`, the shared list of examples, two test files, two READMEs, `STATUS.md`. The other Python services have no copy of their own: they load `optout_link.py`.

**Minors:**

- Minor 2 (the old Facebook event address with no number): closed by the same fix, with two examples in the shared list.
- Minor 3 (older reports in `.review/` and `.handover/`): not touched. Whether they land is the orchestrator's choice.

**Merge conflicts:** `STATUS.md` and `apps/admin/test/db/harness.ts`. Both sides kept. In the harness the opt-out step runs before main's new pu2 step, as in the migrations.

**Expected answers that changed:** 13 in the shared list, one in the agents test and two in the SQL test (one of them runs for two links), all from "not blocked" to "blocked". No answer went the other way.

## Is anything main blocked now blocked less?

Only "another value of `id` is another page", which the check said to keep. I asked main's code and the new code about 120,000 made-up pairs:

```
Python: main blocks 73229; not blocked now: 1329, all another value on the same page; other losses: 0
Ask:    not blocked now: 1328, all another value on the same page; other losses: 0
Python against the Ask: 0 of 120000 differ
Python against SQL:     0 of 20000 differ
```

## Please look at before landing

- **More is hidden than on the branch that was checked.** An opt-out of a site's front page with a parameter, such as `https://host/?p=1`, now stops the whole site. Main's discovery and Ask did this already. The importers and the nightly database check did not.
- **This holds for social sites too.** `facebook.com/?locale=en_GB` now stops every Facebook link, as `facebook.com` does. One careless entry can hide many places. The discovery README now says to check the link first. A warning in the staff console would be better; I did not build one.
- I did not read any live opt-out list, so I do not know if such an entry is stored. Someone should look before the migration runs.
- **The migration was edited in place** (same number, not on main yet). A database that ran an older version of the file needs it run once more. It is safe to run again.

## Tests run

On throwaway local databases built from all migrations. "Final" means the merge with main f58ce8595. "Before" means the same rule on the merge with main f8a1fbb11.

```
final   discovery, files that name an opt-out, with Postgres, in three parts:
          1222 passed, 1 skipped in 25.49s | 517 passed in 29.26s | 351 passed in 33.86s
final   admin database:       Test Files 9 passed (9), Tests 240 passed (240)
final   admin unit:           Test Files 17 passed (17), Tests 159 passed (159)
final   Ask module:           Test Files 16 passed (16), Tests 125 passed (125)
final   SQL, 13 files that name an opt-out and 001_coverage: 3428 ok, 0 not ok (opt-out links 80 of 80)
before  agents, all (30 s limit):  Test Files 52 passed (52), Tests 2669 passed (2669)
before  agents, two opt-out files, after the last test edit: Test Files 2 passed (2), Tests 318 passed (318)
before  ingest, files that name an opt-out:  507 passed in 7.45s
before  ingest, five opt-out, wiki and commons files, after the last test edit: 275 passed in 3.73s
before  vendor-import, all:   101 passed in 19.82s
before  own-import, all:      64 passed, 3 skipped in 0.58s
before  gmaps, all:           273 passed in 1.14s
before  venue-crawl, all:     185 passed in 4.35s
before  allevents, all:       37 passed in 0.83s
before  venue-events, all:    49 passed in 80.48s
before  meetup, all:          1 failed, 75 passed, 1 skipped in 6.42s
before  nairobi_listings, all: 1 failed, 68 passed in 16.29s
```

- **Two failures, both on main too** (I ran them there): meetup `test_purge_source_before_the_first_run_stops_it`, nairobi_listings `test_resting_host_is_not_asked`.
- **One false alarm:** 11 Ask tests failed when I used the same database a second time, because rows from the first run were still there. On a clean database all 125 pass.
- **Type checks** pass for agents, admin and API. Lint passes for agents and admin. `ruff` passes for vendor-import, own-import and gmaps; ingest has one long line (`tests/test_wikiviews_db.py:193`), which is main's.
- **Not run:** the full suites of discovery, ingest and the API, browser tests, and any real run of a job.

## Done when

- Merge current main into the branch: done.
- Fix the major so that nothing main blocked is blocked less: done, but for another value of `id` and the five like it, which the check said to keep.
- The minors if small: minor 2 done; minor 3 is the orchestrator's choice.
- Copies in every service and in agents agree: done, 0 differences.
- No source switched on or off: done.
- Every service's opt-out tests, agents and admin tests, type checks: done, two failures that main has too.
- Hand-over written: done.

## Known limits

- Good-for evidence keeps its own meaning, the exact page only, as its README says. This is as on main.
- The takedown command still finds stored items by the older comparison, as the earlier hand-over says.

## What is left

- One look at this fix, then landing.
- Minors 5 to 9 of `.review/optout-lastchk.md`.

## Founder said

nothing
