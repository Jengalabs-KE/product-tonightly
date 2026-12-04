# Hand-over: plmn13 rev2 (review round 2)

Status: finished
Model and effort: Opus 5.5, effort high
Branch: claude/plmn13-rev2-a1-rcforp
Report: `.review/plmn13-r2.md`

## Result

Round: 2. Findings: 4 (0 blockers, 0 majors, 2 minor, 2 low). Tests: pass. Verdict: minors only.

- Round 1's major is fixed for every host round 1 named. The "Pizza Inn" probe now goes to review as `two_candidates`
  for `wa.me`, `x.com`, `tiktok.com`, `tripadvisor.com`, `booking.com`, `bit.ly` and `maps.app.goo.gl`. The new tests fail on
  the round 1 code (`4 failed, 30 passed`) and pass here.
- Round 1 minors 2 (email in the website field) and 11 (`noqa: S311`) are fixed.
- Still open (minor): unlisted shared hosts such as `m.me`, `wa.link`, `share.google` and `tripadvisor.co.uk`. The run-wide count
  stops this for hosts that many places use. The suggested fix closes the whole class: two different paths on one host
  are not proof.
- New (minor): the move to suffix matching stopped refusing Google's `google.com.XX` domains, which the old code refused.
- Low: hosting subdomains (`joesbar.business.site`) are refused, and some WhatsApp link forms give no phone key. Both
  are on the safe side.

## Tests

- `python3 -m pytest tests/test_match.py tests/test_city.py tests/test_osm.py tests/test_osm_cli.py tests/test_load.py -q`:
  `79 passed, 1 skipped in 1.22s`
- `ruff check tonightly_ingest tests`: `All checks passed!`
- Not run: `tests/test_osm_load.py`, because there is no database here.

Files changed: `.review/plmn13-r2.md`, `.handover/plmn13-rev2.md` only. Report only; nothing fixed.

## Founder said

Nothing.
