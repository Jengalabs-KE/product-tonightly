Round: 2
Findings: 13
Blockers: 2
Majors: 3
1. [blocker] ops/activities/nairobi.csv:2-64. The list has 63 rows, not 120. The loader part needs 110 matched rows, so it cannot load this file. Dropping the rows that had no page was right; the result is still a main path that does not work. About 8 more things to do are named on pages the builder already cites, so a small fix closes little of the gap. Fix: Nilay decides the target and the edge cases (questions below), then a second look-up pass runs, or the loader's gate changes.
2. [blocker] ops/activities/nairobi.csv:2-64 with ops/tools/opscheck.py:174-175,303-305. No row has a map point. The spec says area and point are "always set" and the loader needs a point a row. Validate passes only because `lat` and `lon` may be empty. The hand-over's reason, "operators' pages give no coordinates", is not true: the point is in the HTML of the cited page for 16 rows (2, 3, 9, 10, 11, 14, 31, 32, 33, 35, 49, 50, 61, 62, 63, 64), and row 60 is the same venue as row 31. Fix: copy those 17, then fill the rest from open map data or from the place the loader matches; make the point required once it is filled.
3. [major] ops/activities/nairobi.csv:6,8,35,36,38,42-44,49,51,53-56,58-60,63. 18 rows miss or contradict a fact that their own `source_url` states. Booking: the picnic page (6) asks for booking a day ahead at weekends and on holidays, the tennis page (8) asks for booking a day ahead, the farm page (63) offers online booking; the rows say `walk_in`, `walk_in` and `call`. Hours: 12 rows carry no hours though the page gives them (38, 42, 43, 44, 51, 53, 54, 55, 56, 58, 59, 60), so closed days are lost (38 Sunday, 53-55 Monday, 51 public holidays). Row 49 leaves out Sunday, when the page says open. Day parts on 42, 43 and 44 are narrower than the page's hours. Price: 35 and 36 have a price on the page and none in the row; 51's page says admission is free. Row 6's page caps a picnic at 25 people; `group_max` is empty. The README line "Empty always means the page does not say" is false for these rows. Fix: re-read each cited page and fill what it states.
4. [major] ops/activities/nairobi.csv (night rows 10,16-21,24,26-33,37,40-43,52,60). 23 night rows, not 40. 12 of the 23 have no hours in the row, so their evening is the builder's reading (16-19, 28, 30, 40-43, 52, 60). The pages back 3 of those (42, 43, 60) and would add one more night row (44, open to 20:00): 24. Reaching 40 without bars and clubs is a question for Nilay, not a small fix.
5. [major] ops/activities/nairobi.csv (price columns). 0 free rows, not 20, so a "free" filter shows nothing. The hand-over says no page read says free; the page for row 51 does. Fix: mark row 51 free (0 and 0). The other 19 need Nilay's answer on what proves "free" where no operator page exists (parks, markets, open galleries).
6. [minor] ops/activities/nairobi.csv:15,47,52,62. The cited page names the place but not the activity. 52 (a play at the national theatre) cites a hall-hire home page, and a play is a dated event, which round 1's finding 6 took out. 47 (the library) cites a restoration appeal with no visiting facts; `good_with_kids=yes` has no support there. 15 (the tower view) cites a page where the tower is only a menu entry. 62's "motion-seat" is not on the page. Fix: cite the page that describes the activity, or drop the row; move 52 to the events list.
7. [minor] ops/activities/nairobi.csv:8,21,46. Prices that are lower than a visitor pays. 46 (Ngong Hills, 50 to 600) is before VAT, as its page says. 8 (tennis, 100 to 200) is before VAT and leaves out the forest entry fee the page says is paid on top. 21 (planetarium, 540 to 1,200) mixes a December discount with the standard price; the standard child price is 600. The README owns up to the VAT point. Fix: store what a head pays, VAT in; do not store a one-month discount.
8. [minor] ops/tools/opscheck.py:287-324. Day parts are not checked against the open rule or the hours. A `daylight` row marked `evening;late` passes; a row open 09:00 to 17:00 marked `late` passes. That is round 1's finding 10 (a forest at night), and nothing stops it coming back. Fix: refuse `evening` and `late` with `daylight`; with `own_hours`, refuse a day part outside the stated hours.
9. [minor] ops/tools/opscheck.py:316 and ops/activities/README.md:13,29. `own_hours` is free text. "whenever the gate is open", "Mon-Fri 9am-5pm", "09:00-25:00" and an end before the start all pass, while the README says validate checks every column. Row 31 holds `09:00-24:00`, which a strict time reader refuses. Fix: check the pattern `day[-day] HH:MM-HH:MM`, joined with `;`, and agree with the loader how midnight is written.
10. [minor] ops/tools/opscheck.py:262-265,272-273,292. Other rules that can be got round in normal use. A generic place still passes ("Bowling alley", "Nightclub", area "Various locations" or "Citywide"); only four exact words are refused. A far place passes when it has no point (area "Naivasha"), and no row has a point, so the box guards nothing today. A guide page or a bare "https://" passes as a source. A WhatsApp booking link carries a phone number past the personal-data check, because link columns are skipped, while the README says no phone numbers are stored. A `checked_on` in the future passes. Fix: refuse a number in `booking_link`; refuse a future date; require the point; treat the rest as the loader's and the reviewer's job and say so in the README.
11. [minor] .handover/pex05-fix1.md:49,114,115 and ops/activities/README.md:35,42,47,48,51. Statements that the pages do not bear out. "On the other 38 the page gives no hours": 12 of those pages give hours. "No page read says an activity is free": one does. "Operators' pages give no coordinates": 13 of the 49 pages do. "Nothing is guessed": `booking=walk_in` is a default on rows whose page says nothing about booking (horse riding 57, paintball 56). The README says the laser tag row takes its hours from the Westgate page; row 60 has no hours. Row 31's opening time (9:00) is the mall page's; the operator's own site says 10:00. Fix: correct the lines when the rows are corrected.
12. [minor] ops/activities/nairobi.csv:27,29. Age facts the format cannot hold or rounds. The soft-play page (27) gives an upper age of 12; there is no column for it, so a group of teenagers is offered it. The VR page (29) says "over 10"; the row says 10. Fix: agree with the loader whether an upper age is needed; note it in the README until then.
13. [low] ops/tools/tests/test_opscheck.py:144-202. No test for a duplicate title, a point that is not a number, a half-set minutes pair or an `http://` booking link. The code refuses all four; only the tests are missing. Fix: four short tests.
Tests: pass
Verdict: fix needed

