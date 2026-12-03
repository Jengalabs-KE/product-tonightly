# Hand-over: pex05, review round 2

Status: finished

Model: fable, effort: high
Branch: `claude/pex05-rev2-a1-c9ldwl` (from `oracle/pex05` at b5c1200d)
Started: 2026-12-03 15:41 UTC. Finished: 2026-12-03 15:55 UTC.

## Result

Report: `.review/pex05-r2.md`

```
Round: 2
Findings: 13
Blockers: 2
Majors: 3
Tests: pass
Verdict: fix needed
```

The rebuilt list is honest and well sourced. It is still half the size the loader needs, has no map points, and 18 rows do not match their own source page.

## The two blockers (for Nilay)

1. **63 rows, and the loader needs 110.** Mostly a question, not a defect: the builder was right to drop rows with no page. A small fix adds about 8 rows. The rest needs Nilay's answer on the target, day trips, and bars and clubs.
2. **No map point on any row.** Mostly a defect of the work. The point is already on the cited page for 17 rows. The rest can come from free open map data or from the place the loader matches. No paid geocoder is needed.

## The three majors

3. 18 rows miss or contradict a fact on their own source page: booking on 3 rows, hours on 12, a missing Sunday on 1, prices on 3, and one "admission is free" that the row does not carry. Five rows can send a group on a day the page says is closed.
4. Night rows: 23 of 40. Page hours would make it 24. Reaching 40 without bars and clubs is a question for Nilay.
5. Free rows: 0 of 20. One page says free (row 51). The rest needs a rule for what proves "free".

## Round 1's blockers and majors

| # | Now |
| --- | --- |
| 1 validate fails | fixed |
| 2 rows with no place | fixed in the file, at the cost of the count |
| 3 kinds | fixed |
| 4 made-up sources | fixed |
| 5 contradicted facts | partly (the old ones are gone; 18 new mismatches) |
| 6 not things to do | fixed, bar row 52 |
| 7 night rows | not fixed |
| 8 far places | fixed in the file |
| 9 columns | partly (no point; hours pattern not checked) |
| 10 day parts | partly (nothing unsafe; 12 pages give hours the rows lack) |
| 11 age limits | fixed |

## What I did

- Read only the fix diff `48163af1..d4688dba`, round 1's report and the fix hand-over.
- Recounted the list: every number in the fix hand-over's count block is true.
- Ran 76 made-up rows against the validator, round 1's attacks among them. The eight promised rules hold and are tested. Nine kinds of bad row still pass (findings 8 to 10; the table is in the report).
- Read all 49 source pages once each, plus one second page: logged out, client name `page-check/1.0`, `robots.txt` obeyed, 8 seconds between requests to one host, no retry. All 49 answered 200.
- Checked day parts on the 38 rows with no hours: nothing unsafe.
- Checked the rules: no personal data, no copied text, no secrets, no `main` change.

## Tests run

- `timeout 900 python3 ops/tools/opscheck.py validate`: pass, `OK: 9 data files checked, 0 problem(s)`.
- `timeout 900 python3 -m pytest ops/tools/tests/test_opscheck.py -q`: pass, `31 passed`. pytest was present.
- No other suite. No GitHub Actions.

## Files changed

- `.review/pex05-r2.md` (new)
- `.handover/pex05-rev2.md` (new)

Nothing else. Report only; nothing was fixed.

## Not checked

- `kws.go.ke` (certificate error here too; not worked round).
- The two map services' `robots.txt`, and whether open map files download from the server.
- The spec file and the pex20 and pex22 headers (not on this branch).
- Booking links, and facts on second pages (Giraffe Centre hours, escape room hours, Karura entry fees).

## Founder said

Nothing. Nilay did not type in this session.
