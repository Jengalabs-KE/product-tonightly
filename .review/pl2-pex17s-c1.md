# pl2-pex17s: independent check 1

Checked: the source health check (pex17s) on the fix-r4b1v1 branch at commit 645d3efd, against origin/main 94c1f241.
origin/main is already inside that branch, so the local merge is the branch itself ("Already up to date").
Checker: a session that did not write it. Model: sonnet, effort: medium. Report only; nothing fixed.

```
Round: 1
Findings: 10
Blockers: 0
Majors: 5
1. [major] services/discovery/tests/test_schedule.py:258-275 The discovery suite is NOT green: test_source_mismatch_rises_and_clears_on_a_tick fails (branch: 1 failed, 1540 passed, 1 skipped; main: 1516 passed, 1 skipped). Two causes. (a) Line 263: main's migration 20261212260000_pdebr_eventbrite_source.sql:8-10 seeds a row with url_or_handle 'discovery:eventbrite:nairobi'; monitor.py:385 takes any 'discovery:' row for one the writer made, and the test's made-up city has no such source, so the alert is raised at once ("not in the config: eventbrite:nairobi"). (b) Line 272: the test deletes from sources while connected as tonightly_discovery, which has no delete grant (b26_01:245-246): InsufficientPrivilege. So the "alert clears" path has never run. With (a) and (b) both worked round in a scratch copy, the test passes. Not a live false alert: the real nairobi.toml names eventbrite:nairobi. It turns the database test gate red, so fix it before landing.
2. [major] ops/tools/opscheck.py:920-930 Five of the 12 new gaps say there is no list row when there is one: ig:hashtag -> ig-hashtags; venue_events:nairobi -> venue-sites; fsq -> fsq-os; venue_site -> venue-sites; google_maps_web -> fr-b-google-pages. Nilay is asked to add rows that would be duplicates, and real differences stay hidden. Mapping the five in a scratch run shows: venue_site seed tier 2 is softer than the list's 3; venue_events:nairobi writer tier 2 is softer than 3; ig:hashtag is written as type 'site', the list says social_account; venue-sites is "on" while its only config source is off; LIST_ONLY (line 982) still says "no config source reads venue sites yet", which is no longer true. A tier softer than the list is the thing the check promises to stop.
3. [major] ops/tools/opscheck.py:1057, 1163-1173 Migrations can change or add a source unseen. All pass with 0 problems: set (licence_class, risk_tier) = ('open', 1); update "public"."sources"; a ';' inside a string before the column (set name = 'a; b', licence_class = 'open'); insert into "public"."sources" of a new source with no list row. The hand-over promises that an update of licence class or tier fails. Schema dump tools write quoted names. (insert ... select also passes, but is a stated limit.)
4. [major] ops/tools/opscheck.py:1173 A migration that unpauses a seeded source passes: "update public.sources set paused = false where key = 'google_maps_web'" gives 0 problems. That is a tier-4, founder's-risk source. The pin holds the seed's paused value, but only the insert is read; paused is not in the update column list. (Staff edits inside function bodies are rightly skipped, so adding paused there should not catch them.)
5. [major] ops/tools/opscheck.py:1089-1146 A changed writer can still get past. Both pass with 0 problems: the insert at writer.py passes a fixed "open" instead of `licence`; `source_kind = lambda ...` rebound after the def. The check reads the def and the assignments, not what is inserted or what the name is bound to at run time. These are less likely edits than 3 and 4, but the promise is that any other way of changing the values fails.
6. [minor] ops/tools/opscheck.py:1183 A second [[sources]] block with the same id, adapter, type, risk and on/off but other addresses is not reported; the last block wins and the first is never looked at. Shown: an unlisted iCal address is caught with one block, and not caught once a twin block follows it. The loader does not reject duplicate ids.
7. [minor] ops/tools/opscheck.py:1191-1207 A new website added to a JSON-LD seeds file passes (rule 6 checks listed feed -> read, not read -> listed, for seed hosts). The hand-over states that addresses are not pinned.
8. [minor] services/discovery/src/discovery/schedule.py:663 and :719 Round 2 minors 3 and 4 are still open: the source agreement check runs before the tick's alerts are raised, and source health is built before the night report is written, both unguarded. An error in either loses that tick's alerts or the report.
9. [minor] services/discovery/src/discovery/monitor.py:382-401 In use, "not in the config" can clear only when staff remove the row, because the writer cannot delete it. Retiring a source from the config leaves a warn alert that stays.
10. [minor] .handover/pl2-pex17s.md The 12 are listed by id in a hand-over file on a side branch only; STATUS.md has no line, and nothing flags that google_maps_web is tier 4 (founder's risk).
Tests: fail
Verdict: fix needed
```

## The ten ways to hide a drift

Each was applied to a scratch copy of the branch, then `source_health` was run.

| # | Way | Result |
| --- | --- | --- |
| 1 | New source in a new city file | Caught (config-no-list-row) |
| 2 | Second config block, same id, different risk | Caught (config-duplicate) |
| 3 | Second config block, same words, different address | Not caught (finding 6) |
| 4 | New website in a JSON-LD seeds file | Not caught (finding 7) |
| 5 | Writer: default kind changed | Caught (pinned gap now reads differently) |
| 6 | Writer: insert passes a fixed licence, or source_kind rebound | Not caught (finding 5) |
| 7 | Migration: plain `update` of licence class, also inside a `do` block with `execute` | Caught (db-update) |
| 8 | Migration: tuple form, quoted table name, or ';' in a string | Not caught (finding 3) |
| 9 | Migration: unpause a tier-4 seed | Not caught (finding 4) |
| 10 | Migration: new source by `insert ... select` or quoted insert | Not caught (finding 3; `select` is a stated limit) |

One more probe, an extra `update sources set licence_class` in the writer, also passes. It is not counted: the writer's
database role has no right to update that column, so it would fail when run.

## The 12 new gaps

- Real as differences between the files: all 12 do happen on this tree.
- Honest reasons: the 2 switch gaps (luma-nairobi, ical-venues) are right. reddit:nairobi, gtrends:nairobi and wikidata
  have no row that I found. eventbrite:nairobi (seed and config, two gaps) is an official API; the list's
  `eventbrite-meetup` row is public pages, so "no row" is fair but worth Nilay's eye. The other 5 are wrong (finding 2).
- Harmless to land: they change no runtime behaviour. They do leave the differences in finding 2 unreported.
- Listed clearly for Nilay: no (findings 2 and 10).

## Do monitor.py and schedule.py keep the discovery tests green?

No (finding 1). The earlier runs showed 12 to 14 database tests as skipped; this check ran them.

## What I ran

- Full discovery suite with a local database, all 125 migrations applied:
  - branch merged with origin/main: `1 failed, 1540 passed, 1 skipped`
  - origin/main: `1516 passed, 1 skipped`
- `test_source_health.py test_schedule.py test_basics.py` on the branch: `1 failed, 47 passed`
- `python3 -m unittest discover -s ops/tools/tests`: `Ran 215 tests`, `OK (skipped=9)`
- `opscheck.py source-health`: `OK: 36 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 31 known gap(s)`
- `opscheck.py validate`: `OK: 10 data files checked, 0 problem(s)`

The database was a throwaway Postgres 16 (socket only) with PostGIS and pgvector, not the hosted stack's Postgres 17.
Stand-ins were written for the hosted roles, default grants and the auth, storage, realtime and vault schemas. No CI,
no workflow runs, no real data.
