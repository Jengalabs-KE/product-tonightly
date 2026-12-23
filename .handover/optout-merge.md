# OPTOUT-MERGE hand-over

Status: finished
Model: opus, effort as set by the session (the brief asked for medium)
Branch: `claude/optout-merge-uiu21d`. It holds `origin/main` (909259897) and `origin/oracle/optout-land` (b8bd393e7).

The branch already stood at main, so `optout-land` was merged into it. The brief says the other way round; the content is the same, and no push was forced.

## What was settled

**Three files conflicted.**

- `services/discovery/src/discovery/optout.py`: the shared rule (`optout_link.py`) decides about links. Main's own copy of the matching code is gone. Main's organiser rule stays: an item the Luma adapter flags is dropped as "opted-out organiser". Main's `norm_url` still reads `lu.ma` as `luma.com`.
- `apps/admin/test/db/harness.ts`: both steps kept, the opt-out step last.
- `STATUS.md`: both sides kept.

**Main's Luma rule is now in the shared rule**, so it holds in every job, in SQL and in the Ask, not only in discovery. `lu.ma` and its subdomains are `luma.com`. It covers links and domains (main had links only).

**Main's six social hosts are all in the shared rule's list.** Main's `SOCIAL_HOSTS` constant had no other user, so it went. `threads.com` was added.

**Main blocked some links that `optout-land` let through.** Main's discovery list and Ask ignored everything after the `?`. These are blocked again, in all three languages:

- an opt-out typed with a parameter also stops the same link without it, because it may be the same page;
- the language (`lang`, `language`, `locale`, `hl`) and eight more advert and mail parameters do not count;
- when an opt-out has an `id` (or `fbid`, `story_fbid`, `gid`, `eid`, `pid`), its other parameters do not make it narrower;
- the old Facebook `event.php` is known by its `eid`.

This also closes minors 1 to 4 of `.review/optout-lastchk.md`.

**Eight expected answers in tests changed because of this**, all from "not blocked" to "blocked": six in the shared list, one in the agents test, one in the SQL test. Three expected spellings in the shared list lost their language parameter. No other old expectation was changed.

**The migration was edited in place** (`20261223220000_optout_p1_01_link_rule.sql`, same number; it is not on main yet). A database that ran the branch's older version needs the file run once more. It is safe to run again. No later step on main redefines its functions.

## Please decide or look at

- **One thing main blocked is still not blocked, on purpose.** Main treated every address on a path as one page, so opting out one Facebook `profile.php` page stopped them all. The checked branch treats another `id` as another page, and its tests say so. I kept that. The brief says "every way of writing a link"; I read another page as not that.
- **More is hidden at once when this goes live**, on the next discovery tick and nightly check. That was already so for `optout-land`; the changes above add a little.
- `.review/optout-lastchk.md` and older hand-overs came in with `optout-land` and list open gaps in the rule. The brief says not to write such things in the repository. I did not remove another session's record; the orchestrator may want to.

## Do the copies agree

Yes. On 20,000 made-up pairs of links Python, SQL and TypeScript gave the same spelling and the same answer every time. Compared with `optout-land` on every pair of 287 made-up links on each of five sites, nothing real is blocked less; the only differences were 23 pairs of `threads.com` addresses that do not exist there.

## Tests run

On a throwaway local database built from all migrations, one copy per suite.

```
discovery, files that name an opt-out, with Postgres: 2090 passed, 1 skipped, 3633 warnings in 82.01s (0:01:22)
ingest, files that name an opt-out:                 633 passed in 18.20s
vendor-import, files that name an opt-out:          61 passed in 11.64s
own-import, all:                                    64 passed, 3 skipped in 1.12s
gmaps, all:                                         273 passed in 2.38s
venue-crawl, all:                                   185 passed in 3.77s
allevents, all:                                     37 passed in 1.14s
venue-events, all:                                  49 passed in 80.18s (0:01:20)
meetup, all:                                        1 failed, 75 passed, 1 skipped in 6.25s
nairobi_listings, all:                              1 failed, 68 passed in 15.72s
agents, all (30 s limit per test):                  Test Files 52 passed (52), Tests 2653 passed (2653)
admin database:                                     Test Files 8 passed (8), Tests 156 passed (156)
admin unit:                                         Test Files 16 passed (16), Tests 129 passed (129)
Ask, ask.test.ts:                                   Test Files 1 passed (1), Tests 34 passed (34)
SQL, 20 files that name an opt-out:                 1730 ok, 0 not ok (opt-out links: 78 of 78)
```

- **Two failures, the same on `origin/main`** (I ran both there): meetup `test_purge_source_before_the_first_run_stops_it`, nairobi_listings `test_resting_host_is_not_asked`.
- **Type checks and lint** pass for agents and admin. `ruff` passes for own import and vendor import. Ingest has one long line left (`test_wikiviews_db.py:193`), which is main's; the one from `optout-land` is fixed.
- **Skipped:** three own-import tests (the test database has no founder), one meetup test (no Postgres address given), one discovery test.
- **Not run:** the full suite, the other API tests, and the importers' files that do not name an opt-out.

## Done when

- Start from `optout-land`, merge main, keep both behaviours: done, with the one point under "Please decide".
- Main's organiser and Luma rules and social hosts stay: done, with tests.
- Same matching in the other services and in agents: done, see "Do the copies agree".
- Every service's opt-out tests, agents tests, admin tests, type checks: done, two failures that main has too.
- No source switched on or off: done. No source setting, job or list was changed by this merge.
- Hand-over written: done.

## Known limits

- The takedown command still finds stored items by the older comparison. The opt-out it adds uses the shared rule, so the next sweep hides the rest.

## What is left

- One check of this branch, then landing. Main moved while this ran; 909259897 (pfw3, web only) is merged in too, `STATUS.md` keeping both sides.
- Minors 5 to 9 of `.review/optout-lastchk.md`.

## Founder said

nothing
