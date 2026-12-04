Round: 1
Findings: 15
Blockers: 2
Majors: 9
1. [blocker] ops/activities/nairobi.csv:1 with ops/tools/opscheck.py:347. `python3 ops/tools/opscheck.py validate` fails on this branch: "activities/nairobi.csv: unknown CSV". The done line says "validate passes". Once this file is on main, validate fails for every later row that runs it. Fix: add a rule for `activities/nairobi.csv` to `SPECS` in the same branch (header, the ten kinds, the five day parts, the allowed booking, indoor and open-rule values, a link on every row), and hand over only when validate prints OK.
2. [blocker] ops/activities/nairobi.csv:16,33,40-44,48-64,66-69,71-78,83-88,90-110,112-121. 73 of 120 rows name no place that can be matched: 67 have a generic place name ("Bowling alley", "Nightclub", "Pottery studio", "Spa"), 4 are doubtful (33, 40, 66, 116) and 2 name only a region (16, 115). 51 rows have the area "Various", where the spec says area and point are "always set". At most 47 rows name a real place, so pex22 ("110 or more match a place") cannot load this file. Fix: a real look-up that gives every row one named operator or place and its area.
3. [major] ops/activities/nairobi.csv:24,25,27-29,31-39,64,66-77,83-88,95-100,103-109. 46 rows use six kinds that are not among the spec's ten: food (15), nightlife (14), shopping (8), museum (5), tour (3), craft (1). None of the 14 kind values is written as the spec writes it. Two of the ten kinds have no row at all: "Family and kids" and "Shows and screens" (the theatre and cinema rows 89, 90, 91 are filed as "culture"). Fix: use the ten kinds only, one agreed spelling each, checked by validate.
4. [major] ops/activities/nairobi.csv:7-11,23,27,29,32,34,35,40-46,48-51,53-64,67,68,71,73-77,79,80,84-89,91-93,96,97,99-102,104,105,107,109-111,114,115,121. 68 rows carry a made-up source. 58 point at the general Nairobi city-guide page, which mentions neither their place nor their activity. 9 point at three guide pages that do not exist (`Karura_Forest`, `Ngong_Hills`, `Masai_Mara` all answer 404). Row 27 points at the wrong organisation. A further 19 rows (52, 66, 69, 72, 78, 83, 90, 94, 95, 98, 103, 106, 108, 112, 113, 117-120) name no place, and the guide page only mentions that kind of thing in general. The spec's rule "a card with no source is never shown" is got round by a filler link. The goal "from operators' own pages and open data" is not met: no page was read. Fix: each row links the page that holds its facts; a row with no such page is left out.
5. [major] ops/activities/nairobi.csv:3,14,18,27,79,82,111. Facts that the loaded pages, or the rows themselves, contradict. Rows 18 and 82 say the Arboretum is free; the cited guide page says there is an entrance fee. Rows 79 and 111 say Ngong Hills is free; the guide says an entry fee is paid at the station, and row 11 itself prices the same place. Row 3 says under 1,000 a head; the operator's own rates show the non-resident adult rate is above that. Row 27 puts the Railway Museum in "South C"; the guide places it in the city centre. Row 14 names its place "Hell's Gate and Longonot", two different parks. These are 7 of the few rows that could be checked, so the other prices, hours and group sizes cannot be trusted either. Fix: take price, hours and area from the operator's page, row by row.
6. [major] ops/activities/nairobi.csv:69,70,73,74,76,77,83,84,86-88,91-93,95-100,103-109,118. 28 rows are not things to do by the spec's own test. 14 are places to eat or drink only (69, 70, 73, 74, 76, 77, 99, 103-109). 6 are club or music nights (83, 84, 95-98); the spec gives "a Saturday club night" as its example of an event. 8 are dated or occasional (86, 87, 88, 91, 92, 93, 100, 118: "weekly", "show times", "event nights", "opening nights", "event days"). Fix: drop them, or move them to the places and events lists.
7. [major] ops/activities/nairobi.csv:51-121 (the 40 night rows). "At least 40 night" does not hold. The file has exactly 40 rows with evening or late. Take out the rows of findings 6 and 8 and 16 are left (51, 52, 54, 55, 56, 59, 61, 78, 85, 89, 90, 101, 102, 111, 112, 114). Only 2 of those name a place (89, 111), and 111 is unsafe (finding 10). Fix: the look-up needs about 40 real night things to do at named venues (cinemas, theatres, bowling, karaoke, escape rooms).
8. [major] ops/activities/nairobi.csv:14-17,109,110,113,115. Rows far outside Nairobi are carried as Nairobi: Mount Longonot, Hell's Gate, Lake Naivasha, Crescent Island and a lake lodge dinner (about 90 km away), the Masai Mara (hours away by road), "night game viewing at a lodge" and a 24-hour "camping weekend". Explore's Now window means reachable within 45 minutes. Fix: leave them out of the Nairobi file, or Nilay decides that day trips get their own list.
9. [major] ops/activities/nairobi.csv:1 and .handover/pex05-list.md:3. The columns do not carry the spec's fields, so the done line "the spec's columns" is not met. The hand-over's reason, that the spec "names no columns", is false: `docs/product/20-explore-and-things-to-do.md` lines 50 to 72 fix every field and its allowed values. Gaps: one `how_long_hours` where the spec wants lowest and highest in minutes; no "best at"; no map point; `price_band` words where the spec wants lowest and highest price; `booking` is `link` on 40 rows with no link column (37 of them have only a guide-page address); `indoor_outdoor` uses `mixed` on 16 rows where the spec says `both`; `open_rule` is free text with 37 different values, and only 3 rows (11, 14, 79) use an allowed one; `good_with_kids` has no "not known"; no state. Fix: agree the header with pex20 and pex22 first, then fill it. The full map is below.
10. [major] ops/activities/nairobi.csv:51,69,80,81,82,111,113. Day parts that cannot be right or are unsafe. Row 111 sends people to Ngong Hills as a free walk-in between 19:00 and 05:00; by the guide page it is a forest reserve where an entry fee is paid at a station. Row 80 is a "sunset picnic" whose own open rule says the park closes at 18:00. Rows 81 and 82 are sundowner rows with a daytime or gate-hours rule. Row 51 is marked good with kids and "late" (23:00 to 05:00). Row 69 is a lunch marked morning. Row 113 lasts 24 hours and is marked morning and afternoon. Fix: set day parts from the operator's real hours.
11. [major] ops/activities/nairobi.csv:8,11,14,15,35,41-47,50,53-55,58-63,66,68,76-78,83-89,92,95-100,102-104,106,110,111,114. 48 rows carry an age limit that no source supports. The spec uses age as a hard limit that removes an item from a family's results. A public market (35), a neighbourhood walk (66) and a public hill (11, 111) have no operator who could set one. Fix: leave the age limit empty unless the operator states it.
12. [minor] ops/activities/nairobi.csv:45,46,47. Members' clubs are listed as things anyone can book by link. Row 46's own open rule says "member guest". Fix: drop them, or say who may play and how.
13. [minor] ops/activities/nairobi.csv:9,10,18,19,69,80-82,95-97,106,112,113. Near-identical rows pad the count to 120: three generic nightclub rows (95, 96, 97), two nyama choma rows (69, 106), two campsite rows (112, 113), park walk and park sunset pairs (18 and 82, 19 and 81), and five Karura rows where the spec's example has three (9 and 10 split its "waterfall picnic"; 80 is a third picnic). Fix: one row per real, different thing.
14. [minor] ops/activities/README.md:3,10 and .handover/pex05-list.md:1,7. Words that read as more checked than the work is. The README opens with "Facts only" for rows nobody checked. It says the link is "the operator's own page where one is known (parks, museums, named venues)", but 23 rows that name a real park, market, mall, club or theatre (12, 13, 18-23, 29, 32-39, 45-47, 81, 82, 89) point at the city guide. The hand-over says `Status: finished` and "Targets met: yes" while its own lines say validate fails and the source rule is not met. The README's column list does match the file. Fix: head the README "Unverified first pass: do not load".
15. [low] ops/activities/nairobi.csv:1-121. The file has Windows line ends (CRLF) on all 121 lines. No other file under `ops/` has them. Fix: save with plain line ends.
Tests: fail
Verdict: fix needed

