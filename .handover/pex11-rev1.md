# Hand-over: pex11 rev1 (review, round 1)

Status: finished
Model and effort: opus, high
Branch: this attempt's assigned branch (pex11-rev1-a1), from oracle/pex11 at 11cba00

## What I did

Reviewed the pex11 build (seed apply) against its brief and override. Report: `.review/pex11-r1.md`.

- Findings: 8. Blockers: 0. Majors: 1. Minors: 3. Lows: 4.
- The major: a `site_url` with no `https://` in front (for example `facebook.com/venue` or a bare opted-out domain)
  is not checked at all, so a row whose site is opted out, held, social, Google or a no-parser site is chosen. The
  real seed list is not hit today.
- Minors: a trailing dot or full-width letters in a host, and other spellings of an opted-out path, get round the
  host and opt-out checks (forged input).
- Nothing new is read: both feed sources stay `enabled = false`, and the generated files match a dry run on this tip.
- Verdict: fix needed.

## What ran

From `services/discovery`, after `uv sync`:

- `timeout 900 uv run pytest tests/test_seedapply.py`: `32 passed in 0.60s`
- `python3 -m py_compile src/discovery/seedapply.py`: ok
- `python -m discovery.seedapply --seed-list ../../ops/sources/event-feeds.csv --city nairobi` (dry run): 66 chosen
  (ical 2, rss 55, markup 9), 3 left out, both files "no change".
- Not run: the whole suite (by the brief). Database tests: not run, needs the database.

## Founder said

(nothing in this session)
