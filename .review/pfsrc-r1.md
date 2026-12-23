# Review: pfsrc, data sources switched on (rows PF15, PF16, PF41)

Reviewed: the pfsrc build branch at `e5516f94c`, merged locally into `origin/main` at `8b1ecd66e` (clean merge, not pushed). The reviewer did not write it. No collector was run against a live site. Only these public pages were read: robots.txt on `api.lu.ma`, `luma.com` and `trends.google.com`, Luma's terms and Google's terms.

Round: 1
Findings: 10
Blockers: 0
Majors: 3
Minors: 7

## Majors

1. **[major] `services/discovery/deploy/search-trends.sh:28-29`, switched on by `infra/jobs/jobs.env.example:24`. A dead Google Trends job reads as healthy, for ever.** The script swallows every failure and exits 0. DECISIONS #52 turns the sources on with the limit "the failure alerts from pr1b stay on". For this job they do not work.
   - Trigger: run `infra/jobs/run-job.sh src-searchtrends` with no `services/discovery/.venv`. Seen here: `src-searchtrends ok after 1 tries`, `runs.tsv` says `ok`, `last_ok` is written, and the health check prints `OK src_searchtrends last good searchtrends run 0h ago`. Nothing was read.
   - The fallback alert named in the build's `STATUS.md` line and in `docs/runbooks/scheduled-jobs.md:109` covers fetch failures only. With the database down, the command crashes before it saves its state, so no failure is counted and no alert is raised (seen: exit 1, no state file, no alert log).
   - Line 24 also skips a missing settings file without a word. The job then uses a local SQLite file, reports ok, writes nothing to the real database, and cannot see a pause staff set there. `tick.sh` refuses a missing file and one that others can read; this script does neither.
   - Smallest fix: refuse a missing or non-600 settings file as `tick.sh` does, and exit with the command's own code. Give "blocked" its own exit code (today blocked and failed are both 1) and put it in the "never retried" column of `infra/jobs/sources.conf:21`; otherwise the runner would ask again within minutes when Google answers with a consent or bot page (a 403 or 429 already rests the host for 24 hours; that page does not). Add a test to `infra/jobs/test.sh`. Until then, leave `JOBS_SOURCES_ON` empty.

