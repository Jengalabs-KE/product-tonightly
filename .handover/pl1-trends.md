# PL1 (row PF2): make oracle/pdgtr ready to land

Status: finished
Model and effort I ran as: sonnet, medium (claude-sonnet-5-6 as configured). No sub-sessions or helpers.
Branch: claude/pl1-trends-discovery-6drave (the branch this session was assigned).

## Why it conflicted
- Not "already landed". `main` has an earlier version: commit 8f4c75fa (10 Dec, "hourly Google search trends counts for Kenya, shipped switched off"). That was the build before review.
- `oracle/pdgtr` then got two review rounds and a fix (15 Dec: bccd614f, 8cae7e6a). Neither is on `main`: `main`'s search_trends.py has no `has_unchecked_letters`, and still imports the adapters package.
- The two branches share no copy of these files (common base 9c124f40, 8 Dec), so git saw the same work twice.
- Checked for each file the branch touched: apart from the fix, the only lines not found on `main` are the older form of one line in config.py, which `main` has since widened.

## What changed against main
- services/discovery/src/discovery/search_trends.py: drop terms with unchecked non-ASCII letters or digits; no import of adapters.
- services/discovery/src/discovery/adapters/search_trends.py (new): the inert registry adapter.
- services/discovery/src/discovery/adapters/__init__.py: import it from the new file.
- services/discovery/tests/test_search_trends.py: the fix's tests.
- .handover/pdgtr-fix1.md, pdgtr-rev1.md, pdgtr-rev2.md, .review/pdgtr-r1.md, pdgtr-r2.md (from the branch); STATUS.md; this file.

## Each settled conflict
- README.md: kept `main`; it already has the trends section plus later sources.
- config/cities/nairobi.toml: kept `main`; the trends block is there with `enabled = false`, `onboarded = false`, licence and risk tier.
- cli.py: kept `main`; `search-trends` commands are already registered beside later ones.
- config.py: kept `main`; it skips both `search_trends` and `reddit_counts`, the branch only the first.
- schedule.py: kept `main`; `search_trends` is already in NOT_CRAWLED with later sources.
- store.py: kept `main`; the trends purge and takedown calls are already there.
- writer.py: kept `main`; the `search_trends` source types are already there.
- search_trends.py: took the branch; it is `main`'s file plus the reviewed fix.
- tests/test_search_trends.py: took the branch; it is `main`'s file plus 86 added lines.
- .handover/pdgtr-build.md: kept `main`; it has the 10 Dec server update.
- adapters/__init__.py (no conflict marked, but wrong): the auto-merge kept the old and new registration, and the old import no longer exists. Kept one, from the new file.
- supabase migration (no conflict marked, but wrong): the merge brought back 20261208140000_pdgtr_01_search_trends.sql. Removed it; `main` has the identical SQL as 20261212220000.

## Tests run
Run in services/discovery, no database, no network to Google.
- `uv run pytest`: `1388 passed, 129 skipped, 5272 warnings in 22.69s`
- `uv run pytest tests/test_search_trends.py`: `59 passed, 1 skipped in 1.88s`
- `python3 -m compileall -q src tests`: passed.
- Lint and types: the service configures neither (CI runs only pytest), so there is no type check to report. As an extra, `ruff check --isolated` 0.16.9 (default rules) on the four changed Python files finds 11 issues. All are of kinds `main` already has; one is a second `subprocess.run` without `check=` in the new test helper. Not changed.
- Not run: the Postgres tests (the 129 skips include them) and `supabase test db`. No SQL differs from `main`.

## Done when
- "already landed" proven file by file, or else: not landed (see above).
- Branch contains origin/main: yes.
- Merges cleanly: yes, `main` is an ancestor of the branch.
- Discovery tests pass: yes, counts above; database tests not run.
- One line per settled conflict: yes, above.

## Known limits
Source is still off. Open before anyone switches it on (none fixed here):
- From the 10 Dec landing: a person's name can pass as two one-word known names; stored rows are to be deleted at once on takedown or removal. I did not re-check either.
- From review round 2 (minor): a name written in letter-shaped symbols still reaches the database; known venues with letters such as ø or ß are now dropped, and the README does not say so.
- Review round 1 findings 3 to 10 were not touched by the fix.
- plan/21-p3b-architecture.md recommends pdgtr ships off with no live request until a terms read clears it or Nilay names it.

## What is left
- The orchestrator lands the branch.
- Database tests on the server gate.
- The branch name carries a vendor name, which CLAUDE.md does not allow. It is the assigned branch, so I used it; rename it or squash when landing.

## Founder said
Nothing.
