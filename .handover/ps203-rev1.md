# ps203 rev1 hand-over

Status: finished
Model: opus, effort: high
Branch: claude/ps203-rev1-a1-ceh14a (from origin/oracle/ps203)

Round 1 of the ps203 review is done. The report is `.review/ps203-r1.md`.

Verdict: fix needed. 6 findings: 0 blockers, 1 major, 5 minors.
- Major: `private.place_kind_pending` reads Foursquare labels from `raw_facts.categories` or `raw_facts.fsq_category_labels`. ps201 writes them as `raw_facts.category_labels`, so the Foursquare mapping never runs.
- Minors:
  - A " shop" or " store" Foursquare label makes a food place everyday. This shows up only once the major is fixed.
  - The Accept button on an `outside` suggestion always fails.
  - A person's kind decision can delete a later category edit from the Places screen.
  - The instruction check does not cover the category words (OSM tag values, Foursquare labels).
  - No guard stops the job using a paid model host. The daily call count lives in a JSON file.
- The departure (the staff action also takes `outside`) is judged acceptable.
- Round 1 was earned: the build hand-over has the test counts, the self-check and the known limits.

Tests, typecheck and lint (no database, Docker or model):
- `python3 -m pytest -q tests/test_categories.py tests/test_categorise.py tests/test_categorise_db.py tests/test_overture.py tests/test_osm.py` (services/ingest): pass, `105 passed, 2 skipped` (the database tests skip with no DATABASE_URL)
- `ruff check tonightly_ingest tests`: pass, `All checks passed!`
- `pnpm install --frozen-lockfile`: every package was installed, but the command ended with exit code 1 on `ERR_PNPM_IGNORED_BUILDS` (build scripts for esbuild and sharp were not approved). The steps below still ran.
- `pnpm --filter @tonightly/fixtures build`: pass
- `pnpm --filter @tonightly/admin lint`: pass, no findings
- `pnpm --filter @tonightly/admin typecheck`: pass, no errors
- `pnpm --filter @tonightly/admin test`: pass, `Test Files 4 passed (4)`, `Tests 44 passed (44)`
- Database tests were not run, as the brief says. They are still owed at the server gate.

## Founder said

(nothing)
