# Hand-over: pex01 review, round 1

Status: finished

Model and effort: fable, high.

## What I did
Reviewed `origin/oracle/pex01-check-mac` at d3b01db1 (tip not moved) against plan row 131.01 and the [U] marks in the plan.
Spot-checked all 25 site rows and six licence rows, logged out, and ran the ops check and the read-only merge check.
Wrote `.review/pex01-r1.md`. Changed nothing in the work.

## Verdict
fix needed. Round 1: 12 findings, 0 blockers, 6 majors, 5 minors, 1 low.

The six majors, in short:
1. Eight site rows say "no" for addresses that do not exist (unregistered domains).
2. Row 11 is a betting site, not Garden City Mall, and its terms were recorded as the mall's.
3. Row 17 read Ticketsasa's flight-booking terms and reports them as the site's terms.
4. Four of six [U] marks in section 2 have no row; free model tiers were not checked.
5. MET Norway is a plain "yes" though its terms need a human to read and accept them.
6. Quicket is "no" though its robots.txt has no rule for us; the note's own rule says "ask the founder".

## Tests run
`timeout 900 python3 ops/tools/opscheck.py validate`, on the reviewed tip in a side worktree:
```
OK: 8 data files checked, 0 problem(s)
```
`git merge-tree --write-tree origin/main origin/oracle/pex01-check-mac`: clean, tree c62be54973331c4f2fb9f1ec3959a480630c2076.
No `pnpm` check, database test or GitHub Action was run.

## What is left or risky
- Do not merge; a fix part is needed, then round 2.
- No site row says yes, so `pex19` has nothing to switch on. `pex33` must not read the MET Norway row as a plain yes.
- The builder's brief caused two of the gaps: it listed only seven names instead of the plan's [U] marks, and it barred naming model hosts, which is wider than decision 146. The fix brief should correct both and should name the 25 sites, or say who picks them.
- `origin/main` moved from be34fb64 to 7cf1cff0 while this ran. The merge check was made against the new main.
- Could not read from this server: Kenya Wildlife Service (certificate error), British Council Kenya (time-out), Nairobi City County (time-out). Listed under "Not checked" in the report.
- The candidate real addresses in the report come from a web search and a DNS look-up only.
- The side worktree `../pex01-under-review` was removed after the test.

## Founder said
nothing
