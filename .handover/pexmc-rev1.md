# pexmc-rev1: independent check of the partner feed fixes, round 1

Status: finished
Session: pexmc-rev1-a1
Model: Opus 5.6, effort high
Branch: oracle/pexmc-rev1-a1 (commit only, nothing pushed)

## Founder said

Nothing.

## Result

Verdict: **fix needed**. 0 blockers, 4 majors, 4 minors. Report: `.review/pexmc-r1.md`.

The named cases work: two approved events stay two, a moved time shows, and the card says why. These cases next to
them fail:

1. A second showing is taken for a moved time once the first one leaves the feed, and the first disappears.
2. "These are two events" is overruled by the next approval, after an undone merge or when one of two events moves.
3. "Same event" leaves the old time on show when the title, venue or address changed as well.
4. Publish on a moved-time card leaves the shown listing without its ticket link.

Nothing can happen today: every feed that reaches this code is off. Fix 1 to 4 before any partner source goes on.

## For the orchestrator

- **The branch no longer merges cleanly.** Main moved to f4032ee60 during this check (pf18 touches the same code).
  Three files conflict, and two problems in the console files merge without a conflict marker. The report says how to
  resolve each; I tried it on a scratch copy and both sides' tests pass.
- The fixes for 1 to 4 were tried on a scratch copy and work with the job's tests. No code was changed here.
- `fastsetup db create` refuses this project ("needs no test database"), so I used the repository's own
  `apps/api/scripts/test-db.sh` with four database names of my own on the local test server. All four are dropped.

## Tests

- Old code, the job's new file: `138 failed, 4 passed`. New code, with the matching files: `352 passed`.
- Ten test files beside the change: `339 passed`. Admin: `16 passed`; types and lint clean (from the build cache).
- Trial merge: the discovery test files of both sides pass; admin `21 passed`.
- My own cases: 27 fail, all under findings 1 to 5 and 7. They were in the run folder and are not kept; the inputs are
  in the report.

## Not checked

- The console in a browser. The card was rendered in tests, and the console's database function was called directly.
- What happens to plans or saves on a listing that finding 4 hides.
