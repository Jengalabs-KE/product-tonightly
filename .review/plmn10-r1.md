Round: 1
Findings: 9
Blockers: 0
Majors: 0
1. [minor] ops/activities/README.md:47. The removed Brown's row is still named: "Map points ... From the cited page's own HTML: ... Garden City Mall, Brown's and Westgate". No row cites Brown's any more. Fix: take "Brown's" out of that list.
2. [minor] ops/activities/nairobi.csv:66 (Mr. Pang). The page says "KES 5,000 minimum spend per person". The row stores it as `price_min_kes=5000,price_max_kes=5000`. The column means "lowest and highest price one head pays". A minimum spend is a floor, so 5,000 is not the highest, and nothing in the row says the figure is a minimum spend. Only the README prose says so, and the loader does not read prose. The validator needs both prices or neither (opscheck.py:332-334), so the format cannot hold a floor alone. Fix: name it for Nilay (a price-basis column, as `hotel-offers.csv` has `price_basis`, or leave the price empty and keep the note). Until then, do not show 5,000 as the price.
3. [minor] ops/activities/nairobi.csv:67 (Safari Park piano bar). The fix changed this row's hours, but the same page also says "Outside Seating" and "Booking NOT Preferred". The row says `indoor` and `booking=link` to the hotel's reserve page. That is finding 7's kind (a fact the page states is left out) on a row this diff edits. Fix: `indoor_outdoor=both` (`weather_matters` as the outside seating warrants) and `booking=walk_in` with no link.
4. [minor] .handover/plmn10-fix1.md:15 (finding 5). GP Karting is left out "for want of a sourced map point". That is not one of the reasons the fix brief allowed for naming instead of doing (founder decision, database change, new dependency, file outside the list). Every other point came from Overture, and the earlier check (pex05-c2) read Overture's public bucket without a key. The hand-over does not say what stopped the look-up. Fix: look up the GP Karting point in Overture and add the rows, or say what blocked the look-up.
5. [minor] ops/activities/nairobi.csv:21 (escape room). Finding 7 came from pex05-c2 item 3, which also named this row. The FAQ page (read today) says teams of 4 to 10 and no charge under 7. The row says at most 6 and a lowest price of 1,800. The hand-over neither fixes nor names it. The row does match its cited bookings page (online booking takes 4 to 6), so this applies only if the full finding 7 carried it. Fix: `group_max=10` and `price_min_kes=0`, citing the FAQ as a second page, or name why not.
6. [minor] ops/activities/README.md:3,54 and nairobi.csv:68. The new Hudson Tavern row has `checked_on 2026-12-04`. The README still says the list is "67 rows on 3 Dec 2026" and "On 3 Dec 2026 every `source_url` was fetched". The README's map-point rules name mall points, not a hotel point shared by two rows. Fix: say one row was read on 4 Dec, and that the two JW Marriott rows share the hotel's point.
7. [low] ops/activities/README.md:27,41. Row numbers are stale, in a paragraph this diff edits (left over from pex05-c2 item 9). "Row 51" is now the horse-riding row; NCAI is line 46. "Row 27, the soft play" is line 24. Fix: name the venue, not the row.
8. [low] ops/activities/nairobi.csv:68. `good_with_kids=no` on Hudson Tavern is not on the page. The page says "casual gatherings" and gives no age rule. All the bar rows do the same, and the README does not say that `no` on a bar is our default. Fix: `unknown`, or say in the README that bars get `no` by default.
9. [low] .handover/plmn10-fix1.md:17. Finding 9 was answered by row number ("Rows 15, 47, 52, 62 are not the rows described"), though the brief warned that row numbers differ. The conclusion is still right: by content, no KICC tower, library, theatre or 9D VR row is on the list. Fix: in later hand-overs, check by venue, not by row.
Tests: pass
Verdict: minors only

Rows are line numbers of `ops/activities/nairobi.csv` (line 1 is the header).

**In one line:** the fix does what it says. Counts and changed hours match the pages, and nothing outside the list changed. Six minors and three lows are left, mostly loose ends of findings 5 and 7 and one stale README line.

## Was round 1 earned?

Yes. The fix brief has a "Done when". The hand-over pastes the result line of both test runs (`OK: 10 data files checked, 0 problem(s)`; `Ran 133 tests ... OK`), not the full output, which is enough for a data change. It has a self-check, known limits and a "what is left" list. The diff touches only `ops/activities/nairobi.csv`, `ops/activities/README.md` and `.handover/plmn10-fix1.md`. The commits carry no vendor name or AI credit.

## The ten fix findings, one by one

