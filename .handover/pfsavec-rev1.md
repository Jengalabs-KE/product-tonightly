# pfsavec-rev1: review of oracle/pfsavec, round 1

Status: finished
Model: opus (Opus 5.6), effort high
Run: pfsavec-rev1-a1
Branch: oracle/pfsavec-rev1-a1

## Result

The work is safe to land: no blockers, no majors, 4 minors and 4 lows. Verdict: minors only. The report is `.review/pfsavec-r1.md`.

It merges cleanly with `origin/main` 5741e256d. On the merged code the API (48), phone (279) and web (50) tests I ran pass, and so do typecheck and lint for contracts, API, web and phone.

## For the orchestrator

- **Ship the web together with the API.** An app or open page built after pf23 but before this does not ask for saved things, so it stops showing them until it is updated or reloaded.
- **One claim is only half true.** The phone's Save heart "reads as pressed" in a browser, not on a real iPhone or Android phone (finding 1). The spoken name does change, so it is minor.
- **Not checked:** a real browser, a real phone or a real screen reader.

## Clean-up

I changed no code. My two test databases are dropped and my two throw-away checkouts are removed. One loose trial-merge commit (d83c74c55) is on no branch; git removes it in time.

`fastsetup db create` refuses this repository ("needs no test database"), so I made the databases with `apps/api/scripts/test-db.sh`.

## Founder said

(nothing: Nilay did not write in this session)
