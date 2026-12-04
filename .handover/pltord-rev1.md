# pltord rev1: hand-over

Status: finished
Part: pltord, review round 1, attempt 1
Model: opus, effort: high
Branch: claude/pltord-rev1-a1-rhsuow (base oracle/pltord 0a8c58a2)

Report: `.review/pltord-r1.md`. Verdict: fix needed. Findings 3: 0 blockers, 1 major, 1 minor, 1 low. Tests: pass.

## What I found
1. Major: `pickWorld` hides every other live place, so the "proposal is one of its own places" check can no longer
   catch a pick outside the chosen area. No other test checks that rule, so the place-search bug (plplace) is hidden.
   Fix: seed a live decoy place in another area after the hide; drop or narrow the hide once plplace lands.
2. Minor: the drain test says a batch is 100 and inserts 120 rows, but the drain job takes 200 per call, so the
   multi-batch case is never exercised on a fresh database. The final check is still sound.
3. Low: the hide is never undone and refreshes every live place five times per run; slow on a long-reused database.

Checked and fine: round 1 was earned (definition of done, pasted counts, self-check with limits); only the two test
files and the hand-over changed; no product code, no `main` change, no secrets or personal data; the hand-over's
counts add up; the `approvals-standing` clock fault is real (04:30 to 06:30 UTC, worked out from the test's code)
and that file is untouched.

## Tests I ran
On a scratch Supabase Postgres 17 container (PostGIS included), each run on a freshly rebuilt database:
- both files together: `Tests  41 passed (41)`
- plans-lifecycle alone: `Tests  22 passed (22)`
- wiring2 alone: `Tests  19 passed (19)`
I did not run the whole suite (the brief forbids it). Set-up notes are in the report. This container had
`TEST_DATABASE_URL` pointing at an unrelated database; two first tries hit it and failed at sign-in before writing
anything; I then set the URL to the scratch database explicitly.

## Founder said

(nothing in this session)
