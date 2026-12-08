# Hand-over: pdttc rev2 (review round 2)

Status: finished
Model: opus. Effort: high.
Branch: claude/pdttc-rev2-a1-pyxhpw

## What I did

Reviewed the fix diff `git diff 285fb140 933baf6a` (part fix1) against round 1's four majors. Report: `.review/pdttc-r2.md`.

Result: 8 findings, 0 blockers, 1 major, 5 minor, 2 low. Tests: pass. Verdict: fix needed.

## The four round 1 majors

1. Generic names get a hashtag: fixed. Attack: 53 generic names run through `name_keys`; all 7 round 1 names now get no key. Some names still get one (minor 2).
2. Person names stored as hashtags: fixed. Attack: "Wanjiku", "Mary Wambui Kamau Njeri" and 7 more person names are dropped. Filler words still let some through (minor 3). Many real one-word venues are now dropped too (minor 4).
3. Venue opt-outs: fixed for places. The new function is the admin console's test word for word (checked by diff). Its rights are right: security definer, empty search path, service role only. Short patterns over-block (minor 5).
4. Rows left after removal, takedown or opt-out: fixed for the item itself. Hidden items and a venue's events keep their rows (minor 6, low 7).

## The one major

Finding 1: the new pgTAP block sets the test event back to live with a plain update. The `admin_keep_removed` trigger undoes that, so the purge section that follows finds 0 rows and fails. The server gate will fail on this file. The fix is to the test only: use a second event for the removal check.

## Finding 9 (event of a removed or opted-out venue)

Graded minor. It does not break the takedown rule in normal use. The admin console's own removal and takedown of a venue do not take down its events either. The rows hold counts only, and nothing reads the table yet.

## Tests

- `timeout 900 python3 -m pytest -q tests/test_tiktok_trends.py tests/test_tiktok_trends_db.py`: `52 passed, 19 skipped in 0.24s`
- `ruff check tonightly_ingest tests`: `All checks passed!`
- Not run: the pgTAP file and the 19 database pytest tests. There is no Supabase database here, and the sandbox refused a scratch Postgres.

No request to TikTok. Only the report and this hand-over were committed.

## Founder said

(nothing)
