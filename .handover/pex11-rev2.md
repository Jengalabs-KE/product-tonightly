# Hand-over: pex11 rev2 (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/pex11-rev2-a1-e2gx0p, based on origin/oracle/pex11 (c88eae50)

## Result

Report: `.review/pex11-r2.md`. Findings 1 (0 blockers, 0 majors, 1 minor). Tests: pass. Verdict: minors only.

- Round 1's major is fixed: a non-empty `site_url` that is not a readable web address now leaves the row out as
  `bad-site-address`, for seed-list and finder rows; empty and good `https://` site addresses are still chosen. The
  new tests fail without the fix (12 of 12 bad cases).
- New minor: a finder row with a non-string `site_url` (a list, an object, a number) is read as empty and skips the
  site's host checks. Needs a hand-edited proposal file.
- Dry run on this tip: "no change" for `nairobi.toml` and `nairobi-jsonld-proposed.txt`. Main has not moved the seed
  list, city file or opt-out list.
- `timeout 900 uv run pytest tests/test_seedapply.py`: 48 passed. `py_compile`: ok.

Files changed by this part: `.review/pex11-r2.md`, `.handover/pex11-rev2.md`. Nothing else.

## Founder said

Nothing.
