# Hand-over: plb43 chk3 (targeted check 1)

Status: finished
Model and effort: opus (claude-opus-5-5), effort high
Branch: claude/plb43-chk3-a1-weqma6
Report: `.review/plb43-c1.md`

## Result

```
Check: 1
Fixed: 1
Still open: 1
Tests: pass
```

- Blocker (takedown undone): fixed. A removed venue never came back as a new live place in any probe: first OSM run after removal, reruns, new OSM IDs, held places, unsure-grade twins.
- Major (chain contact merges branches): still open. No "names match" rule was added, so unbranded "KFC" and "KFC Sarit Centre" at 220 m merge on a site held once on each side. And the "unique across the whole run" count only covers venues still unmatched, so a chain site shared on run 1 becomes "unique" on run 2 and merges two branches (probe output in the report).
- New, caused by the fix: one major (an unsure match to a removed or held place pins the OSM ID for good: a different nearby branch is swallowed, or merged once a hold is rejected) and one minor (a removed duplicate can take an OSM twin from the live place).
- Minors 3 to 5: nothing broken.
- The branch-suffix pair at 220 m loading as two venues: acceptable (safe side), noted in the report.

## Tests

- `pytest services/ingest/tests`: 66 passed in 1.68s, none skipped, on a local Postgres 16 + PostGIS 3.4 + pgvector 0.6 with all migrations applied from a scratch copy (Supabase-only schemas shimmed; `sparsevec` to `text`, `iterative_scan` dropped). No repo file changed.
- `ruff check tonightly_ingest tests`: All checks passed!
- No GitHub Actions run. No network used for data.

## Files changed

- `.review/plb43-c1.md` (new)
- `.handover/plb43-chk3.md` (new)

## Founder said

(nothing in this session)
