Check: 2
Fixed: 5
Still open: 0
Tests: pass

1. [minor] ops/activities/nairobi.csv (GP Karting rows, dropped) and .handover/pex05-fix2.md:13,24. Fix2 dropped the go-karting row and skipped round 2's paintball and night-racing rows because "the GP Karting page is a bot check". Today the same page (`gpkarting.co.ke/index.php/about/about`) answered 200 to a plain client, `robots.txt` allowing it, with no check: it gives prices by age (1,100 to 1,500), 10 minutes of track time, Tuesday to Sunday 9am to 6pm, closed Mondays, and it lists Arrive & Shoot paintball and Saturday Night Racing. The escape room's FAQ page, called a bot check too, also answered 200 with full text. The builder may have met an occasional check; either way these rows are not a hard limit. Fix: restore the karting row, add paintball; add night racing only if it is a standing weekly night, not a dated series.
2. [minor] ops/activities/nairobi.csv:56 with ops/activities/README.md:66 and .handover/pex05-fix2.md:24. The edge rows do not follow one rule. Kiambethu (dropped, "about 27 km, too far") is 1.3 km from Brown's (kept, "about 18 km"). By the points on their own pages, Brown's is 23.1 km and Kiambethu 24.2 km in a straight line from the city centre. Both are off Limuru Road, so their travel times are about the same. Mlolongo (18.6 km) is the other kept row. Fix: treat the two farms alike, keeping or dropping both, and correct the 18 km line. Travel time is still unchecked (see "Not checked").
3. [minor] ops/activities/nairobi.csv:28,67,68,21. Four new or changed rows leave out a fact their page states. This is finding 3's kind on rows that fix2 added or changed. 68, Safari Park piano bar: the page says "Open from 6.00 P.M. – 3.00 A.M." and "Open Daily", but the row keeps `place_hours`, and README line 41 says the page gives no days. 67, Mr. Pang: the page sets a minimum spend of KES 5,000 a head, and the row has no price. The page also calls it "sky bar and restaurant" with an Asian menu, so it is a borderline case under "restaurants stay out". 28, Strikez bowling: the row has 10:00 to 23:00. That is the restaurant's line on the page; the venue's opening hours on the same page are 10:00 to midnight, which the laser tag row (54) uses. 21, escape room: its FAQ says up to 10 players and no charge under 7; the row says at most 6 (the online-booking cap). Fix: carry what each page states.
4. [minor] ops/activities/nairobi.csv (night rows). One readable night venue on a page fix2 already cites was left out. The JW Marriott dining page lists Hudson Tavern, a pub open every day 12:00 to 01:00. With item 1 (night racing) and item 3 (piano bar hours) it is a small part of the gap to 40. The rest of the gap looks like a real limit; see the shortfall table. Fix: add the row.
5. [minor] ops/tools/opscheck.py:327-340. Day parts are checked only on `own_hours` rows. An outdoor `place_hours` or `by_booking` row marked `evening;late` passes. A forest at night (round 1's finding 10) can come back that way. Separately, one minute of overlap is enough: 09:00 to 17:01 passes `sundowner`, though README line 41 fills a part only with 60 minutes. Fix: refuse `evening` and `late` on an outdoor row that has no `own_hours`; require 60 minutes of overlap, as the README does.
6. [minor] ops/tools/opscheck.py:323-324. The number guard on `booking_link` misses split numbers and blocks real links. A phone number split by dashes (`wa.me/254-712-345-678`) or by `%20` passes. A ticket ID or a date of 7 or more digits (`/e/12345678`, `?d=20261203`) is refused, so a real ticket link cannot be stored. `source_url` is not checked at all. Fix: run the phone pattern on the link with `%20`, `-` and `+` taken out, and allow long IDs when no phone pattern matches.
7. [minor] ops/tools/opscheck.py:174. The box lets in places well beyond the 45-minute window. A point in Thika town, about 40 km out, passes. The box guards only against far places such as Naivasha. Fix: a distance limit from the centre, or leave it to the reviewer and say so in the README.
8. [low] ops/tools/opscheck.py:353-362. Hours edge cases. A trailing `;` (`mon 09:00-17:00;`) is reported as "day part outside own_hours" rather than as a bad pattern, because the empty item returns `bad=""`. A 24-hour venue (`00:00-00:00`) and a venue that closes after 06:00 cannot be written. Fix: return a bad marker for the empty item; decide with the loader how 24 hours and late closings are written.
9. [low] ops/activities/README.md:27,41. Row numbers are stale after the rows moved. "row 27, the soft play" is now line 24, and "row 51" (NCAI) is now line 46. Fix: name the venue, not the line.
10. [low] ops/activities/nairobi.csv:19. The planetarium page shows toddlers under 3 go free; the row starts at 600. Fix: 0 to 1,200, if "lowest a head" is meant to include free visitors, as on the One Off row.

## Verdicts on round 2's findings

### Blockers and majors

| # | Round 2 | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | [blocker] 63 rows, the loader needs 110 | **Fixed** under Nilay's answer 1 | 67 rows, all with a source page. Nilay accepted about 71 and the loader's target goes down to match (another part). Five of round 2's eight easy rows were added: virtual racing and Ballpoint at Village Market, bumper boats and wakeboarding at Maji Magic, dog walks at Karura. Kids Palace was rightly left out, because its page gives a name only. The 4-row gap to 71 can be closed: GP Karting (3 rows) and Kiambethu were dropped on reasons this check could not reproduce (items 1, 2). That is minor, not a blocker |
| 2 | [blocker] No row has a map point | **Fixed** | All 67 rows have a point, and `lat`/`lon` are now required (refused when empty, not numbers, swapped, 0,0 or outside the box). The point on each cited page was checked against the row: the Giraffe Centre, Matbronze, Circle, Brown's and KODA match to within a few metres. Every other point was matched against Overture places (release 2026-11-18.0, read this session). Each sits within 1 m of an Overture place with the venue's own name (Escape Room Kenya, Climb BlueSky, Ozone, Funscapes, Maji Magic, Sarabi Rooftop, KODA, The Balcony and more) or of the mall or hotel that holds it (Village Market, The Waterfront Karen, Rosslyn Riviera Mall for NCAI, which its page names, JW Marriott, Four Points, Safari Park Hotel). The Snake Park shares the museum's point, about 280 m from Overture's "Snake Park" in the same grounds. Round 2's trap was avoided: Nairobi Gallery and the Karen Blixen Museum carry their own points, not the museum's |
| 3 | [major] 18 rows miss or contradict their page | **Fixed** | 13 pages re-read today cover all 18 rows, and each row now carries what its page states. Picnic: `call`, at most 25. Tennis: `call`, 116 to 232 (200 and 100 plus VAT), daily 07:00 to 17:00. G-Fun: 500 to 1,000. One Off: 0 to 500 (children free). Madmax: Mon to Sat 09:00 to 18:00. Strike Zone, SmartVR, Kidzania: hours and day parts match the TRM page. Matbronze: Sunday added. NCAI: hours, free. Maji Magic rows: Tue to Sun 09:30 to 18:30. Paintball: 09:00 to 18:00. JiveGolf: 09:00 to 17:00. Strikez laser tag: to midnight. Brown's: `link` to online booking. JiveGolf's page gives no days; "every day" is a reading, and the README says so. New rows have the same kind of gap (item 3) |
| 4 | [major] 23 night rows, not 40 | **Fixed** under Nilay's answer 2, short of the target | 31 night rows (evening or late), my count. Round 2's four page-backed rows were firmed up (Strike Zone, SmartVR, Kidzania, laser tag), and 6 bars and clubs were added. Night rows by open rule: 18 own hours, 11 place hours, 2 by booking. Most of the gap to about 40 looks like a real limit. A small part is the work: Hudson Tavern on a cited page (item 4), GP Karting's night racing (item 1) |
| 5 | [major] 0 free rows | **Fixed** under Nilay's note | NCAI is 0 and 0; its page says "Admission is free!" Nilay left the rule open: mark free only where the page says so. No other page read today says a whole visit is free. The planetarium (toddlers), One Off (children) and the escape room (under 7) say it for some visitors only |

No new blocker or major came from fix2.

### Minors and the low (6 to 13)

- 6: **Fixed.** KICC tower, library and 9D VR were dropped. The theatre play was dropped rather than moved to the events list (no change under `ops/events/`), which is acceptable for an undated play.
- 7: **Fixed.** Tennis is VAT in, court only, and the README says forest entry is extra. The planetarium is 600 to 1,200, the standard price. Ngong Hills (a price before VAT on a weak fees page) was dropped.
- 8: **Fixed as asked.** `daylight` with `evening` or `late` is refused, and so is a day part outside `own_hours`. Left: rows without `own_hours` (item 5).
- 9: **Fixed.** The pattern is enforced, midnight is `00:00`, and `24:00` is refused. Row 31 (now line 28) carries a strict time. Edge cases are in item 8.
- 10: **Mostly fixed.** The point is required, a future `checked_on` is refused, and a WhatsApp number is refused. The README now says generic names and guide pages are the reviewer's job. Left: items 6 and 7.
- 11: **Mostly fixed.** The old untrue lines were corrected. New ones: "about 18 km" (item 2), "piano bar page gives no days" (item 3), "bot check" for GP Karting and the escape room FAQ (item 1), and stale row numbers (item 9).
- 12: **Fixed as far as the format allows.** Glitch VR is 11 ("over 10"). The README notes that there is no upper age.
- 13: **Fixed.** Duplicate title, a point that is not a number, a half-set minutes pair and an `http://` link each have a test. 41 tests pass.

## Shortfalls: defect or real limit

| Target | Now | Judgement |
| --- | --- | --- |
| About 71 rows | 67 | Mostly a defect, and a small one. About 4 sourced rows can come back: GP Karting karting and paintball (page readable today), Kiambethu (if Brown's stays) and Hudson Tavern. That reaches 71. Kids Palace is out for a good reason |
| About 40 night | 31 | Mostly a real limit. Many bar and club sites are social-only or give no hours, and Nilay's rules keep restaurants and dated nights out. Recoverable: Hudson Tavern (+1) and perhaps GP Karting's Saturday night racing (+1 if it is a standing night). That gives 32 or 33, not 40 |
| Free | 1 | A real limit under Nilay's open rule |

## Validator attacks (`check_rows`, one made-up row each)

| Rule | Attack | Result |
| --- | --- | --- |
| Kind `Bars and clubs` | Exact spelling, own hours 21:00 to 03:00, `evening;late` | passes (right) |
| | `bars and clubs`, `Bars & clubs`, `Nightlife`, `Restaurants` | refused |
| | A bar with `good_with_kids=yes`; a bar `daylight`, morning only | passes (no rule; all 6 real rows say `no`) |
| Point required | `lat` empty, `lon` empty, both empty | refused |
| | `north`; 0,0; nan,nan; swapped; Naivasha | refused |
| | Thika town, about 40 km out | **passes** (item 7) |
| `own_hours` pattern | `mon-sun 10:00-00:00`, `fri 21:00-06:00`, `; ` with a space after it, overlapping items | passes (right) |
| | `fri 21:00-06:01`, `fri 21:00-07:00`, `09:00-24:00`, `00:00-00:00`, `sun-mon`, `MON`, `9:00`, a double space, `daily`, `17:00-09:00`, free text | refused |
| | A trailing `;` | refused, but with the wrong message (item 8) |
| Day parts against hours | 09:00-17:00 with `late`, `evening` or `sundowner`; 21:00-03:00 with `morning`; 18:00-23:00 with `late` | refused |
| | 18:00-00:00 with `late`; 10:00-22:00 with morning to evening | passes (right) |
| | 09:00-17:01 with `sundowner`; 09:00-19:01 with `evening` (1 minute) | **passes** (item 5) |
| | `place_hours` museum with `late`; `place_hours` outdoor forest with `evening;late`; `by_booking` outdoor with `late` | **passes** (item 5) |
| `daylight` with evening or late | `evening`, `late`, `morning;evening` | refused |
| | `sundowner`; outdoor `own_hours` 06:00-23:00 with `evening` | passes (right: stated hours) |
| Number in `booking_link` | `wa.me/254712345678`; `send?phone=%2B254712345678`; a number with `booking=call` | refused |
| | `wa.me/254-712-345-678`; `0712%20345%20678`; a number in `source_url` | **passes** (item 6) |
| | An 8-digit ticket ID; a date `20261203` in a link | **refused**, a false alarm (item 6) |
| Future `checked_on` | 2099-01-01; tomorrow | refused |
| | Today | passes (right) |
| | 2026-02-30 | refused (not a date) |
| Round 2's, again | `Nightclub`, `Citywide`, a guide page, bare `https://`, kids `yes` with age 18, kids `yes` late only | passes (the README now leaves these to the reviewer) |
| | A phone number in the title; price -5 | refused |

## Counts

My own counts, made with a short script over the CSV (`python3 count.py ops/activities/nairobi.csv`):

```
rows 67
day (morning or afternoon) 61
night (evening or late) 31
  night by open_rule Counter({'own_hours': 18, 'place_hours': 11, 'by_booking': 2})
  night, not bars 25
late 7
with kids yes 18
free (0 and 0) 1
price min 0 2
with a price 15
with a point 67
own_hours rows 42
open_rule {'own_hours': 42, 'place_hours': 20, 'by_booking': 5}
bars and clubs 6
kinds {'Games and fun': 15, 'Sights and culture': 12, 'Active and sport': 10, 'Shows and screens': 8, 'Outdoors': 7, 'Bars and clubs': 6, 'Family and kids': 5, 'Wildlife': 3, 'Classes and making': 1}
distinct places 56 distinct sources 50
distinct points 39
dup place+title []
farthest from city centre (km) [(23.1, "Brown's Living Food Campus"), (18.6, 'African Heritage House'), (13.7, 'Karen Blixen Museum'), (13.3, 'Escape Room Kenya'), (12.9, 'Giraffe Centre Nature Sanctuary'), (12.9, 'Giraffe Centre')]
```

The builder's figures (67 rows, 31 night, 6 bars and clubs, 1 free, 18 with kids) are all true. There are no duplicate rows: titles are unique, and no place has the same activity twice. Dropped: Kiambethu, KICC tower, GP Karting, Ngong Hills, library, theatre play, 9D VR (7). Added: 5 easy rows and 6 bars and clubs (11). 63 - 7 + 11 = 67.

## Spot-check against the source pages

Done on 4 Dec 2026, about 08:51 to 08:53 UTC. For each host, `robots.txt` was read first and obeyed: it answered 200, or 404 for oneoffcontemporaryart.com and villagemarket-kenya.com, where no file means everything is allowed. The client name was `page-check/1.0`, logged out, at least 2 seconds between two requests to one host, no retry. Every page answered 200; no host gave 401, 403 or 429. No Google, social media or short-link host was fetched. Only facts are noted here.

| Page | HTTP | What it states | Row(s) |
| --- | --- | --- | --- |
| friendsofkarura.org/picnics/ | 200 | Up to 25 people; no booking on weekdays; book a day ahead for weekends and holidays | 6 agrees |
| friendsofkarura.org/tennis/ | 200 | Daily 07:00 to 17:00; book a day ahead; KES 200 + VAT adults, 100 + VAT under 12, an hour, entry extra | 8 agrees |
| galleria.co.ke/stores/g-fun-club/ | 200 | Mon to Sun 09:30 to 18:40; 1 hour 500, 1 day 1,000; point on page | 32 agrees |
| oneoffcontemporaryart.com/about-us-and-visiting/ | 200 | Tue to Sat 10:00 to 17:00, Sun 12:00 to 17:00, closed Mon; garden 500 a head, children free | 33 agrees |
| thewaterfrontkaren.com/project/madmax-karting/ | 200 | Mon to Sat 09:00 to 18:00, closed Sunday | 35 agrees |
| trm.co.ke/entertainment-and-services/ | 200 | Funscapes daily 10:30 to 19:00; Kidzania Rides daily 10:00 to 20:00; Strike Zone daily 10:00 to 22:30; SmartVR weekdays 11:00, weekends 10:00, to 21:30 | 31, 39, 40, 41 agree |
| matbronze.com/contact | 200 | Mon to Fri 08:00 to 17:00, Sat to 17:30, Sun 09:00 to 17:30; point on page | 44 agrees |
| ncai254.com | 200 | At Rosslyn Riviera Mall; Mon to Sat 10:00 to 18:00, Sun 12:00 to 17:00, closed public holidays; "Admission is free!" | 46 agrees (free) |
| thewaterfrontkaren.com/project/maji-magic/ | 200 | Aqua park 2,000 for 2 hours; SUP and kayak 2,000 an hour; wakeboarding named (no price); bumper boats 500 for 10 minutes, "ideal for families and smaller children"; Tue to Sun 09:30 to 18:30 | 47, 48, 49, 60, 61 agree |
| thewaterfrontkaren.com/project/paintball-fury/ | 200 | Mon to Sat and Sunday 09:00 to 18:00 | 50 agrees |
| thewaterfrontkaren.com/project/jivegolf-africa-limited/ | 200 | Trackman driving range; 18-hole mini golf; 09:00 to 17:00, no days given | 52, 53 agree; days are a reading |
| strikez.co.ke/arcade-laser-tag/ | 200 | Laser tag and arcade; Mon to Sun 10:00 to midnight | 54 agrees |
| strikez.co.ke/ | 200 | Bowling; "Opens 10:00 AM – 11:00 PM" beside the restaurant booking; footer hours Mon to Sun 10:00 to midnight | 28 uses the restaurant line (item 3) |
| brownsfoodco.com/book-online | 200 | Online booking for tours and workshops; farm point on page (also a Westlands shop point) | 56 agrees; point is the farm |
| kodanairobi.com | 200 | Nightclub, Westlands; Thu 21:00 to 03:00, Fri and Sat 21:00 to 06:00, other days closed; point on page | 63 agrees |
| kempinski.com/…/the-balcony/ | 200 | Bar with an outdoor terrace and city views; Mon to Sun 12:00 to 01:00 | 64 agrees |
| marriott.com/…four-points…hurlingham/dining/ | 200 | Level 8 Lounge & Bar, rooftop bar, every day 17:00 to 02:00 | 65 agrees |
| marriott.com/…sankara…/dining/ | 200 | Sarabi Rooftop, every day 12:00 to 00:00 | 66 agrees |
| marriott.com/…jw-marriott…/dining/ | 200 | Mr. Pang Sky Bar and Lounge, "sky bar and restaurant", Mon to Sat 18:00 to 01:00, closed Sun, KES 5,000 minimum spend a head. Also Hudson Tavern, a pub, every day 12:00 to 01:00 | 67 hours agree, no price (item 3); Hudson Tavern left out (item 4) |
| safaripark-hotel.com/dining/pianobar | 200 | Piano bar; "Open from 6.00 P.M. – 3.00 A.M."; "Open Daily" | 68 keeps `place_hours` (item 3) |
| villagemarket-kenya.com/entertainment | 200 | Ozone 10:00 to 22:00, 5 and over; Under The Sea 10:00 to 21:00, 7 months to 12 years; Village Bowl 10:00 "till late"; Glitch VR 10:00 to 22:00; Ballpoint: ping pong, darts, pool, 40 board games; REV racing simulators inside Under The Sea; The Yard 18-hole glow mini golf | 23 to 27, 58, 59 agree |
| friendsofkarura.org/dog-walks/ | 200 | Dogs allowed once registered, leash rules, off-leash areas | 62 agrees |
| escaperoomkenya.com/bookings/ | 200 | Adults 2,000, under 18 1,800; online booking 4 to 6 a game | 21 agrees with this page |
| escaperoomkenya.com/faqs/ | 200, no bot check | 4 to 10 players; no charge under 7; 2,000 a ticket | 21 (item 3); "bot check" not reproduced (item 1) |
| travellingtelescope.co.uk/the_nairobi_planetarium/ | 200 | Shows Thu, Fri, Sat 17:00 to 18:00 and 19:00 to 20:00; 60 minutes; adult 1,200, child 600, under 3 free; Riverside | 19 agrees (item 10) |
| gpkarting.co.ke/index.php/about/about | 200, no bot check | Arrive and drive 1,100 to 1,500 by age (5 and over), 10 minutes, Tue to Sun 09:00 to 18:00, closed Mon; paintball and Saturday Night Racing listed | dropped row (item 1) |
| shopgardencitymall.com/…entertainment | 200 | Kids Palace: name and floor only | left out, rightly |
| kiambethufarm.com/faqs | 200 | Point -1.1168, 36.6815 (Limuru), 1.3 km from Brown's | dropped row (item 2) |
| circleartagency.com/contact/ | 200 | Weekdays 10:00 to 17:00, weekends 12:00 to 17:00; no word on free; point on page | 45 agrees, not free |
| giraffecentre.org | 200 | Point on page (-1.37636, 36.74432) | 2, 57 agree |

Open data: Overture places, release 2026-11-18.0, read from the public bucket without a key, Nairobi box only. Every point not taken from a page matched, as described under finding 2. The Sarit cinema's point is Overture's "Fox Cineplex Sarit Center", another cinema in the same mall.

## Tests

```
$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 9 data files checked, 0 problem(s)

$ timeout 900 python3 -m pytest ops/tools/tests/test_opscheck.py -q
.........................................                                [100%]
41 passed in 0.08s
```

Both ran on this branch at oracle/pex05 5c70029b, plus this check's two files. No other suite was run and no GitHub Actions.

## Not checked

- Travel time for Tigoni (Brown's), Limuru (Kiambethu) and Mlolongo against the 45-minute window. No router was used; only straight lines.
- Cited pages that fix2 did not change, except those listed above (museums, cinemas, Westgate, Bomas, Anga, the Arboretum, the memorial park, the Sheldrick and Karura essentials pages).
- The two booking links fix2 did not fetch (SevenRooms and the Safari Park reserve page).
- The builder's claim that OpenStreetMap's hosts refuse automated readers.
- Bar and club sites beyond the pages fix2 cites, so the "real limit" judgement on night rows rests on those pages alone.
- The spec (`docs/product/20-explore-and-things-to-do.md`) still lists ten kinds. Adding `Bars and clubs` there and in pex20 and pex22 is another part's job, as the fix hand-over says.
- Pages change. These checks hold for 4 Dec 2026.
