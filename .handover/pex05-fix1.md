Status: finished
Model and effort I ran as: fable, medium

What I did: Added the `activities/nairobi.csv` format to `opscheck.py` with tests, and moved the list to the brief's 26-column header.
Threw away all 120 unchecked rows and rebuilt the list from pages read today: 63 rows, each naming a real place, each with a source page that loaded.
Rewrote the README to say what is true: how rows were checked, what is missing, and that a person spot-checks before loading.

Files changed:
- ops/activities/nairobi.csv (copied from oracle/pex05-list-mac at e736a80a, then rebuilt)
- ops/activities/README.md (copied, then rewritten)
- ops/tools/opscheck.py (one new format `ACTIVITIES`, one check function, one `SPECS` line)
- ops/tools/tests/test_opscheck.py (12 new tests, class `Activities`)
- .handover/pex05-fix1.md

Wiring files touched: none

Tests run and result:
- `python3 ops/tools/opscheck.py validate`: pass. `OK: 9 data files checked, 0 problem(s)`
- `python3 -m pytest ops/tools/tests/test_opscheck.py -q`: pass, `31 passed in 0.09s`. The server's own python3 has no pytest ("No module named pytest"), so it ran through the heavy gate with a pytest borrowed from another worktree: `heavy -- ~/Work/state/wt/b26lite-disc-a1/services/discovery/.venv/bin/python -m pytest ops/tools/tests/test_opscheck.py -q -p no:cacheprovider`.
- No other suite. No GitHub Actions. Nothing pushed (this session commits only).

Counts (count script, 3 Dec 2026):
```
rows 63 of 120 (110 needed by pex22)
day (morning or afternoon) 61 of 40
night (evening or late) 23 of 40
good with kids 20 of 20
free (both prices 0) 0 of 20
rows without a point 63
rows with a price 13
rows with own hours 25
distinct places 55 distinct source URLs 49
lines with a wrong field count none
CRLF line ends 0 | 'Various' 0
kinds Active and sport 10, Classes and making 1, Family and kids 5, Games and fun 13, Outdoors 7, Shows and screens 9, Sights and culture 14, Views and sundowners 1, Wildlife 3, Wellness 0
```
Targets met: no. Rows 63 of 120. Day yes (61). Kids yes (20). Night no (23 of 40). Free no (0 of 20). 110 is NOT reached, so pex22 cannot load 110 rows from this file yet.

Findings:
1. fixed. The format is in `SPECS`; validate prints OK.
2. fixed for what is in the file: every row names one real place and area; no "Various". The cost is the count: 63 rows, not 120.
3. fixed. Only the ten kinds, spelled as the spec spells them, checked by validate. Wellness has no row.
4. fixed. Every `source_url` was fetched today and answered 200. No row cites a guide page. Rows with no page were left out.
5. fixed. No old price, hour or area was carried over. The Arboretum and Ngong Hills now carry the fees their pages state; the Railway Museum and Hell's Gate rows are gone.
6. fixed. No eat-or-drink place, club or music night, or dated event.
7. not fixed. 23 night rows at named venues (cinemas, bowling, trampoline, VR, escape room, climbing, planetarium, theatre, museum night tour), not 40. I found no readable page for karaoke, more theatres or more cinemas in the time.
8. fixed. Nothing from Naivasha, Hell's Gate, Longonot or the Mara; no camping weekend. Four near-edge rows are kept and listed under Questions.
9. partly. The header and every allowed value are the brief's. `lat` and `lon` are empty on all 63 rows (see Known limits).
10. partly. Day parts follow stated hours on the 25 rows that have them. On the other 38 the page gives no hours, so day parts are my reading of the kind of place, with lower confidence. No row sends anyone to a forest at night.
11. fixed. An age limit is on 3 rows only, each stated by the operator (karting 5, trampoline 5, VR 10).
12. fixed. Members' clubs are dropped. Hotel spas were also left out because no page says non-guests may book.
13. fixed. One row per different thing. Karura has five (walk, bike hire, picnic, guided tour, tennis): each has its own page.
14. fixed. README rewritten; this hand-over says `Targets met: no`.
15. fixed. LF line ends in every file; count shows 0 CRLF.

