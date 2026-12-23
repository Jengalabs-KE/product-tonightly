# Check of the opt-out merge, fix 1

Blockers: 0
Majors: 0
Minors: 4
Tests: pass (2 tests fail, the same 2 as on main)
Verdict: ready to land. The major of the last check is closed.

- Checked: `claude/optout-merge-fix1-rol5pv` at `2f92ed1f3`.
- Main: `f58ce8595618f53070db215cbc946f4d01a6e902`. Main had not moved when I finished (23 Dec 2026, 22:14 in Nairobi).
- The branch already holds this main, so the local merge has no conflict and gives the branch itself. It can land by fast-forward.
- No merge was pushed. No code was changed. No source was switched on or off, by the branch or by me.

This report describes gaps in general words only. GitHub gives this repository as **public** (see minor 4).

## Is the major closed?

Yes. An opt-out typed with a parameter the rule does not know now stops the page with any parameter, and the pages below it, as on main. Only six parameters that each name one thing can still make an opt-out narrower, and only against another value on the same page. The last check advised exactly this. Its minor 2 is closed too.

## Is anything main blocked now blocked less?

No, but for the exceptions the last check accepted. I asked main's code and the new code the same questions, with made-up links.

| Where | Compared | Main blocks, the merge does not |
|---|---|---|
| Discovery list (Python) | 180,000 pairs | 443, all another value of one of the six on the same page |
| Ask (TypeScript) | the same 180,000 | 442, the same reason. 346 more have a "link" that is no real address, so nothing can be read there |
| Venue crawl | 30,000 pairs | 64, the same reason |
| Importers' text test | 123,000 pairs | 1: a page whose name only begins the same |
| Commons files | 3,000 pairs | 16: a file name that only begins the same |
| Wikipedia links | 4,000 opt-outs | 0 |
| Handles | 20,000 pairs | only handles typed as a link that names no account; they stop that link |
| Database: nightly check | 450 opt-outs against 400 links | 3, all a page whose name only begins the same |
| Database: collections, editorial, TikTok counts | 450 opt-outs (90 for the last two), 70 places | 0 |
| Database: things to do, removed domains | the domain opt-outs, 65 links | 0 |
| Database: good-for evidence | 450 opt-outs, 130 links | 12, all links the table itself refuses to store |

I checked the first two rows a second time with a small reader of my own that does not use the rule's code. It explained every difference.

The merge blocks more than main in many cases. That is the aim.

## Do the copies agree?

Yes.

- Python and TypeScript: 0 of 180,000 pairs differ.
- Python and SQL: 0 of 85,000 pairs differ, on five questions each.
- The other Python services have no copy. They load the one file.

## Findings

1. **[minor] The one-place check in the database is slower when many opt-outs are stored.** `private.admin_venue_opted_out` and its two neighbours, through `private.optout_link_word` in the new migration. With 500 opt-outs and 200 places: 0.1 s on main, 1.0 s on the merge, and 13.8 s when a third of the opt-outs share a common word in their path. It asks place by place, so it is fine at today's size. The nightly check is faster than on main (2.1 s against 3.9 s for 4,000 places). Fix, later: let the quick first look need the host as well.
2. **[minor] An old remark stayed in the three copies.** It says that a tracking name missing from the list makes an opt-out too narrow. After this fix that is true only for good-for evidence. `optout_link.py:57`, `opt-out.ts`, and the migration near the parameter list. Words only.
3. **[minor] Staff get no warning when an opt-out covers a whole shared site.** The hand-over says so too. Main's discovery and Ask already read such an entry this way. The importers and the nightly check now do as well, so one careless entry hides more. Nothing extra is deleted: good-for evidence still goes by the exact page. Someone should look at the live list before the migration runs. A warning in the console can come later.
4. **[minor] Older reports list open gaps, and the repository is public.** Four files in `.review/` and nine in `.handover/` come in with this branch. `CLAUDE.md` says the repository is private; GitHub says public. The branches are already readable. Nilay or the orchestrator should decide whether the older reports land, and whether the repository should be private.

## Tests

On throwaway local databases built from all 146 migrations, one per suite or part. All on the merge.

```
discovery, all, with Postgres:  1320 passed | 773 passed, 1 skipped | 452 passed (three parts)
ingest, all, with Postgres:     1160 passed
vendor-import, all:             101 passed
own-import, all:                64 passed, 3 skipped (the 3 passed one by one with a made-up founder)
gmaps, all:                     273 passed
venue-crawl, all:               185 passed
allevents, all:                 37 passed
venue-events, all:              49 passed
meetup, all, with Postgres:     1 failed, 76 passed
nairobi_listings, all:          1 failed, 68 passed
agents, all (30 s limit):       Test Files 52 passed (52), Tests 2667 passed (2667)
agents, two opt-out files:      Test Files 2 passed (2), Tests 318 passed (318)
admin database:                 Test Files 9 passed (9), Tests 240 passed (240)
admin unit:                     Test Files 17 passed (17), Tests 159 passed (159)
SQL, all 72 files:              5773 ok, 0 not ok (opt-out links 80 of 80)
whatsapp service, all:          Test Files 29 passed (29), Tests 870 passed (870)
notify service, without its database tests: Test Files 15 passed (15), Tests 278 passed (278)
```

API modules, each with its own settings:

```
ask 125, whatsapp 82, whatsapp offline 29 (with a database), takes 143, seen 20,
advisory 39, freshness 20, editorial 6, consents 31, buzz contract 14: all passed
```

- **Type checks:** agents, admin and API pass.
- **Lint:** agents and admin pass. `ruff` passes for vendor-import, own-import and gmaps. Ingest has one long line (`tests/test_wikiviews_db.py:193`), the same on main.
- **The two failures are main's too.** I ran both there: meetup `test_purge_source_before_the_first_run_stops_it` and nairobi_listings `test_resting_host_is_not_asked`.
- **False alarms from my own set-up, all passed when run again:** six ingest tests before `osmium` was installed, and one SQL file that met a deadlock because I ran two files at once on one database.
- **Not run:** the API's main suite but for the buzz contract file, browser tests, a real run of any job, and the importers in their containers. The last check ran the API's main suite; since then the branch changed no API code of its own.

## For landing

- The migration has a lower number than some already on main. I ran it on a database that already had all of main, twice: no error, and every function and its rights came out the same as in a database built in order.
- No later migration redefines its functions.
- A database that ran an older version of the file needs it run once more.
- No commit on the branch carries a credit or a session link.
