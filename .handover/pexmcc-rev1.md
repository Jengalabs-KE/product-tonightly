# Hand-over: pexmcc-rev1 (review of pexmcc, round 1)

Status: finished
Session: pexmcc-rev1-a1
Model: Opus 5.6, effort high
Branch: oracle/pexmcc-rev1-a1 (commit only, nothing pushed)

## Founder said

Typed in this window, 23 Dec 2026, 07:14 EAT (signed "Orchestrator"):

> Orchestrator, order 39: please start no new tests, builds or other heavy commands until I write 'go on' (about 25 minutes). Let a running one finish. Reading, writing and committing may go on; do not end your session for this and do not report untested work as finished.

Typed in this window, 23 Dec 2026, 07:27 EAT (signed "Orchestrator"):

> Orchestrator: the full run is over. Go on with your tests.

What changed because of it: no test was started between the two messages. Nothing of mine was running at the first.

## Result

Verdict: **fix needed**. 0 blockers, 3 majors, 3 minors, 1 low. Report: `.review/pexmcc-r1.md`.

The four old majors are fixed for the inputs the last report gave. These cases next to them fail:

1. "Same event" leaves the old time on show when the feed had both times for one read. The fix itself brought this in.
2. A new time replaces the wrong event when only one of two older ones is live.
3. Merge on a moved-time card can hide one of two approved events, by chance of random ids (8 of 24 tries). Older than
   this fix; the last check missed it.

Nothing can happen today: every feed that reaches this code is off. Fix 1 to 3 before any partner source goes on.

## For the orchestrator

- The branch merges cleanly with today's main.
- The fixes for findings 1 to 4 are a few lines each. I tried them on a scratch copy and all tests I ran on it pass
  except my cases for findings 5 and 6. No code was changed in the repository.
- `fastsetup db create` refuses this project ("needs no test database"), so I used the repository's own
  `apps/api/scripts/test-db.sh` with three database names of my own on the local test server. All three are dropped.

## Tests

Counts are in the report. All ran through the heavy gate. No full suite, no CI.
My own cases were in the run folder and are not kept; the inputs are in the report.

## Not checked

- The console in a browser. The card was rendered in the job's tests, and the console's database function was called.
- What happens to plans or saves on a listing that is hidden or changes its date.