Row numbers are line numbers of `ops/activities/nairobi.csv` (line 1 is the header), as in round 1.

**In one line:** the rebuilt list is honest and well sourced, but it is half the size the loader needs, has no map points, and 18 rows do not match their own source page. Two blockers go to Nilay.

## For Nilay

Two blockers are yours to settle, because no fix part can close them alone.

1. **The list is 63 rows; the loader needs 110.** The builder kept only rows with a readable page. That was the right call, and it is why the list is short.
2. **No row has a map point.** This one is mostly a defect of the work: 17 points sit on pages already cited, and the rest can come from free open map data.

Your four questions from the fix hand-over, with what this review recommends:

| Question | Recommendation |
| --- | --- |
| Day trips in the Nairobi list? | No. Keep Naivasha, the Mara and the like out, and give day trips their own list later. Keep the four edge rows (Limuru, Tigoni, Mlolongo, Ngong) only if each is within the 45-minute window |
| Bars, clubs and restaurants as things to do? | No, as the spec says. Then lower the night target to what exists: about 25 to 30 real night things to do, not 40 |
| A paid or keyed geocoder? | Not needed. Copy the 17 points already on the cited pages. Fill the rest from OpenStreetMap or Overture files, which rule 1 already names, or from the place the loader matches. Cost: none |
| Is 120 still right? | Not with the rule "a page that names it, or no row". Either a second pass with a person adding known venues (the wildlife service site reads in a browser, not from a server), or the loader's gate becomes "every row matches a place" |

One more for you: **what proves "free"?** Parks and markets have no operator page that says so. Choose: an open-data tag, or a person's check.

## The missed targets, one by one

