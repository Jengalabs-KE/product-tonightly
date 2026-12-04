# plmn10-fix1 hand-over

Status: finished

Model: sonnet, effort: medium. Attempt 1.

## What I did

The findings were written against a 120-row list. `main` has 67 rows, so most row numbers do not match. I checked each finding against the file on `main`.

| # | Result |
| --- | --- |
| 1 | Fixed. README now says the rows are not yet checked by a person. "Facts only" now says "not yet spot-checked". The guide-page links (rows 12, 13 ...) and `.handover/pex05-list.md` do not exist on main or are outside my list: not done. |
| 2 | Partly fixed. README now says `walk_in` on horse riding and paintball is our default. The piano bar line is corrected. The `.handover/pex05-fix1.md` lines are outside my list: not done. |
| 3 | Not true on main. No members' club rows. |
| 4 | Not true on main. No near-duplicate nightclub, nyama choma or campsite rows; Karura has 5 distinct rows. |
| 5 | Not done. The GP Karting page answers 200, robots allow it, and it gives prices, hours and the activities. It gives no coordinates, and I could not check an Overture point. A row needs a sourced map point. Named in README. |
| 6 | Fixed by dropping both farms. Brown's row removed (Kiambethu was already out). README "about 18 km" line corrected: only Mlolongo (18.6 km) is an edge row. |
| 7 | Fixed. Piano bar now `mon-sun 18:00-03:00` (page: "Open Daily", 6 P.M. to 3 A.M.). Mr. Pang price 5000 (a minimum spend; README says so). Strikez bowling now 10:00-00:00 with `late` (page: Mon-Sun 10:00am - 12:00am). Mr. Pang stays as a bar row. |
| 8 | Fixed. Added Hudson Tavern (JW Marriott dining page: every day 12:00-01:00), at the hotel's point shared with Mr. Pang. |
| 9 | Not true on main. Rows 15, 47, 52, 62 are not the rows described. |
| 10 | Not true on main. Tennis is 116 to 232 (VAT in); no Ngong Hills row; planetarium is 600 to 1200. |

README counts updated: 67 rows, 32 night, 7 bars and clubs.

## Files changed

- ops/activities/nairobi.csv
- ops/activities/README.md
- .handover/plmn10-fix1.md

## Tests run

- `python3 ops/tools/opscheck.py validate`: `OK: 10 data files checked, 0 problem(s)`
- `python3 -m unittest discover -s ops/tools/tests`: `Ran 133 tests ... OK`
- No new tests: the changes are data and wording. The test files sit outside the allowed list.

## Self-check

No file outside the list changed. No workflow or migration change.

## Known limits

- Web checks were one plain request per page with robots.txt read for GP Karting.
- Strikez and Hudson Tavern hours come from their pages; map points are as before.

## What is left or risky

- Finding 5 (GP Karting rows): needs a sourced map point.
- Parts of findings 1 and 2 sit in `.handover/pex05-*.md`, outside this part's list.
- No person has spot-checked the rows.

## Blocked on

Nothing.

## Founder said

(nothing typed in this session)
