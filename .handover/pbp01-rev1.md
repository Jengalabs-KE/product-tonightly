# Hand-over: pbp01, review round 1

Status: finished
Model: opus, effort: high
Branch: the one this session was assigned (pbp01 rev1, attempt 1)
Reviewed: `git diff 56b566e0..oracle/pbp01` (head 136de0be)
Report: `.review/pbp01-r1.md`

## Result

- Findings: 12. Blockers: 0. Majors: 3. Minors: 7. Low: 2.
- Tests: pass (all three brief commands; output pasted in the report).
- Verdict: fix needed.

## The three majors, in short

1. 25 rows say "Ask Nilay" where plan section 2 says the status is unknown and off (BIEA, Thika Road Mall, Prestige Plaza, Westgate, The Junction, the nine business-list rows, the eleven media rows with no feed). Fix: an unknown status that cannot be switched on.
2. The check blocks "on" only for No and Never. The paused Google-data vendor file, any Ask Nilay row and any Feed terms [U] row can be switched on and the check still says OK. Fix: "on" only for Clear rows plus a named exception for Luma (decision 2 open).
3. Live own-data sources (submissions, WhatsApp posters, claimed venues, user signals) and Overture say "off"; `ops/sources/sources.csv` and plan 1a say they are on. pbp20 says an off source never alerts, so the submissions queue check would not fire. Fix: set switches from the live state; list the sources.csv and plan disagreements for Nilay.

## Brief questions answered

- Luma "on" with "Ask Nilay": right as a record of today (plan 1a, 2d, 8a decision 2); the check should name it as the one exception.
- Check not wired into `validate`: Done-when "validate passes" is met as written; logged as a minor for a later part (opscheck.py is outside this part).
- Model identifier in commit 67d807a: confirmed; minor; no history rewritten. Nilay decides at landing.
- Personal data in the CSV: none found.

## What I did not do

- Fixed nothing (report only).
- Did not merge main or any other branch. Did not run CI.

## Founder said

Nothing was said in this session.