| Target | Now | Severity | Defect of the work, or a question? |
| --- | --- | --- | --- |
| 120 rows (110 for the loader) | 63 | blocker | Mostly a question. Not a defect: unverifiable rows were dropped, as round 1 asked. A small part is the work: about 8 more activities are on pages already cited (virtual racing and a games club at Village Market, bumper boats and wakeboarding at Maji Magic, a kids' venue at Garden City, paintball and night racing at GP Karting, dog walks at Karura). That still leaves about 40 short |
| A map point a row | 0 of 63 | blocker | Mostly a defect. 17 rows have the point in their cited page. The builder stopped at two map services' `robots.txt` and did not try the open data files. The validator lets the gap through |
| 40 night | 23 | major | Mostly a question (bars and clubs are out by the spec). A small part is the work: page hours would firm up 3 night rows and add 1 |
| 20 free | 0 | major | Both. One page says free and the row is not marked. The rest needs a rule from Nilay |
| 40 day | 61 | met | |
| 20 with kids | 20 | met, just | Exactly 20. 19 have some support on the page (child prices, children's programmes, a kids' venue). Row 47 does not |
| Validate passes | yes | met | But see finding 2: it passes with no point |

## Round 1's findings, one by one

| # | Round 1 said | Now | Evidence |
| --- | --- | --- | --- |
| 1 | blocker: validate fails, unknown CSV | **Fixed** | `validate` prints `OK: 9 data files checked, 0 problem(s)`. The format is in `SPECS` (opscheck.py:191). 12 new tests, 31 pass |
| 2 | blocker: 73 rows name no place | **Fixed in the file, at the cost of the count** | 63 rows, 55 different places, no "Various". All 49 source pages loaded today and each names its place. The validator cannot stop generic names coming back (finding 10). The lost rows are finding 1 here |
| 3 | major: kinds outside the ten | **Fixed** | Only the spec's spellings; 9 of the ten kinds used (no Wellness row). `nightlife`, `food` and a lower-case kind are all refused |
| 4 | major: made-up sources | **Fixed** | 49 different links, none a guide page, all answer 200 and name the place. Four rows cite a page that does not describe the activity (finding 6) |
| 5 | major: facts the pages contradict | **Partly** | The old wrong facts are gone. The ten rows the builder re-checked agree with their pages; this review re-read all ten. But 18 rows miss or contradict their page (finding 3) |
| 6 | major: not things to do | **Fixed, bar one row** | No place to eat or drink only, no club night. Row 52 is a dated event (finding 6) |
| 7 | major: fewer than 40 night | **Not fixed** | 23 (finding 4) |
| 8 | major: far places | **Fixed in the file** | No Naivasha, Hell's Gate, Longonot or Mara row. Four edge rows are a question for Nilay. The guard works only through the point, and no row has one (finding 10) |
| 9 | major: columns do not carry the spec | **Partly** | The 26 columns carry every field in round 1's table, with the spec's values. Left: the point is empty on every row (finding 2); `own_hours` has no checked pattern (finding 9); `best_at` is empty on all 63 |
| 10 | major: wrong or unsafe day parts | **Partly** | Nothing unsafe is left. Day parts match the hours on the 25 rows that have hours. On the other 38 they are a reading, and 12 of those pages do give hours (finding 3) |
| 11 | major: 48 unsupported age limits | **Fixed** | 3 limits, each on its page: karting from 5, trampolines from 5, VR over 10 (finding 12 for the rounding) |

Minors and the low: 12 fixed (no members' club), 13 fixed (one row per different thing; three rows share Maji Magic, each a different activity with its own price), 14 fixed in tone but with new untrue lines (finding 11), 15 fixed (no CRLF).

## Round 1's attacks, run again

Each line is one made-up row given to `check_rows`.

| Attack | Result |
| --- | --- |
| Kind `nightlife`, `food`, `outdoors` (lower case) | refused |
| Area `Various` | refused |
| Place `Bowling alley`, `Nightclub`; area `Various locations`, `Citywide` | **passes** |
| Empty `source_url` | refused |
| The Wikivoyage guide page as source; a bare `https://` | **passes** |
| `mixed`; a free-text open rule; kids `not known`; `link` with no link | refused |
| Age `12+` | refused |
| A `daylight` row marked `evening;late`; a 09:00 to 17:00 row marked `late` | **passes** |
| Kids `yes` with age limit 18; kids `yes` and `late` only | **passes** |
| A point at Naivasha | refused |
| Area `Naivasha` or `Masai Mara` with no point | **passes** |
| The same place and thing under a slightly different title | **passes** |
| State `live` or `removed`; price `-5`, `1,500`, `1500.50`; confidence `1.5`, `nan`, `high` | refused |
| A point of `nan`, `inf`, swapped, one half missing, or 0,0 | refused |
| A phone number in the title; an email in the place name | refused |
| A phone number in a WhatsApp booking link | **passes** |
| `own_hours` as free text, `9am-5pm`, `25:00`, or ending before it starts | **passes** |
| `checked_on` in 2099 | **passes** |

The eight rules the fix hand-over lists (wrong kind, wrong day part, wrong booking, empty source, empty check date, link with no link, lowest above highest, a state other than hidden) are each refused and each has a test.

## Spot-check against the source pages

Done on 3 Dec 2026, about 15:44 to 15:50 UTC. All 49 distinct `source_url` pages were read, which covers all 63 rows, plus one second page (the Arboretum's charges). Logged out, one request a page, the client name `page-check/1.0`, `robots.txt` read first for every host and obeyed, at least 8 seconds between two requests to one host, no retry. All 49 answered 200. Nothing from a page is copied here beyond the facts.

The rows the brief named:

| Row | Place | The page supports | It does not support |
| --- | --- | --- | --- |
| 15 | KICC tower | The place. The tower is a menu entry ("View Tower/Helipad") | The activity, price, hours. The footer gives the centre's hours as 06:00 to 18:00 every day. Confidence 0.4 is fair |
| 39 | Bomas of Kenya | Place, homesteads, music and dance, "daily shows" | "Afternoon" only (no show time on the page). The page offers online booking; the row says `walk_in` |
| 52 | Kenya National Theatre | The centre and its halls for hire | That there is a play on a given day. Finding 6 |
| 61 | Virtual Delight VR, Garden City | The name, under "Entertainment", ground floor | Anything else. The mall trades to 20:00; the row stops at `sundowner` |
| 62 | 9D VR Digital Movie, Garden City | The name, ground floor | "Motion-seat". Finding 6 |
| 34 | Funscapes, Thika Road Mall | Kids' arcade, daily 10:30 to 19:00 | Nothing missing. Agrees |
| 42 | Strike Zone, Thika Road Mall | Bowling, pool, console games | The row has no hours; the page says daily 10:00 to 22:30. Finding 3 |
| 43 | SmartVR, Thika Road Mall | VR games | The row has no hours; the page says 11:00 (10:00 at weekends) to 21:30. Finding 3 |
| 44 | Kidzania Rides, Thika Road Mall | Indoor rides for children | The row has no hours; the page says daily 10:00 to 20:00. Finding 3 |
| 45 | Maasai Market, Thika Road Mall | Crafts and beadwork, every day 09:00 to 19:30, indoors | Nothing missing. Agrees |

Other rows, by result:

| Result | Rows |
| --- | --- |
| Agrees with the page on place, price, hours and age | 2, 3, 4, 5, 7, 9, 10, 14, 20, 22, 23, 24, 25, 26, 27, 29, 31, 32, 33, 34, 37, 45, 50 |
| Agrees; the page gives only the place and the activity | 11, 12, 13, 16, 17, 18, 19, 30, 40, 41, 48, 57, 64 |
| Agrees in part: the page says "10:00 till late"; the row has no hours | 28 |
| Misses or contradicts the page (finding 3) | 6, 8, 35, 36, 38, 42, 43, 44, 49, 51, 53, 54, 55, 56, 58, 59, 60, 63 |
| Price lower than a visitor pays (finding 7) | 8, 21, 46 |
| The page does not describe the activity (finding 6) | 15, 47, 52, 62 |

The detail behind finding 3:

| Row | The row says | The page says |
| --- | --- | --- |
| 6 Karura picnic | `walk_in`; no group size | No booking on weekdays; at weekends and on holidays book a day ahead. Up to 25 people |
| 8 Karura tennis | `walk_in` | Book a day ahead, by email or phone |
| 35 G-Fun Club | no price | A price for an hour and for a day |
| 36 One Off Gallery | no price | The sculpture garden has a ticket price a head; children free |
| 38 Madmax Karting | no hours | Monday to Saturday 09:00 to 18:00; closed Sunday |
| 42, 43, 44 | no hours; `afternoon;evening` or `morning;afternoon` | See the table above |
| 49 Matbronze | Monday to Saturday | Also Sunday, 09:00 to 17:30 |
| 51 NCAI | no hours, no price | Monday to Saturday 10:00 to 18:00, Sunday 12:00 to 17:00, closed on public holidays. Admission is free |
| 53, 54, 55 Maji Magic | no hours | Tuesday to Sunday 09:30 to 18:30 |
| 56 Paintball Fury | no hours | Every day 09:00 to 18:00 |
| 58, 59 JiveGolf | no hours | 09:00 to 17:00 |
| 60 Strikez laser tag | no hours | Every day 10:00 to midnight (the operator's own site) |
| 63 Brown's farm | `call` | Online booking is offered |

Map points found in the cited pages' HTML (finding 2): Garden City Mall (61, 62), Brown's (63), Westgate (31, 32, 33, 60), the Giraffe Centre (2, 64), the Sheldrick nursery (3), the National Museum (9, 10, 11), Kiambethu (14), Galleria (35), Matbronze (49) and Circle Art Gallery (50). The same museum point is also on the Karen Blixen and Nairobi Gallery pages, where it is the wrong place; a fix must not copy it to rows 12 and 13.

## Day parts on the 38 rows with no hours

| Check | Result |
| --- | --- |
| Any outdoor row with `evening` or `late`? | None. Good |
| The one `daylight` row (46, Ngong Hills) | `morning;afternoon`. Safe |
| Evening rows that are by booking (10, 21) | Both match their page: the museum night tour runs 18:00 to 22:00 for groups of 10 or more; the planetarium shows start at 17:00 and 19:00. The planetarium's public shows are on Thursday, Friday and Saturday only; the row does not say so |
| Rows whose day parts are narrower than the page's hours | 42, 43 (no morning, no sundowner), 44 (no sundowner, no evening). Finding 3 |
| Rows offered on a day the page says is closed | 38 (Sunday), 53, 54, 55 (Monday), 51 (public holidays), because the row has no hours. Finding 3 |
| Cinemas (16-19, 40, 41) `afternoon;evening` | A fair, cautious reading. No show times stored |
| Bomas (39) `afternoon` | Not on the page; a reading |
| The rest (6, 7, 11, 12, 13, 15, 28, 30, 47, 48, 57, 61-64) | Daytime readings for daytime places. Nothing wrong found, nothing unsafe |

So: nothing unsafe, three rows wrong against their page, five rows that can send a group on a closed day.

## Counts

| Count | This review | Fix hand-over |
| --- | --- | --- |
| Rows | 63 | 63 |
| Day (morning or afternoon) | 61 | 61 |
| Night (evening or late) | 23 | 23 |
| Night rows with hours in the row or by booking | 11 | not given |
| With kids | 20 | 20 |
| Free | 0 | 0 |
| Rows with a price | 13 | 13 |
| Rows with a point | 0 | 0 |
| Rows with their own hours | 25 | 25 |
| Different places; different source links | 55; 49 | 55; 49 |
| Fields a line | 26 on all 64 lines | no wrong count |
| CRLF line ends | 0 | 0 |
| Kinds | Sights and culture 14, Games and fun 13, Active and sport 10, Shows and screens 9, Outdoors 7, Family and kids 5, Wildlife 3, Views and sundowners 1, Classes and making 1, Wellness 0 | the same |

Every number in the fix hand-over's count block is true.

## Rules

- No personal data: no private person, phone number or email in the list, the README or the tool. The pages read hold staff names and phone numbers; none is in the repo or in this report.
- No copied text: titles are short and in our own words. No description column exists.
- No secrets. No change to `main`. The five fix commits are by the server's own author name and carry no vendor name or credit line.
- The data rule is kept: operators' own pages, logged out, `robots.txt` obeyed, hosts that said no were left alone.
- No GitHub Actions were run by this review.

## Tests

```
$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 9 data files checked, 0 problem(s)

$ timeout 900 python3 -m pytest ops/tools/tests/test_opscheck.py -q
...............................                                          [100%]
31 passed in 0.06s
```

Both ran on this branch at the reviewed tip (b5c1200d plus this review's two files). pytest was present; no throw-away environment was needed. No other suite was run.

## Not checked

- `kws.go.ke`: the certificate could not be verified from this session either. Not worked round. So this review cannot say whether a national park, Safari Walk or Animal Orphanage row is possible from a server.
- The builder's claim that both OpenStreetMap search services refuse automated readers in `robots.txt`. Not fetched. Whether an OpenStreetMap or Overture file can be downloaded from the server was not tried.
- The other hosts the fix hand-over lists as unreadable. Not re-tried.
- The booking links on rows 3, 14, 21, 24, 40 and 41 were not opened, beyond the two that are also the source page.
- Facts the README says sit on a second page: the Giraffe Centre's hours (its FAQ page) and the escape room's hours (its home page). The Karura entry fees are in a PDF linked from the cited page; not read.
- The Sheldrick page holds several map points, one for each of its sites. Which one is the Nairobi nursery was not confirmed.
- The spec file is not on this branch. The fields were taken from round 1's table, and the header was not compared with pex20 or pex22.
- Pages change. The checks hold for 3 Dec 2026.
- Travel times for the four edge rows (Limuru, Tigoni, Mlolongo, Ngong) against the 45-minute window.
