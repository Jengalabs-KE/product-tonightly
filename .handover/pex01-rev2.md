# Hand-over: pex01 review, round 2

Status: finished

Model and effort: fable, high.

## What I did
Reviewed the fix diff `git diff ff8533cb c5586695` on `oracle/pex01` (tip 332f1284) against round 1's findings and the plan row's done line.
Re-read a short set of sites and licence pages, logged out, and ran the two tests.
Wrote `.review/pex01-r2.md`. Changed nothing in the work.

## Verdict
fix needed. Round 2: 6 findings, 0 blockers, 1 major, 3 minors, 2 low. Tests: pass.

All six majors of round 1 are fixed. One new major came from checking the only site "yes" hardest:

1. Row 13 (Westgate) says film times are a "no" because robots.txt bars `/cinema/`. The film line-up and times are on `/movies/today-lineup`, which robots.txt allows. So the row's "yes for the open pages" covers film times while the row says it does not, and row C3 answers the [U] mark on cinema times with the same wrong fact. A fix in two cells.

The minors, in short:
2. The Wikimedia rows say there is no fixed read limit; there is one (200 requests a minute with a proper User-Agent, 10 without, 3 at once).
3. The proof for the changed addresses is only in the fix hand-over, not in the note; rows 5 and 21 do not say the address was never proven on the site.
4. Row 13's terms cell leaves out "all rights reserved", "may change without notice" and the "last updated" date.

Low: MET Norway extras for `pex33`; Nairobi Now last posted in April 2026.

## Tests run
- `timeout 900 python3 ops/tools/opscheck.py validate`: `OK: 8 data files checked, 0 problem(s)`
- `grep -c '^|' knowledge/research/2026-12-explore-source-facts.md`: `46` (the note states 46)
- No `pnpm` check, database test or GitHub Action was run.

## What is left or risky
- A fix for finding 1, then one targeted check. Until then `pex19` must not take row 13 as written.
- `pex46` should take the Wikimedia limits from finding 2, not from the rows.
- Rows 11 and 21 could be read from this network and are the malls' own addresses; the report gives what was seen. Row 5 gave the same certificate error here, so it still rests on outside proof.
- The founder still decides: the list of 25 sites, the two proposed listing guides, and whether the Westgate "yes" is wanted at all before any reader is switched on.
- Not checked: rows 4, 7 and 25 (not tried again), the rows the diff did not change, and the search results behind C1 to C3. The full list is in the report.
- This session pushed only `claude/pex01-rev2-a1-203e69`. The repo rule asks cloud sessions for a `cloud/` branch name; the name used is the one this session was assigned.

## Founder said
nothing
