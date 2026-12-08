# Hand-over: ps203 rev2 (review round 2)

Status: finished
Model and effort: opus, high
Branch: claude/ps203-rev2-a1-egeijk (started from origin/oracle/ps203 at 5d913c25)
Report: `.review/ps203-r2.md`

## Result

Round 2. 6 findings: 0 blockers, 0 majors, 3 minors, 3 lows. Tests: pass. Verdict: minors only.

- Round 1's finding 1 (major): fixed. The job now reads `raw_facts -> 'category_labels'` from `fsq` rows, the key ps201 writes.
- Round 1's finding 2 (minor): fixed for one label. Still open for a place with several labels: a later Retail or office label can make a "Dining and Drinking" place everyday and hide it (new finding 1).
- The other new minors: a JSON-null or empty `category_labels` blocks the older keys (no row ps201 writes is affected), and unclear places with no model can fill the 5,000 queue on every run (this was there before the fix).

## Tests and lint (in services/ingest, no database)

- `python3 -m pip install -r services/ingest/requirements-dev.txt`: installed.
- `python3 -m pytest -q tests/test_categories.py tests/test_categorise.py tests/test_categorise_db.py`: `117 passed, 2 skipped`. Skipped: `tests/test_categorise_db.py:49` and `:63`, because DATABASE_URL was not set.
- `ruff check tonightly_ingest tests`: `All checks passed!`
- Not run (no database here): `supabase/tests/ps203_place_kinds_test.sql`, including the new section 7b. Still owed at the server gate.

## Attacks I ran again (a scratch script outside the repo, calling `classify_kind`)

- One Dining and Drinking shop label (Donut, Frozen Yogurt, Smoothie, Cupcake, Bagel, Pastry): unclear. Good.
- "Retail > Clothing Store": everyday. Good.
- `['Dining and Drinking > Donut Shop', 'Retail > Convenience Store']` on a `food` place: everyday 0.80. Wrong (finding 1).
- Case and spacing (`dining and drinking>bar>COCKTAIL   BAR`, an empty middle segment): mapped right.
- Bare "Shop", "Store", "Retail > Shop", and shops under other top groups: unclear. ps201 already gives these the category `other`, so they stay hidden.

## Founder said

(nothing)