Row numbers in this report are line numbers of `ops/activities/nairobi.csv` (line 1 is the header, so the first row is line 2).

**In one line:** this branch cannot go to the merge seat as it is. It needs a rerun as a real look-up, not a small fix part: 73 rows have no place, 68 have a made-up source and no row was checked.

## Is round 1 earned? (decision 144 (6))

- A definition of done: yes, the plan row's done line. It has no test for "the kind is one of the ten" or "the row is a thing to do", which is how findings 3 and 6 got through.
- The builder ran the checks and pasted the output: yes. The validate line and the counts are in its hand-over, and both are true.
- A self-check with known limits: yes, and the limits are stated honestly.

Round 1 is earned. The work itself is an 80-second first pass (commits at 14:59:43 and 15:01:03) written from memory.

## The hand-over's claims, one by one

| Claim | True? | Shown by |
| --- | --- | --- |
| "the pex02 spec ... names no columns, so the default column list was used" | No | The spec, lines 50 to 72 ("The fields"), fixes 17 fields and their allowed values. It gives no CSV header names, but it does fix what the columns must hold. Finding 9 |
| 120 rows | Yes | Recount: 120 rows, 18 columns, every row has 18 fields |
| Counts: day 88, night 40, kids 74, free 30, empty `source_url` 0 | Yes | Recount gives the same five numbers |
| "No pages were fetched: rows are from general knowledge, unverified" | Yes | Three of the guide addresses do not exist; a fetched page would have shown that |
| `checked_on` empty and `confidence` 0.3 on every row | Yes | Recount: 120 empty, 120 at 0.3 |
| validate fails with 1 problem; no rule was added | Yes | Run again here; output under "Tests" |
| "all lines are my own" | Yes, as far as checked | No title or text in the file matches the pages read. The file has no description column |
| "the 10-row reviewer spot-check has NOT been done" | Yes | Done in this review, below |

