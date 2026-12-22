# pf20-fix1-rev: hand-over

Status: finished
Model: opus. Effort: high.
Kind: independent review, report only.

## Founder said

Nothing.

## Result

Not ready to land. 0 blockers, 5 majors, 6 minors. The report is `.review/pf20-fix1-r1.md`.

1. Phone: made-up Explore and pretend venue answers are blocked only when the store setting is exactly `1`. Missing or misspelt lets them through.
2. Web night page: says "Leave now" for a cancelled event and never says it is cancelled.
3. The push reminder for a cancelled event still goes out.
4. "It's on" still stands over a cancelled event. The guest link is the worst.
5. Table size leaves out guests who are in: one organiser and four guests ask for a table for 1.

## What changed

Two files: `.review/pf20-fix1-r1.md` and this hand-over. No product code. The merge was local and was not pushed.

## Tests

```
database (pgTAP)      Result: PASS
contracts             Tests  278 passed (278)
huddle-engine         Tests  238 passed (238)
ranking               Tests  345 passed (345)
ranking, database     Tests  136 passed (136)
ranking, SQL          total 299 checks, 2 failed, 1 files with problems   (known)
notify                Tests  268 passed (268)
notify, database      Tests  96 passed (96)                               (1 is my throwaway)
whatsapp              Tests  846 passed (846)
agents                Tests  2183 passed (2183)
API, half 1           Tests  606 passed | 6 expected fail (612)
API, half 2           Tests  1 failed | 770 passed | 4 expected fail (775) (time limit; passes alone)
API takes, database   Tests  130 passed (130)
API WhatsApp, db      Tests  51 passed (51)
API ask, database     Tests  1 failed | 91 passed (92)                    (fails on main too)
web, half 1           Tests  877 passed (877)
web, half 2           Tests  853 passed (853)
phone, half 1         Tests  725 passed (725)
phone, half 2         Tests  992 passed | 2 skipped (994)
first screens         57 measured, 0 over 300 KB
```

Types and lint: no errors in the nine packages and apps changed.

## Done when

- **Review on a local merge, not pushed:** yes.
- **M1 to M4, U8, U23, U24, U11, U12, U17 and U2 looked at first:** yes.
- **Each other row checked in the code:** yes, a table in the report.
- **What broke nearby (old apps, grants, first-screen size):** yes. Nothing broke.
- **Do the two migrations depend on their numbers or order:** no. They can be renumbered. `20261222160000` clashes with two other unlanded branches.
- **Tests of the changed packages, with the database:** yes.
- **Report written in the asked format:** yes.

## Known limits

- Findings 1, 2, 3 and 5 were proved by running code. Finding 4 was read in the code, not drawn.
- The two known ranking SQL failures were not run on `main` here. An earlier hand-over names the same two.
- No real phone, no real WhatsApp number, no browser tests, no GitHub Actions.

## What is left

Fix findings 1 to 5, then a second review round on those. Renumber the first migration when landing, if another branch with the same number lands first.
