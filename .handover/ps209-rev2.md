# ps209 rev2 hand-over (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/ps209-rev2-a1-o764uc (from origin/oracle/ps209 at 21c6f4ed)
Report: .review/ps209-r2.md (9 findings: 0 blockers, 2 majors, 7 minors; Tests: pass; Verdict: fix needed)

## What I reviewed

The fix diff `c980e026..21c6f4ed` (services/own-import code and tests, migrations ps209 _02, _05, _06, the
pgTAP file), against plan/20 (read from origin/oracle/ps03, not copied), round 1's report and the fix
hand-over. SQL was read against the latest definitions in the branch; main has no newer migration
(`git diff <merge-base> origin/main -- supabase/migrations` is empty). Read for the risks named: B02's
discovery store and guard (b08_12), B26's `discovery_items` and `discovery_queue` changes (b26_01),
`events` and `events_has_venue` (b08_04), `verification_queue` and B31's submission triggers (b08_08,
b31_02), `staff_roles` and `users.status`, B08's source-switch triggers (b08_17), B25's search docs,
B46's buzz rows, B21's candidate publish, and the B26 writer's queue sync (services/discovery).

## Round 1 majors

1. Dry run on a paused source: fixed.
2. `instagram` on places: fixed.
3. Self and paid posts: partly. Net, cap at voices, skip at 0 and the database refusal are in; the
   per-voice cap runs before the subtraction and drops organic counts (finding 2, major).
4. Scrub and URLs: fixed (alias social hosts are a new minor, finding 5).
5. Founder check: fixed.
6. Social sources trends only: fixed.
7. Item takedown copies: partly. A waiting event's B26 candidate and open console item keep the own
   text and can be published again (finding 1, major); S15(b) leftovers (finding 4, minor).
Details and how each was checked: the table at the end of the report.

## Probes (throwaway, not committed)

- Scrub: phone, e-mail and handle in every free-text field of places and events: all removed.
- URLs: query and fragment cut; instagram, facebook, tiktok, x, wa.me dropped; linktr.ee and an e-mail
  in a URL path kept (finding 5).
- Trends: all self, all paid, self plus paid over mentions: no row; voices over net: capped;
  `own_post` channel: no row; self posts above the per-voice cap: organic count lost (finding 2).
- Dry run: every `PgTx` write method is overridden in `DryTx`; nothing else writes.
- Founder and social rules: read in SQL (no database here); the pgTAP cases cover made-up UUID,
  curator, ops, founder, and all three social platforms by insert and later update.
- Tests with the fix removed: the fix's source files reverted to c980e026 in a scratch copy, new tests
  kept: 19 failed, 21 passed. So the new tests do fail without the fix.

## Tests run

In services/own-import, venv outside the repo (requirements-dev.txt, which includes psycopg):
- `ruff check .`: All checks passed!
- `ruff format --check .`: 25 files already formatted
- `timeout 900 python3 -m pytest -m "not db"`: 40 passed, 3 deselected in 0.32s

Skipped: `pytest -m db` and the pgTAP file (no Docker or database here; owed to the server gate). No
staging or live database, no GitHub Actions.

## Founder said

(nothing in this session)
