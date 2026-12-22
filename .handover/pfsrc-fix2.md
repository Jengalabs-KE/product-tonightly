# pfsrc fix round 2 (privacy and takedown)

Status: finished

Ran as: the model and effort the brief set (effort medium). They are not named here because the brief bars naming a model in committed files. No sub-sessions or helpers. No collector was run against a live site. No GitHub Actions.

Start: `origin/claude/pfsrc-fix1-mieojy`, which already holds the current `origin/main` (`76cfb9e5c`), so there was nothing to merge. Review copied to `.review/pfsrc-c1.md`.
Branch: `claude/pfsrc-fix2-discovery-db-kvt2ee`.

## Findings

| # | State | How |
|---|---|---|
| 1 major, host name in the page memory | Closed | The page memory now keeps no Luma feed text and no items, only a hash and dates. This goes further than dropping `ORGANIZER` and "Hosted by" lines, because a name can be anywhere in a description. Text kept by an earlier version is wiped at the next run, even when that read fails. A "Hosted by ..." or "Organised by ..." ending is also cut from the event title. |
| 2 major, organiser opt-out and takedown | Closed | The adapter checks the opt-out list while it still has the name, then forgets the name and drops the event. It also checks hosts in a "Hosted by" line. Luma is never read from memory or with a conditional request, so an unchanged feed cannot hide a new opt-out. `takedown --organiser` says that Luma events hold no organiser and need `--url` or `--item`, and clears the Luma page memory. The next Luma run also takes down that organiser's stored events that are still in the feed. |
| 3 | Closed | A robots.txt that timed out or gave a server error is a failed run (exit 1, retried). A robots.txt that says no, a login wall or a bot check is still blocked (exit 3). Nothing is fetched in either case. |
| 4 | Closed | `search-trends.sh` exits 1 when `DISCOVERY_DATABASE_URL` is missing, empty or blank. |
| 5 | Closed | The writer updates the source name for every source type when the config sets one. Without one, the row keeps its name. |
| 6 | Written as a known limit | `docs/research/SOURCE-SWITCHES-2026-12-22.md`, "Known limits of the Luma feed". |

Both majors are closed, so `luma:nairobi` stays on.

Cost of the fix: Luma's feed is downloaded in full each night. It is still one request.

Also updated: `services/discovery/README.md`, `docs/runbooks/scheduled-jobs.md`, `STATUS.md`.

## Tests run

```
services/discovery pytest, SQLite:         1523 passed, 137 skipped
services/discovery pytest, with Postgres:  1659 passed, 1 skipped
infra/jobs/test.sh:                        infra/jobs tests: 114 passed, 0 failed
ops/tools/tests unittest:                  Ran 313 tests ... OK (skipped=9)
register_check.py:                         OK: 126 sources checked, 0 problem(s)
opscheck.py validate:                      OK: 10 data files checked, 0 problem(s)
opscheck.py source-health:                 OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)
```

- Postgres was a throwaway local PostgreSQL 16 with every migration. In the test copy only: the `sparsevec` type was a text stand-in and the `hnsw.iterative_scan` settings were left out (old vector extension); vault, auth, storage and realtime were small stand-ins; everyone may run the extension functions. All of these are outside discovery.
- With the fix taken out, the five new SQLite tests for majors 1 and 2 fail. With it in, they pass.
- Not run: the full repository suite, `infra/monitoring/test.sh` and the agents tests (nothing there changed).

## Done when

- Major 1, a stored run that searches `discovery_page_state` and every table: done, on SQLite and Postgres, over two nights.
- Major 2, tests for the review's triggers A and B: done, on SQLite and Postgres. B uses an unchanged feed and an opt-out read from the database.
- `takedown --organiser` says what Luma needs, and `--url` then works: done, tested through the command (SQLite).
- Minors 3, 4, 5: done, each with a test. Minor 6: written down.
- Named test sets: run, above.
- No live site: none was asked.

## Known limits

- After `takedown --organiser`, a stored Luma event can show until the next nightly run. The command says so. If the event has left the feed, or the run does not happen, only `--url` or `--item` takes it down.
- An opt-out matches the whole organiser name. "Kilele Hub Nairobi" is not matched by "Kilele Hub".
- A person's name in an event's own title ("Supper with ...") or place name is still kept, because it is part of the title or place.
- A co-host named in the description is matched only when "Hosted by" or "Organised by" and the name are on one line.
- A name that staff change by hand on a source goes back to the config's name at the next run, when the config sets one.
- Every Luma business event waits for a person (minor 6).

## Left

- Re-review of this round.
- Round 1 minors still open: 7, the second half of 8, and the public source id in 10.