Its stated limits, judged:
- "many rows are generic and need a named operator": a finding (2). 67 rows.
- Many links are the general guide page: a finding (4). 92 rows share that one address.
- URLs not checked to load: a finding (4). 9 rows point at pages that do not exist.
- "Does not meet the 'from operators' own pages' intent yet": a finding (4). It is the plan row's goal, not an extra.

## The done line, part by part

| Part | Met? | Note |
| --- | --- | --- |
| 120 rows | Yes | 120 |
| The spec's columns | No | Finding 9 |
| A source link each | In form only | 0 empty links, but 68 are made up (finding 4). At best 23 rows link a page that loads, is the right one and names the place |
| At least 40 day | Yes as filed (88) | 37 are day things at a named place in or near Nairobi |
| At least 40 night | No | 40 as filed, 16 after findings 6 and 8, 2 at a named place (finding 7) |
| At least 20 with kids | Yes as filed (74) | 33 at a named place |
| At least 20 free | Yes as filed (30) | 19 at a named place; the pages contradict 4 of them (18, 79, 82, 111); 3 are malls (37, 38, 39) |
| validate passes | No | Finding 1 |

## Counts

| Count | This review | Hand-over |
| --- | --- | --- |
| Rows | 120 | 120 |
| Day (any of morning, afternoon) | 88 | 88 |
| Night (any of evening, late) | 40 | 40 |
| With kids | 74 | 74 |
| Free | 30 | 30 |
| Empty `source_url` | 0 | 0 |
| Sundowner only | 4 (79, 80, 81, 82) | not given |
| `free` against `price_band` mismatches | 0 | not given |
| Rows that name one findable place in or near Nairobi | 44 (36 different places) | not given |
| Rows that name a findable place about 90 km away | 3 (14, 15, 17) | not given |
| Rows that name no place that can be matched | 73 | "many" |
| Rows with none of findings 2, 6 and 8 | 43 | not given |

