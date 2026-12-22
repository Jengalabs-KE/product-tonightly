# pfsrc fix round 3 (words after a host's name, takedown)

Status: finished

Ran as: the model and effort the brief set (effort medium). The model is not named here because the brief bars naming one in committed files. No sub-sessions or helpers. No collector was run against a live site. No GitHub Actions.

Branch: `claude/pfsrc-fix3-097sh9`. It is `origin/main` (`e63183157`) with `origin/claude/pfsrc-fix2-discovery-db-kvt2ee` (`08d832ec5`) merged in. Round 3 check copied to `.review/pfsrc-c2.md`.

Merge conflict in `services/discovery/deploy/search-trends.sh`: the checks of both sides are kept, in the order the check asked for (file missing, file private, trial read, load, address empty).

## Findings

| # | State | How |
|---|---|---|
| 1 major, words after a host's name | Closed | The flags (adults only, children, private party, personal payment) are worked out from the full title before the name is cut. The full title goes on in a field, `_title`. The cleaner reads it for status, age limit, free entry and partnership claims, then drops it. The page memory drops it too. When a title starts with "Hosted by" and the cut leaves nothing, the words after the name are kept, with the organiser's own name taken out. Same for a Luma RSS feed. |
| 2 minor, a takedown forgot a refusal | Closed | A page that refused us keeps its row, emptied of anything read. This holds for every kind of takedown, not only `--organiser`: `--url` on a stored Luma event had the same fault. |
| 3 minor, `lu.ma` and `luma.com` | Closed | The two are one address wherever links are compared: takedown, opt-out list and the matching of duplicates. Opt-outs already stored in either form work. |

Also updated: `services/discovery/README.md`, `docs/research/SOURCE-SWITCHES-2026-12-22.md`, `STATUS.md`.

## Tests run

```
services/discovery pytest, with Postgres (four groups, each also runs SQLite):
  386 passed, 1078 warnings in 20.73s
  472 passed, 1748 warnings in 17.84s
  350 passed, 1 skipped, 115 warnings in 13.33s
  487 passed, 529 warnings in 11.21s
  (together 1695 passed, 1 skipped; the last check had 1668 and 1, and 27 test cases are new)
ops/tools/tests unittest:     Ran 313 tests in 44.891s  OK (skipped=9)
infra/jobs/test.sh:           infra/jobs tests: 114 passed, 0 failed
register_check.py:            OK: 126 sources checked, 0 problem(s)
opscheck.py validate:         OK: 10 data files checked, 0 problem(s)
opscheck.py source-health:    OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)
```

- Postgres was a throwaway local PostgreSQL 16 with all 128 migrations. In the test copy only: the `sparsevec` type was plain text, the `hnsw.iterative_scan` settings were left out (old vector extension), function bodies were not checked at creation, and vault, auth, storage and realtime were small stand-ins. All of these are outside discovery.
- The new tests were also run on SQLite against the code before this fix: 18 fail there. The others are controls that pass both ways.
- Not run: the full repository suite, the agents tests, `infra/monitoring/test.sh` and the systemd tests (nothing there changed).

## Done when

- Finding 1 tests: cancelled, 18+, invite-only and a title that starts with "Hosted by": done. An approved, live event whose title gains "- CANCELLED" after the host's name is marked cancelled the next night, on SQLite and Postgres.
- No name stored by the new field: done. Every table is searched after a two-night run, on SQLite and Postgres.
- Finding 2: done. After the takedown, the next run asks the refused page nothing.
- Finding 3: done, with both addresses, `www.`, a query string and no `https://`.
- Named test sets: run, above.
- No live site: none was asked.

## Known limits

- In a title that starts with "Hosted by", a second name after a dash or a bar stays if it is not the organiser's ("Hosted by A | B" keeps "B"). With a colon, everything before the colon goes.
- A title that starts with "Hosted by" and has no colon, bracket, bar or dash after the name still becomes empty, and the event is rejected with "no title": we cannot tell where the name ends.
- A host's own name can now set a flag ("Kids Club" sets "aimed at children"). That sends the event to a person, the safe side.
- `takedown --domain lu.ma` still covers `lu.ma` only, not `luma.com`. Only links are treated as one.
- The limits in `.handover/pfsrc-fix2.md` still stand.

## Left

- Re-check of this round.
- Round 1 minors still open: 7, the second half of 8, and the public source id in 10.
