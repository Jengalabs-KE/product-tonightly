# Hand-over: pex05 chk2 (targeted check 2 of fix2)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/pex05-chk2-a1-t1di64, from oracle/pex05 at 5c70029b.
Report: `.review/pex05-c2.md`

## Result

- Check 2: Fixed 5, Still open 0, Tests pass. No new blocker or major.
- Round 2's five blockers and majors are closed under Nilay's answers of 4 Dec 2026:
  - Row count: 67, my own count, accepted as about 71.
  - Map points: 67 of 67, required by the validator, and spot-checked against the pages and Overture.
  - The 18 rows: re-read on 13 pages, all agree.
  - Night rows: 31.
  - Free rows: 1 (NCAI, whose page says admission is free).
- 10 new minor or low findings. The ones that matter most:
  - The GP Karting rows and the escape room FAQ were dropped as a "bot check", but both pages answered 200 with full text today.
  - Kiambethu was dropped and Brown's kept, though they are 1.3 km apart. The "about 18 km" figure is 23 km.
  - Four rows leave out facts their page states: the piano bar's hours, Mr. Pang's KES 5,000 minimum spend, the Strikez bowling hours and the escape room's group size.
  - Hudson Tavern, on a page fix2 already cites, was left out.
  - Day parts are not checked on rows without their own hours.
- Shortfalls: the gap to about 71 rows is a small defect, about 4 rows that can come back. The gap to about 40 night rows is mostly a real limit.
- Tests: `opscheck.py validate` passes. pytest: 41 passed.
- Web: 30 pages on 21 hosts, `robots.txt` first, all 200, no blocked host. Overture places were read from the public bucket without a key.

## Next

- A small fix part can close items 1 to 4 of the report: restore GP Karting, decide on the two farms together, carry the four missed facts and add Hudson Tavern. Items 5 to 7 are validator hardening.

## Founder said

(nothing in this session)