2. **[major] `services/discovery/src/discovery/fetch.py:534-536`. With Luma on, a Luma web page can be fetched through another site's robots.txt.** The redirect loop in `_robots_for` checks held hosts, social hosts and opt-outs, but not `is_luma_url`. While Luma was off its hosts were held, so this was closed. Switching it on opens it.
   - Trigger: a site whose robots.txt redirects to a Luma page. An organiser's own domain that forwards every path to its Luma page does this. Seen offline with a made-up host: Luma on asks `https://promoter.example/robots.txt`, then `https://luma.com/some-event`. Luma off asks only the first.
   - The page text is read as robots rules and not stored. The rule "never page reads" (plan/18 2c, and this branch's own config comment) is still broken.
   - Smallest fix: in that `if`, refuse a Luma address unless its path is `/robots.txt` and a Luma feed read is in progress (`self._luma_path` is set). Add a test with Luma on.

3. **[major] `services/discovery/src/discovery/privacy.py:127-130`, used at `normalise.py:223`. A Luma host's personal name can be stored and published as the organiser.** Luma hosts are often people. A name counts as a business when it is all capitals, or holds one listed word such as Nairobi, Bar, House or Bank.
   - Trigger (made-up names, the real config, a saved feed): `JANE TESTPERSON`, `Jane Testperson | Nairobi` and `Jane Bar` are all stored as `organiser`. `Jane Testperson` is withheld correctly. The name is also kept in the page memory, and the live writer copies `organiser` to `events.organiser_name`. `discovery pii-scan` reports nothing, because it uses the same test.
   - The code is older than this branch, but this switch is what first feeds it a public list of named hosts. #53 keeps the #46 limits, and the Kenya Data Protection Act applies. The "first 20 to a person" rule does not help: the name is stored before anyone looks, and the rule ends after 20.
   - Smallest fix: for the `luma` adapter, do not keep the organiser at all. Later, keep one only when it matches a known venue or an approved organiser.

## Minors

4. **[minor] `services/discovery/config/cities/nairobi.toml:68-70` and `:89`; `sites.py:122-136`. The code cannot tell the founder's yes from a site's yes.** The Luma record itself is true: it names Nilay and DECISIONS row 53, and the hand-over says it is not a yes from Luma. No page or API shows it. But the same `permission` key is what Mookh needs for "Mookh's written consent". Trigger: `permission = { by = "Nilay", kept_at = "DECISIONS.md row 53" }` on `ticketing:mookh` is accepted and opens mookh.com, though #53 does not name Mookh. The branch also changed the comment from "Nilay's recorded yes" to "a recorded yes". Fix: add `kind = "founder_decision"` or `"site_consent"`, require `site_consent` for ticket sites, and say "accepted by the founder, not granted by Luma" in the Luma block.

5. **[minor] `services/agents/src/live/page-reader.ts:60`. The concierge page reader may open Luma pages.** `luma.com` and `lu.ma` are in its ticket-site list and not in `NEVER_FETCH`. Luma's robots.txt allows it, so nothing stops it. The Luma kill switch does not either: the source row holds `discovery:luma:nairobi`, not a host. Older than this branch, and off unless `TILLY_READER=own`. Fix: add both hosts to `NEVER_FETCH` before that reader is switched on.

6. **[minor] `services/discovery/src/discovery/store.py:733`. A purge before a source's first run does nothing, but prints "Purged".** It updates a row that does not exist yet. Seen on Postgres for both sources: purge, then run, and both still ask the site. On SQLite the Google Trends purge never holds, even after runs (`pdgtr-r1.md` finding 3, still open). Tests hide this because they call `ensure_sources` first. Fix: create the source row in `purge_source` when it is missing. Until then, do the PF41 drill after the first run.

7. **[minor] `services/discovery/src/discovery/search_trends.py:269-271`; claim at `nairobi.toml:460`. A person's name can still be kept as a trend term.** Every live place of any kind is a known name, and names can be joined. Trigger: places called "Janet" and "Testperson" let "Janet Testperson" through (seen, stored). The config says a person's name "is dropped unseen". Kept minor because `pdgtr-r1.md` finding 7 rated the same cause so. Fix: use going-out categories only, do not join two one-word names, and correct the sentence.

8. **[minor] `ops/sources/source-register.csv`. Google Trends is on with no register row, so `register_check.py` never judges it.** Its "OK: 125 sources" says nothing about this source. Fix: add a row (`Clear`, or `Ask Nilay` with `#53`), and make `opscheck.py source-health` fail when a config source is on with no register row.

9. **[minor] `ops/sources/source-register.csv:28`. The Luma records disagree.** The register says whether the feed is covered by the terms is unknown, and expects a read every 3 hours. The config and the new research page say the terms condition is met, and the feed is read nightly. Fix: record the 22 Dec reading in src-027 and set one freshness figure.

10. **[minor] `services/discovery/src/discovery/writer.py:118`; `packages/contracts/src/data-rules.ts:30-41`. No proper credit for either source.** #46 says "credit sources", and #53 keeps it. The stored credit name is "Discovery: luma:nairobi", and the public source list has no id for Luma or Google Trends. No screen shows Luma events yet, so nothing is wrong on screen today. Fix: add `name = "Luma"` to the block now, and a public source id before Luma events show.

## Each source switched on

| Question | `luma:nairobi` | `gtrends:nairobi`, `JOBS_SOURCES_ON="searchtrends"` |
| --- | --- | --- |
| A decision covers it | Yes: #53 names Luma. plan/18 D6 asked for that yes | Yes: #53 names it; #52 covers the 13 jobs |
| Every repository condition met | No: findings 2, 3 and 10 | No: finding 1 breaks #52's alert limit; findings 7, 8 and 10 |
| Robots file, read 22 Dec | Bars only `/insights/`; the feed is allowed | Bars only `/explore?` and `/trends/explore?`; the feed is allowed |
| Terms, read 22 Dec | As recorded: only through "publicly supported interfaces". The help page that documents the feed was not opened in this review | As recorded: no automated access against robots.txt |
| Slow rate | Yes: one feed request and one robots request a night, 5 s apart; at most 3 failed tries a night | Yes: one feed request and one robots request an hour, 5 s apart |
| Kill switch (`enabled = false`, staff pause, purge) | Works on Postgres after the first run (finding 6) | Works on Postgres after the first run (finding 6) |
| Web pages fetched | One way in discovery (finding 2), one in the concierge reader (finding 5). Links, re-checks, seed lists and page redirects are closed | Only the one feed address and robots.txt |
| Personal data | Can be stored (finding 3) | Can be stored in a rare case (finding 7) |

- Nothing else is switched on by the diff. `jsonld:seeds` and `poster:whatsapp` were on before, and neither asks a site for anything.
- The change in `seedapply.py` is right and needed. Leaving Nairobi Now off is right.

## Tests

Run on the local merge.

```
services/discovery pytest, SQLite:           1504 passed, 133 skipped
services/discovery pytest, with Postgres:    1636 passed, 1 skipped (532 + 245 + 455 + 404, in four groups)
ops/tools/tests unittest:                    Ran 313 tests ... OK (skipped=9)
infra/jobs/test.sh:                          infra/jobs tests: 103 passed, 0 failed
infra/monitoring/test.sh:                    Result: 72 passed, 0 failed
register_check.py:                           OK: 125 sources checked, 0 problem(s)
opscheck.py validate:                        OK: 10 data files checked, 0 problem(s)
opscheck.py source-health:                   OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)
```

- The Postgres run used a local PostgreSQL 16 with every migration on the merge applied unchanged. Vault was a small stand-in.
- The first Postgres run had 15 failures, the same 15 on `origin/main`. Cause: my hand-made database lacked the execute grant on the `extensions` functions. With the grant, all pass. Not a fault in the branch.
- `deploy/search-trends.sh` failing has no test, which is why finding 1 passes every suite.

Tests: pass
Verdict: not clean. 0 blockers, 3 majors. Fix findings 1, 2 and 3 before either source runs on the server. The decisions, robots files, terms and rates hold up.