Self-check against the brief:
- validate passes with the new format: ran it, output above.
- Each bad value is refused: one test each in `Activities` (wrong kind, wrong day part, wrong booking, empty `source_url`, empty `checked_on`, `link` with no link, min above max, state other than hidden), plus header, own-hours, "Various", far point, number and date tests. 31 passed.
- No generic place, eat-or-drink place, club night, dated event or far place: I wrote every row myself from a named venue's page; grep for "Various", Naivasha, Longonot, Mara, "club night", brunch finds nothing.
- Every `source_url` fetched, loaded, names the place and activity. All 49 answered 200:
  - https://africanheritagehouse.info/
  - https://bomasofkenya.go.ke/
  - https://bookbunk.org/libraries/mcmillan-memorial-library/
  - https://centurycinemax.co.ke/movies/garden-city , /junction , /sarit , /two-rivers (4 URLs)
  - https://cinema.angacinemas.com/
  - https://circleartagency.com/contact/
  - https://escaperoomkenya.com/faqs/
  - https://friendsofkarura.org/biking/ , /eco-tours/ , /essential-information/ , /picnics/ , /tennis/ (5 URLs)
  - https://galleria.co.ke/stores/g-fun-club/
  - https://kicc.co.ke/visitor-facilities/
  - https://memorialparkkenya.org/about-the-park/
  - https://museums.or.ke/karen-blixen/ , /nairobi-gallery/ , /nairobi-national-museum/ , /nairobi-snake-park-and-aquarium/ (4 URLs)
  - https://nairobiarboretum.org/visitor-information/
  - https://strikez.co.ke/arcade-laser-tag/
  - https://thewaterfrontkaren.com/project/jivegolf-africa-limited/ , /madmax-karting/ , /maji-magic/ , /paintball-fury/ , /strike-arcade/ , /the-waterfront-stables/ (6 URLs)
  - https://travellingtelescope.co.uk/the_nairobi_planetarium/
  - https://villagemarket-kenya.com/entertainment
  - https://westgate.co.ke/service/kids-club , /service/strikez , /service/westgate-cinema (3 URLs)
  - https://www.blueskykenya.org/climb
  - https://www.brownsfoodco.com/
  - https://www.giraffecentre.org/
  - https://www.gpkarting.co.ke/index.php/about/about
  - https://www.kenyaculturalcentre.go.ke/
  - https://www.kenyaforestservice.org/fees-charges/
  - https://www.kiambethufarm.com/faqs
  - https://www.matbronze.com/contact
  - https://www.ncai254.com/
  - https://www.oneoffcontemporaryart.com/about-us-and-visiting/
  - https://www.sheldrickwildlifetrust.org/visiting
  - https://www.shopgardencitymall.com/garden-city-mall-stores-entertainment
  - https://www.trm.co.ke/ and https://www.trm.co.ke/entertainment-and-services/
- No unsupported value. Ten rows re-checked against the saved page text, all agree:
  1. Giraffe Centre: 200 to 1,500 a head on the home page; open 9:00 to 17:00 every day on its FAQ page.
  2. Sheldrick nursery: every day 11:00 to 12 noon, advance booking only. No price on the page, so price is empty.
  3. Karura bike hire: 580 for a two-hour hire, daily 08:00 to 16:00.
  4. Kiambethu tea farm: 11:00 to about 15:00, closed Monday to Wednesday, 4,900, children 12 and under half price.
  5. Climb BlueSky: Monday to Friday 12:30 to 20:30, Saturday 10:00 to 18:00, closed Sunday; one session 1,700.
  6. August 7th Memorial Park: gate fee 50; Monday to Saturday 06:00 to 18:00, Sunday 13:00 to 17:00.
  7. GP Karting: 1,100 to 1,500 by age band from 5 years; 10 minutes; Tuesday to Sunday 09:00 to 18:00.
  8. Escape Room Kenya: 60-minute limit, teams of 4 to 10, Wednesday to Sunday 11:00 to 21:00, no age limit stated.
  9. Nairobi Arboretum: entry 06:00 to 18:15; fees 63 (citizen child) to 716 (non-resident adult).
  10. Ozone trampoline park: every day 10:00 to 22:00, 5 years and above.
