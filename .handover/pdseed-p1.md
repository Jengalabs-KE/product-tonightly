# pdseed-p1 hand-over

Status: finished

Run: pdseed-p1-a1. Model: Sonnet 5.6 (sonnet), effort medium.

## Result

Five of the six open minors are fixed or were already fixed on main. **A4 is only half fixed**: the traceback is now logged, but the command still exits 0 when every site fails. That needs a change in `cli.py` outside its guard (see "Other changes").

No source was turned on. No real site was contacted: every test uses a made-up transport or a saved page. Nothing was pushed.

| Item | State | Commit subject |
|---|---|---|
| A1 robots.txt redirect remembered all run | fixed | a robots.txt redirect target counts as robots.txt only for the request that follows it |
| A2 addresses with an encoded ending refused | fixed | the seed finder reads web addresses with an encoded (xn--) ending |
| A3 `ops/sources` guard compares by exact case | **skipped: already on main** (commit 32a2f3e52, test `test_seed_probe_cli_source_list_guard_ignores_letter_case`). `cli.py` not touched | none |
| A4 unexpected error leaves no trace, exit 0 | trace fixed; exit code not | the seed finder logs the traceback of an unexpected error |
| B1 name in letter-shaped symbols reaches the database | fixed | search trends drop a term holding letter-shaped symbols or invisible characters |
| B2 venue with ø, æ etc. cannot be kept | fixed | search trends keep a known venue spelled with a letter such as ø or æ |

## What changes in behaviour

- A1: for a second venue on a host already asked, the finder now follows that host's own robots.txt redirects to decide "robots-unreadable".
- B1: only ASCII, punctuation, spaces, ordinary accents and the letters in B2 pass. Anything else drops the term. This includes **emoji** ("Mawingu Rooftop" followed by a party emoji is now dropped), per "when unsure, drop".
- B2: a term must spell ø, ß, æ, œ, ł, đ and similar **as the known name does**. "Brod Bakery" and "Brd Bakery" do not match "Brød Bakery". The stored key is unchanged (`norm_name`, so "brd bakery"), because takedowns and the database check use it. Takedowns typed with or without the letter block new terms, and `search-trends-takedown` removes stored rows either way.

## Tests

Each new test failed before its fix.

- `test_seedprobe.py` + `test_cli.py`: `99 passed`.
- `test_search_trends_letters.py` (new) + `test_search_trends.py` + `test_store_freshness_takedown.py`, with a throwaway Postgres database (dropped afterwards): `104 passed`.
- The same three files plus `test_adapters.py`, without a database: `110 passed, 10 skipped`.

`fastsetup db create` refuses this repo ("needs no test database"), so the database was built with `apps/api/scripts/test-db.sh` as `tonightly_pdseed_p1`.

## Done when

- "Each has a test that failed first": A1, A2, A4 (trace), B1, B2 yes. A3 was already fixed on main with its test, so there is none from this run.
- "No real site is contacted": yes, fake transports and fixtures only.
- "The older name tests still pass": yes, `test_search_trends.py` unchanged and passing on SQLite and Postgres.

## Base

The branch is still on 76cfb9e5c; `origin/main` is ahead (11a3e8cd5 when checked first). I did not move it, because the brief forbids merging main. Of the files touched, none changed on main. `cli.py` did (the tick exit code), but this branch does not change it. STATUS.md, `services/discovery/src` for the two changed files and the finding lists match.

## Other changes (not made here)

1. **A4 exit code**, `services/discovery/src/discovery/cli.py`, `cmd_seed_probe`. Not applied or tested: the order allows only the guard in that file. Replace both `return 0` lines after `c = report.counts()` (the `--json` one and the last one) with:
   ```python
   return 1 if c["errors"] and not c["probed"] else 0  # no site read and at least one unexpected error
   ```
2. **README**, `services/discovery/README.md`, "What is kept", add: "A term with letters of another script, symbols, emoji or invisible characters is dropped. Letters such as ø, ß, æ, ł and đ must be spelled as the known name spells them."
3. **Smaller gap, left as is:** a venue takedown made through `store.takedown` passes only the `norm_name` form. So taking down "Brød Bakery" does not delete an already stored row typed "Brod Bakery". Such a row can only exist if a known name is also spelled that way. `store.py` is outside this task.

## For STATUS.md

"pdseed: seed finder minors (robots.txt redirect, xn-- addresses, error traceback) and search-trend name filter minors (symbols dropped; venues with ø, æ etc. kept) fixed. Seed finder still exits 0 when every site errors. Sources stay off."

## docs/OPEN-ITEMS.md

No rows mention these findings, so none to delete.

## Founder said

Nothing in this session.
