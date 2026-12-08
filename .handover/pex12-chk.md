# pex12 check 2 hand-over

Status: finished
Model: opus, effort: high
Branch: claude/pex12-chk-a1-86hcru (base oracle/pex12 at 6e97ff11)

## Founder said

(nothing)

## Result

Report: `.review/pex12-c2.md`. Fixed: 2. Still open: 0. Tests: pass.

- Major 1 (`pair_ok` split a live event when a post missed its date or venue): fixed. T1 and T1b tests pass in both input orders and in the two-night store run; they fail on the old `dedupe.py`. A4, A4b, A5, A9 still never chain.
- Major 2 (takedown got round by an unlike title and a non-event-path link): fixed. The link-holder lookup now runs before every insert; removed and held holders are refused, in or outside the date window, also with no start on the holder. A series date over 3 hours away still publishes. The new tests fail on the old `writer.py`.
- Labelled set: `event pairs: wrong merges 0 of 30; true merges 27 of 30`. No label changed.
- 4 minors, none a blocker or major:
  1. `pair_ok` also lets in pairs where every fact is known and only the titles differ. With a shared event-path link on two unlike events (round 2 finding 7), a third record (the venue's own listing) now joins the wrong merge. A one-line fix was tried in a scratch copy; tests stay green.
  2. A live or staff-hidden listing holding the link, read by the window, unlike title: a second live listing is published (not a takedown; known limit of fix2, unchanged).
  3. A held later date of a weekly series holds no link, so the guard cannot see it (outside the fix, unchanged).
  4. The database link normaliser misses `HTTPS://`, `m.`, ports, `/index.html` and leading spaces (edge case).

## Checks that ran

- From `services/discovery`, the brief's targeted pytest line: `261 passed, 78 skipped`.
- The new tests against the old `dedupe.py` and `writer.py` in a scratch worktree: 8 failed, as they should.
- Throwaway attack scripts in the scratchpad (not committed): dedupe groups D2 to D6 and K1 to K3, the stand-in writer W1 to W9, link spellings.
- Skipped: the 78 Postgres variants. No Postgres with PostGIS and pgvector in this session, so `tests/test_writer.py` on a database did not run. No lint or typecheck (report-only change). No GitHub Actions, no network fetches.

## Progress

- Step 0: early push done.
- Step 1: report written and pushed.
- Step 2: this hand-over, finished.