Distinct kinds in the file (14), against the spec's ten:

| Kind in the file | Rows | The spec's kind |
| --- | --- | --- |
| outdoors | 24 | Outdoors |
| wildlife | 6 | Wildlife |
| wellness | 1 | Wellness |
| sport | 12 | Active and sport (a different word) |
| games | 9 | Games and fun (a different word) |
| class | 6 | Classes and making (a different word) |
| views | 6 | Views and sundowners (a different word) |
| culture | 10 | Sights and culture; but rows 89, 90, 91 belong to Shows and screens |
| museum | 5 | **Not one of the ten.** Belongs to Sights and culture |
| craft | 1 | **Not one of the ten** |
| shopping | 8 | **Not one of the ten.** Markets are Sights and culture; malls are places |
| tour | 3 | **Not one of the ten** |
| food | 15 | **Not one of the ten.** Mostly places to eat |
| nightlife | 14 | **Not one of the ten.** Places and events |
| (none) | 0 | Family and kids |
| (none) | 0 | Shows and screens |

Distinct source addresses (14):

| Address | Rows | Lines |
| --- | --- | --- |
| en.wikivoyage.org/wiki/Nairobi | 92 | all others |
| www.kws.go.ke/ | 5 | 2, 5, 6, 14, 15 |
| www.museums.or.ke/ | 5 | 24-28 |
| en.wikivoyage.org/wiki/Karura_Forest | 5 | 7-10, 80 |
| en.wikivoyage.org/wiki/Ngong_Hills | 3 | 11, 79, 111 |
| en.wikivoyage.org/wiki/Naivasha | 2 | 16, 17 |
| www.giraffecentre.org/ | 1 | 3 |
| www.sheldrickwildlifetrust.org/ | 1 | 4 |
| www.bomasofkenya.co.ke/ | 1 | 30 |
| www.kazuri.com/ | 1 | 31 |
| www.kicc.co.ke/ | 1 | 65 |
| www.carnivore.co.ke/ | 1 | 70 |
| en.wikivoyage.org/wiki/Masai_Mara | 1 | 115 |
| www.parkrun.com/ | 1 | 116 |

The commonest address is shared by 92 rows. Every operator address is a bare home page, not the page that holds the fact.

Sources across the whole file, by what the page shows:

| Result | Rows | Lines |
| --- | --- | --- |
| The page loads, is the right one and names the place | 23 | 3, 4, 12, 13, 16-22, 24-26, 28, 33, 36-39, 47, 81, 82 |
| The page does not exist (404) | 9 | 7-11, 79, 80, 111, 115 |
| The wrong organisation | 1 | 27 |
| The guide page mentions neither the place nor the activity | 58 | 23, 29, 32, 34, 35, 40-46, 48-51, 53-64, 67, 68, 71, 73-77, 84-89, 91-93, 96, 97, 99-102, 104, 105, 107, 109, 110, 114, 121 |
| The row names no place; the guide mentions that kind of thing only | 19 | 52, 66, 69, 72, 78, 83, 90, 94, 95, 98, 103, 106, 108, 112, 113, 117-120 |
| The page did not load here (see "Not checked") | 10 | 2, 5, 6, 14, 15, 30, 31, 65, 70, 116 |

Rows 12 and 13 are named on the guide page only in passing and with other spellings. For the 23 rows in the first line the page supports that the place exists. It supports the row's price only for row 3, and there only in part.

## Columns against the spec

