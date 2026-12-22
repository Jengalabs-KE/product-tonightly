# pfsrc-rev: independent review of pfsrc (rows PF15, PF16, PF41)

Status: finished

Model and effort: the model set in the brief, effort high. No helpers or sub-sessions.

Result: 0 blockers, 3 majors, 7 minors. Report: `.review/pfsrc-r1.md`.

## Founder said

Nothing: Nilay did not type in this session.

## What changed

- `.review/pfsrc-r1.md` (new) and this file. No code, config or data file changed. Nothing was fixed.
- The local merge was made in a scratch folder and not pushed.

## The three majors

1. The Google Trends job reports "ok" when it fails, so no alert goes out. DECISIONS #52 keeps those alerts as a limit.
2. With Luma on, another site's robots.txt redirect can lead the fetcher to a Luma page.
3. A Luma host's own name can be stored as the organiser (all capitals, or with a word such as "Nairobi").

## Tests run

On the local merge of `e5516f94c` into `8b1ecd66e`:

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

The first Postgres run had 15 failures, the same on `origin/main`, because my hand-made database lacked a default grant. With the grant all pass.

## Done when

| Line | Result |
| --- | --- |
| Review on a local merge, not pushed | Met |
| Hand-over, decisions 46, 52 and 53 and the source rules read | Met |
| Each source: decision, conditions, permission record, robots, terms, rates, kill switch, Luma pages, personal data | Met: table in the report |
| Discovery, ops/tools and infra/jobs tests, `register_check.py`, `opscheck.py` | Met: all pass |
| No collector run against a live site | Met: only robots files and terms pages were read |
| `.review/pfsrc-r1.md` written, report only | Met |

## Known limits

- Luma's help page about the feed was not opened: the brief allowed robots files and terms only.
- The Postgres tests ran on a local PostgreSQL 16 with every migration applied and a stand-in for Vault, not on Supabase or the server.
- The concierge reader finding (5) comes from reading the code; it was not run.
- The other scraper packages' tests were not run again: the diff does not touch them.

## For the orchestrator

- Fix findings 1, 2 and 3 before the server install (PF15, PF16). Until finding 1 is fixed, leave `JOBS_SOURCES_ON` empty.
- Do the kill-switch drill (PF41) after each source's first run (finding 6).
- The branch names of the build and of this review carry a vendor name, against `CLAUDE.md`. Rename or squash when landing.

## What is left

- A fix round for the majors, then a second review.