- Counts against 120/40/40/20/20: given above; `Targets met: no`; 110 not reached.
- No CRLF and no personal data: grep for carriage returns finds no file; validate's phone and email check passes; grep for `@` and `+254` in the CSV finds nothing.
- `Status: finished` is in this file and committed. Not pushed: this session was told to commit only.

Questions for Nilay:
1. Day trips in the Nairobi list? Kept, near the edge: Kiambethu tea farm (Limuru), Brown's farm (Tigoni), African Heritage House (Mlolongo), Ngong Hills. Left out as day trips: Naivasha, Crescent Island, Hell's Gate, Longonot, the Mara, The Forest zipline at Kereita, Lukenya (Athi River), Kitengela Glass, Ol Donyo Sabuk, Olorgesailie. Should day trips get their own list?
2. Bars, clubs and restaurants as things to do? The spec says no, and none is in the file. Without them, 40 night rows will be hard to reach in Nairobi: 23 is what readable pages gave.
3. May we use a paid or keyed geocoder, or the places table, for map points? OpenStreetMap's free search refuses automated readers.
4. Is the 120 target still right, given the rule "a page that names it or no row"? A second pass with a person adding known venues (and reading the KWS site in a browser) could add 20 to 40 rows.

Known limits:
- 63 rows, not 120; night 23; free 0 (no page read says an activity is free, so none is marked free).
- No map point on any row. `nominatim.openstreetmap.org` and `overpass-api.de` both disallow automated readers in `robots.txt`; I honoured that. Operators' pages give no coordinates.
- Hosts that gave no page, so no row: `kws.go.ke` (certificate cannot be verified: no National Park, Safari Walk or Animal Orphanage rows), `sportsheritage.go.ke` (Uhuru Gardens), `www.archives.go.ke`, `www.primateresearch.org` (Oloolua), `alliancefrnairobi.org`, `www.yaya-centre.co.ke`, `www.d2nairobi.com`, `gardencity-nairobi.com` (certificate or TLS errors); `kazuri.com` (connection reset); `www.saritcentre.com` (refused); `baobox.co.ke`, `nairobi.go.ke` (timed out); `www.goethe.de` (403, stopped); `www.paradiselost.co.ke`, `kuonatrust.org`, `www.africayogaproject.org`, `www.nainami.com`, `www.thejunction.co.ke`, `www.marulastudios.com`, `www.thesafaricollection.com` (robots.txt says no). About 20 guessed addresses do not exist.
- `thegodownartscentre.com` now belongs to an unrelated essay site, and `utamaduni.com` is for sale: no rows.
- Site terms were not read host by host. `robots.txt` was read and obeyed for every host. If "terms" must be read too, that is a manual step.
- 38 rows have no stated hours and 50 no stated price. Their day parts are my reading; confidence is 0.4 to 0.6.
- Low-confidence rows a person should look at first: KICC tower (the page only names "View Tower/Helipad"), Bomas ("Daily Shows", no times), Kenya National Theatre, the two Garden City VR rows and the three Thika Road Mall venue rows (named on the mall's list only), Brown's farm, Ngong Hills (the forest service's general fee table), the planetarium price (two price columns on the page; I took the lowest and highest).
- Five rows take part of their facts from a second page of the same site (listed in the README).
- Booking links were copied from the source pages, not opened.
- `minutes_min` and `minutes_max` are filled on 11 rows only (where the page states a length).
- Validator choices beyond the brief, kept small: titles must be unique; a point must fall in a box around Nairobi (lat -1.60 to -0.90, lon 36.50 to 37.20); `group_min` may stand alone ("10 or more").

What is left or risky:
- pex20 (the table) and pex22 (the loader) must use this exact header and these values. pex22's "110 or more rows match a place" cannot pass with 63 rows: either the target drops or a second look-up pass runs first.
- pex22 needs a map point per row; none is here.
- pex04 also adds a format to `opscheck.py`. Mine is one block before `SPECS`, one line in `SPECS`, one `if` in `check_rows` and one function: a merge clash should be a simple keep-both.
- The `test_repo_files_pass` test now also covers this file, so a bad row fails the test suite.
- Review round 2 should re-fetch a sample; pages change.

## Founder said
nothing