| Spec field (lines 50 to 72) | CSV column | Gap |
| --- | --- | --- |
| Title, our own words | `title` | None. No copied title found |
| Kind, one of the ten | `kind` | 14 values, 6 outside the ten (finding 3) |
| Place, linked where there is one | `place_name` | A name only; 67 rows generic (finding 2) |
| Area and point, always set | `area` | "Various" on 51 rows. **No point column** |
| Day parts | `day_parts` | The five allowed words, joined with `;`. Some cannot be right (finding 10) |
| How long, lowest and highest, in minutes | `how_long_hours` | One number, in hours |
| Best at: `sunrise`, `sunset`, none | none | **Missing.** Rows 79 to 82 and 115 need it |
| Price band, lowest and highest a head | `price_band` | Four words, no numbers |
| ("Free" when both prices are 0) | `free` | An extra column that repeats `price_band`; the two agree on all 120 rows |
| Booking: `walk_in`, `link`, `call`, `partner`; the link | `booking` | `walk_in` 80, `link` 40. **No link column** |
| Indoor or outdoor: `indoor`, `outdoor`, `both` | `indoor_outdoor` | `mixed` on 16 rows where the spec says `both` |
| Weather matters | `weather_matters` | yes or no. Fits |
| Group size, smallest and largest | `group_size` | "1-20" in one column. Fits once split; every value is a guess |
| Age limit, the lowest age or none | `age_limit` | "all" or "12+". Fits once parsed; 48 limits are guesses (finding 11) |
| Good with kids: true, false, not known | `good_with_kids` | yes or no only. No "not known" |
| Open rule: `place_hours`, `own_hours`, `daylight`, `by_booking` | `open_rule` | Free text, 37 values. Only "daylight" (3 rows) is allowed. No week of hours |
| Sources | `source_url` | One link a row; see finding 4 |
| Check time | `checked_on` | Empty on all 120 |
| Confidence | `confidence` | 0.3 on all 120 |
| State: `live`, `hidden`, `removed` | none | Missing. Every row should start hidden |

## Spot-check

Done on 3 Dec 2026, logged out, one request for each of the 14 distinct addresses, a plain client name, 6 seconds between requests to one host, no retry. Nothing from a page is copied here.

Six rows with an operator's own address:

| Row | Address | Loads? | Right organisation? | Supports the row? | Copied text? |
| --- | --- | --- | --- | --- | --- |
| 3 Walk with giraffes | giraffecentre.org | Yes | Yes | In part. The rates are on the page. `under_1000` is true for residents only; the non-resident adult rate is above 1,000. No hours on this page | No |
| 4 Baby elephant orphanage visit | sheldrickwildlifetrust.org | Yes | Yes | No. The home page has no visiting hour, price or booking rule; it links a visiting page, which is the real source | No |
| 24 Karen Blixen Museum tour | museums.or.ke | Yes | Yes, it is in the site's museum list | Existence only. No hours or prices on the home page | No |
| 26 Snake Park at the museum | museums.or.ke | Yes | Yes | Existence only | No |
| 27 Nairobi Railway Museum | museums.or.ke | Yes | **No.** The site's museum list does not have it, and the guide page lists it under the railway company's contact | No. The area "South C" is also wrong | No |
| 28 Nairobi Gallery visit | museums.or.ke | Yes | Yes | Existence only | No |

Six rows with a Wikivoyage address:

| Row | Address | Loads? | Supports the row? | Copied text? |
| --- | --- | --- | --- | --- |
| 8 Karura Forest cycle | wiki/Karura_Forest | **No, 404.** No such page | No. The Nairobi guide page does describe the forest, but the row does not cite it | No |
| 111 Stargazing at Ngong | wiki/Ngong_Hills | **No, 404** | No. The Nairobi page says a fee is paid at the station; the row says free | No |
| 115 Masai Mara sunrise safari | wiki/Masai_Mara | **No, 404** | No | No |
| 17 Crescent Island walk | wiki/Naivasha | Yes | Existence only. The page names the island | No |
| 40 Karen Waterfalls day trip | wiki/Nairobi | Yes | **No.** The page has no waterfall in Karen. This reviewer could not find that such a place exists | No |
| 55 Escape room | wiki/Nairobi | Yes | **No.** The page does not mention escape rooms | No |