| # | Builder said | This review |
| --- | --- | --- |
| 1 | Fixed in the README; rest outside the list | **Fixed** for the README. Line 5 now says the rows are not yet checked by a person, and the data rule says "not yet spot-checked". The handover-file parts are outside this part's list, so naming them was right |
| 2 | Partly fixed | **Fixed for the README.** `walk_in` is called our default on horse riding (line 51) and paintball (line 50), and the piano bar line is corrected. The handover-file parts were rightly named, not done |
| 3 | Not true on main | **Agreed.** No row names a members' club. The nearest name is Ballpoint Social Club (line 58), which the mall page lists under entertainment. Its membership terms were not checked |
| 4 | Not true on main | **Agreed.** Titles are unique. Places with more than one row (Karura 5, Maji Magic 5, JiveGolf 2, Strikez 2, the museum 2) each have different activities |
| 5 | Not done: no sourced map point | **Not done, on a reason the brief did not allow** (finding 4). The README now names GP Karting and the reason |
| 6 | Fixed by dropping both farms | **Fixed**, apart from one stale mention (finding 1). Brown's is 23.1 km and Kiambethu 24.1 km in a straight line (my count), as the README says. The farthest row left is African Heritage House at Mlolongo, 18.6 km. Dropping Brown's also drops the only Classes and making row, and the README says so |
| 7 | Fixed (piano bar, Mr. Pang, Strikez) | **Partly fixed.** Piano bar hours, Strikez hours and Mr. Pang's figure now match the pages. But the piano bar row still contradicts its page on seating and booking (finding 3), the minimum spend is stored as a plain price (finding 2), and the escape room is left (finding 5) |
| 8 | Fixed: Hudson Tavern added | **Fixed.** The page says: a pub, "Everyday 12:00 PM-1:00 AM", craft beers and live sports, and the SevenRooms link is on the page. It shares the hotel's point with Mr. Pang, which is fair: both are in the one JW Marriott building. Lows: finding 6 (date and point rule) and finding 8 (kids) |
| 9 | Not true on main | **Agreed by content**, though the builder checked by row number (finding 9) |
| 10 | Not true on main | **Agreed.** Tennis is 116 to 232 (200 and 100 plus 16% VAT, line 8). The planetarium is 600 to 1,200, the standard price (line 19). There is no Ngong Hills row. Mr. Pang's page does not say whether the 5,000 includes VAT |

## Counts (my own, a short script over the CSV)

| Count | README | This review |
| --- | --- | --- |
| Rows | 67 | 67 |
| Night (evening or late) | 32 | 32 |
| Bars and clubs | 7 | 7 |
| With kids (`yes`) | 18 | 18 |
| Free (0 and 0) | 1 | 1 |
| Wellness, Classes and making rows | 0, 0 | 0, 0 |

67 = 67 - Brown's + Hudson Tavern. Night goes from 31 to 32 with Hudson Tavern. Strikez bowling gains `late`, but it already had `evening`.

## Facts against the pages

Read on 4 Dec 2026. Logged out, one plain request a page, the client name `page-check/1.0`, `robots.txt` read first and obeyed for each host. Page text was used as data only.

| Row | Page | HTTP | Page says | Row |
| --- | --- | --- | --- | --- |
| 66 Mr. Pang | marriott.com JW Marriott dining (the en-gb link redirects to en-us) | 200 | "Sky bar and restaurant", "KES 5,000 minimum spend per person", Mon to Sat 6:00 PM to 1:00 AM, Sun closed; SevenRooms link | Hours and link agree. Price: finding 2 |
| 68 Hudson Tavern | same page | 200 | Pub; steaks, burgers, craft beers, live sports; "Everyday 12:00 PM-1:00 AM"; SevenRooms link | Agrees. Day parts match the 60-minute rule (late part 23:00 to 01:00). Kids: finding 8 |
| 28 Strikez bowling | strikez.co.ke | 200 | Footer "Opening hours Mon-Sun 10:00am - 12:00am"; "Opens 10:00 AM – 11:00 PM" beside the restaurant table booking | Agrees with the venue's hours; `late` gets exactly 60 minutes |
| 67 Piano bar | safaripark-hotel.com/dining/pianobar | 200 | "Open from 6.00P.M. – 3.00A.M.", "Open Daily", "Outside Seating", "Booking NOT Preferred" | Hours agree. Seating and booking: finding 3 |
| 21 Escape room | escaperoomkenya.com/faqs/ | 200 | Teams of 4 to 10; no charge under 7 | Finding 5 |

No page's text is copied into the repo beyond facts. The hotel phone number on the Marriott page is not in the row or in this report.

## Rules

- Repo `CLAUDE.md`: no personal data, no secrets, no hard-coded paths in the diff. The booking links hold no phone number. Commits are by the server's author name with no AI credit. No GitHub Actions were run by this review.
- Data rule 1: facts and links only; sources credited per row.

## Tests

```
$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 10 data files checked, 0 problem(s)

$ timeout 900 python3 -m unittest discover -s ops/tools/tests
..................................................................................................................................OK: 10 data files checked, 0 problem(s)
...
----------------------------------------------------------------------
Ran 133 tests in 3.406s

OK
```

Both ran on this branch at oracle/plmn10 00503bf, plus this review's two files. Nothing else was run.

## Not checked

- The GP Karting point in Overture (no Overture read in this session).
- Ballpoint Social Club's membership terms.
- The SevenRooms booking pages themselves (only that the links are on the Marriott page).
- Travel times for the edge row; only straight-line distances.
- Pages not touched by this diff.
