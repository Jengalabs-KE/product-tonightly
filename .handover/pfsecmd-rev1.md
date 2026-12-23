# pfsecmd-rev1: review of the small security gaps, round 1

Status: finished
Run: pfsecmd-rev1-a1
Model: Opus 5.6 (opus), effort high
Branch: oracle/pfsecmd-rev1-a1 (commit only, nothing pushed)

## Result
Verdict: minors only. No blocker, no major, 2 minor, 4 low. Full report: `.review/pfsecmd-r1.md`.
The work does what the brief asked and is safe to land once the merge below is done.

## For the orchestrator
- **It does not merge cleanly with origin/main (f4032ee60).** Three conflicts in `apps/mobile/src`, from main's pf27. The report says how to resolve each. I resolved them that way in a throwaway copy: tests and typecheck green.
- Finding 1 is a small fix worth making with the merge: after asking for deletion on the phone, reopening the app within 30 minutes still lands on Tonight.
- Finding 2: on staging the shared secret alone does not give each visitor their own count, against what the job's hand-over says.
- The consent gap from finding 4 of the earlier review (any signed-in person can save allergies directly in the database with no consent) is real and older than this work. It deserves its own task.

## How it was tested
- Branch: API 74, web 307, console 3, phone 146, all passed. New tests on the old code: 10 failed, as they should. Merged copy: API 50, web 307, console 106, phone 169, typecheck of four apps green.
- `fastsetup db create` has no entry for this project, so I built private databases with the repository's own `apps/api/scripts/test-db.sh`. Dropped at the end.
- My probe tests and throwaway copies are removed. No product code changed.
- Not tried: a real phone, a browser, the deployed sites.

## Founder said
23 Dec 2026, about 04:54 (marked as from the orchestrator), word for word:

> Orchestrator: the kit update runs its full tests soon and needs a quiet server. Let a test, build or browser run that is going now end, then start no new one until I write "go on" (about 40 minutes). Read, write code and commit in the meantime; if you are only waiting for a test, wait. Finish and hand over if your tests are already done.

What I did: my tests had all ended, so I started no new one and handed over.