Seen on the way: the guide page names real venues that the generic rows could have used (an ice rink at a named centre for row 52, a named tea farm for row 72, a named arts centre for row 118, named clubs and a campground). That shows a real look-up is possible.

## Ready for pex22?

No. pex22 cannot load this file as it is: 46 rows have a kind outside the ten, 73 rows cannot match a place against the 110 it needs, and the columns do not carry the spec's fields.

What a rerun should do first, in order:
1. Agree the header with pex20 and pex22, field by field from the spec (finding 9).
2. Add the validate rule for that header, so validate passes and enforces the kinds and values (findings 1, 3).
3. Rerun as a real look-up. Keep the 43 rows that name a real Nairobi place and are things to do; check each on its operator's page. Replace the 67 generic rows with named operators. Take out places to eat or drink, club nights and dated events (finding 6).
4. Fill only what a page states: price, hours, age limit, booking link. Leave the rest empty, and fill `checked_on` (findings 5, 10, 11).
5. Recount the targets on the cleaned list. Night needs about 40 real things to do at named venues (finding 7).
6. Then review round 2.

Two questions for Nilay before the rerun: do day trips (Naivasha, the Mara) belong in the Nairobi list, and do bars, clubs and restaurants count as things to do? The spec says no to the second.

## For the merge seat

- Tip reviewed: `origin/oracle/pex05-list-mac` at e736a80a, as the brief names it.
- `git merge-tree --write-tree origin/main e736a80a` (main at 761daea1) gives tree c6788bc5 with no conflict. It merges cleanly.
- The merge would also bring the pex02 spec commits, which are not on main yet: `docs/product/20-explore-and-things-to-do.md` and `.handover/pex02-spec.md`, 5 files in all.
- **Fix first; do not merge.** With this file on main, `opscheck.py validate` fails for everyone.

## Rules

- No personal data: no private person, no phone number, no contact in the three files.
- No secrets, no hard-coded paths, no change to `main`.
- No mention of the AI vendor in the files or the two commit messages; no credit lines.
- Plain English: fine.
- The data rule is kept only in the sense that nothing was read at all. Nothing was scraped and nothing was copied.

## Tests

In `../pex05-under-review` at e736a80a:

```
$ timeout 900 python3 ops/tools/opscheck.py validate
activities/nairobi.csv: unknown CSV (add it to SPECS in ops/tools/opscheck.py)
FIX: 8 data files checked, 1 problem(s)
```

Exit code 1. The same command on this review branch (main at be34fb64, without the list) prints `OK: 8 data files checked, 0 problem(s)`. So the list is the only cause.

## Not checked

- Rows 2, 5, 6, 14, 15 (`kws.go.ke`): the site's certificate could not be verified from this session. Not worked round.
- Row 30 (`bomasofkenya.co.ke`): answered with an empty page.
- Row 31 (`kazuri.com`): the connection was reset.
- Rows 65 and 70 (`kicc.co.ke`, `carnivore.co.ke`): this session's network gate answered 502. This review cannot say whether the addresses exist. The guide page lists Carnivore's bookings under another company's address, so `carnivore.co.ke` needs a look.
- Row 116 (`parkrun.com`): answered 403. Stopped there, as the brief says. Whether a Nairobi parkrun exists at all is not shown by anything read.
- The prices, hours and group sizes of rows whose page did not load or does not hold them. They are unverified, not checked wrong.
- The builder's own brief is not in the repo, so where the "default column list" came from could not be checked.
- The plan row 131.05 and the pex22 line were taken from this review's brief, not from a file in the repo.
- Distances (about 90 km to Naivasha) and the Ngong Hills night safety point rest on general knowledge and the guide page, not on an operator's page.
