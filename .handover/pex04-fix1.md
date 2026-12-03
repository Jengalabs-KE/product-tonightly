Status: finished
Model and effort I ran as: fable, medium

What I did: Rebuilt `ops/sources/event-feeds.csv`. Every row now has a feed address that I fetched in this session
(robots.txt first), and says in `notes` whether it carries events or press leads. Wrong rows and wrong links are gone.
Tightened the validator rule, added 9 tests, corrected the README line.

Files changed:
- ops/sources/event-feeds.csv (69 rows; was 68)
- ops/sources/README.md (the `event-feeds.csv` line)
- ops/tools/opscheck.py (`_check_event_feeds`, new `_bare_url`, kind `university` added)
- ops/tools/tests/test_opscheck.py (new class `EventFeeds`, 9 tests)
- .handover/pex04-fix1.md

Wiring files touched: none

Not pushed: the session rules say commit only, so the three commits are on `oracle/pex04-fix1-a1` in this folder.
No commit trailer was given to me, so the commits carry none.

## Tests run and result
- `python3 ops/tools/opscheck.py validate`: pass
  `OK: 9 data files checked, 0 problem(s)`
- `python3 -m pytest ops/tools/tests/test_opscheck.py -q`: pass, with one change to the command. The server's
  `python3` (3.12) has no pytest, so I ran the same test file with a Python that has it, through the heavy gate:
  `heavy -- ~/Work/state/wt/b26lite-disc-a1/services/discovery/.venv/bin/python -m pytest ops/tools/tests/test_opscheck.py -q -p no:cacheprovider`
  ```
  ...........................                                              [100%]
  27 passed in 0.06s
  ```
  (18 old tests and 9 new ones.)
- My own cross-check of the file against my fetch log (every `feed_url` and `found_on_url` answered 200 today, the
  type matches what came back, no redirect left in an address, robots.txt read for every host):
  ```
  rows: 69 problems: 0
  feed_type: {'ical': 2, 'schema_org': 10, 'rss': 57}
  kind: {'organiser': 18, 'university': 1, 'venue': 7, 'mall': 4, 'media': 35, 'culture_centre': 4}
  label: {'events': 21, 'press leads': 48}
  switch: {'off': 69}
  robots_status: {'allowed': 69}
  empty feed_url: 0 distinct feed_url: 69
  empty found_on_url: 0
  ```

## Counts
- Rows: 69. All have `feed_url`, `found_on_url`, `robots_status` allowed, `switch` off. No `feed_type` none.
- By `feed_type`: ical 2, rss 57, schema_org 10.
- Events 21, press leads 48.
- Target met: yes by the brief's count (60 or more rows with a feed address: 69). Reaches pex11's 40: yes.
- Read this before relying on the number. Only 21 rows are event sources. The other 48 are news feeds (35 media, 13
  an organisation's own news) that can only give leads. Of the 21 event rows:
  - 13 gave event entries today: Lets Drift (iCal, 30), Strathmore Business School (iCal, 3), Karen Country Club
    (markup, 50), Architectural Association (markup, 8), Kenya International Theatre Festival (1), Africa Tech
    Summit Nairobi (1), National Museums (event RSS, 4), The Hub Karen (event RSS, 9), Galleria (event RSS, 1), Rift
    Valley Institute (event RSS, 10), Nairobi Now (listings RSS, 40), and Luma (9) and Meetup (16), both off until
    Nilay decides. So 11 without those two.
  - 1 has markup that looks stale: Urban Swaras (5 events dated July 2025).
  - 3 need a two-step read (the listing has no markup, each event page linked from it has): Blankets and Wine,
    Thika Road Mall, Kenyan Wall Street. I read one event page on each.
  - 4 are valid event feeds that were empty today: Kenya Museum Society, Pawa254, Lavington Mall, Zen Garden. Each
    page links the feed; the iCal link on each returned an empty body.
  So pex11's "15 or more yielding an item" is safe only if press feeds count as yielding an item. With event rows
  alone it is 11 to 16 today (11 one-step rows that are not Luma or Meetup, plus the 3 two-step rows, plus Luma
  and Meetup if Nilay allows them).

Rows of the reviewed file that were dropped, with why (line numbers of the reviewed file):
- 2 Carnivore (Tamarind group): the group's events page is real but has no feed and no Event markup.
- 3, 4, 14, 15 (four museum rows): merged into one row, National Museums of Kenya, on its events feed.
- 5 Sarova Stanley: the page answers 404; no feed.
- 7 Fairmont, 8 Serena, 12 Kempinski: room-hire or request pages only; no events listing found.
- 9 Tribe Hotel: its feed has 0 items; the link was a room-hire page.
- 10 Alchemist, 13 Artcaffe, 16 Two Rivers, 17 Circle Art: home page has no feed, no events link and no markup.
- 18 Westgate: events page has no Event markup; no feed (404).
- 20 Prestige Plaza: robots.txt disallows the page.
- 22 Kenya Railways, 37 Aga Khan, 42 EABL, 46 Kenya Cricket: wrong rows (finding 2).
- 23 Kenya Cultural Centre: the feed holds 2021 template posts ("Terrace Bar", "Wellness Spa"); events page has no
  markup.
- 24 British Institute in Eastern Africa: events list has no markup; no events feed (404).
- 28 Kenyatta University: no events listing found. 31 USIU: robots.txt disallows the events page and the feed.
- 29 Capital Centre: the feed holds test posts; the events page has no markup.
- 32 Nairobi Garage, 49 Kenya Bankers Association: not event sources (finding 8); the links were wrong.
- 33 The Junction: robots.txt answered 401, so I stopped on that host.
- 34 Magical Kenya and 36 Kenya Tourism Board: one national body; no feed and no markup on the events page.
- 35 Nairobi Design Week: no feed, no markup. 39 Slum Film Festival: feed holds only "Hello world!".
- 38 Kenya Rugby Union: calendar has no markup; its events link is a ticketing site.
- 40 Nairobi marathon: the marathon's own site has no robots.txt (404), so I did not fetch it.
- 43 Sarakasi Trust: feed has 0 items; event pages have no markup.
- 45 Nation and 56 Nairobi News: 403 on the first page; stopped. 52 The Star: no feed found.
- 47 East African Wild Life Society: feed is stale (2022). 48 Institute of Economic Affairs: events have no markup;
  the feed answers 500.
- 57 Techweez: the feed address sends back the home page.
- 62 Africa Business Communities: pan-African, not a Nairobi source.
- 64 Standard Entertainment and 65 Capital Lifestyle: merged into The Standard and Capital FM (one row each).

Kept from the reviewed file (25 organisations, each now on a feed read today): Friends of Karura, Giraffe Centre,
Thika Road Mall, The Hub Karen, Kenya Museum Society, iHub, Italian Cultural Institute, Blankets and Wine, Luma,
Meetup, Nature Kenya, National Museums, Kenyans.co.ke, Tuko, Business Daily, Kenyan Wall Street, Capital FM, The
Elephant, Citizen Digital, Pulse, The Standard, Kenyan Digest, Nairobi Wire, Kenya Insights, Hapa Kenya.

New sources added (44): 2 iCal feeds, 5 pages with markup, 6 event RSS feeds, 2 event-section press feeds, and 29
other press or organisation news feeds.

## Findings
1. Fixed. Every row has a feed address fetched today; 69 rows. See the caution under Counts.
2. Fixed. Lines 22, 37, 42, 46 dropped. Line 40 dropped (the marathon's own site could not be fetched). Lines 34
   and 36 are both dropped, not merged: neither has a feed. Line 2 is dropped, not renamed: the group has no feed.
3. Fixed. None of the 11 links remains. Line 30 now points at the site's Kenya listing. Line 55's link is cleared.
4. Fixed. One row per feed and per organisation; `validate` now refuses a repeat.
5. Partly. The iCal link was tried: 200 with an empty body, not a 403. The row is kept on the site's events RSS
   feed (valid, 0 items today), off, and says so. Two real iCal rows are now in the file.
6. Fixed. Every row starts `notes` with "events" or "press leads", after I read the feed once.
7. Fixed as far as a session can. Luma and Meetup stay off with "terms not read; Nilay decides"; Luma also says
   "drop people's names from markup"; Kenyans.co.ke carries the robots.txt conditions. Nobody has read the terms.
8. Fixed. `university` added (1 row). Rows that are not event sources are dropped. iHub is now `organiser`.
9. Fixed. `site_url` is the domain that answered (capitalfm.africa, citizen.digital, pulse.co.ke and others). No
   robots.txt was read for a domain a row does not name: my fetcher refuses a robots.txt that redirects to another
   site.
10. Fixed. `feed_url` is required exactly when `feed_type` is not `none`; `on` without a `feed_url` is refused; a
    repeated `feed_url` is refused; the same site with and without `www.` is refused. Not done, because the brief
    did not ask: a `feed_url` equal to `site_url` (true for the Luma row) and a `found_on_url` on another domain
    still pass.
11. Fixed. 9 tests: good row; missing `feed_url` for each type; `none` with a `feed_url`; `on` without a
    `feed_url`; repeated `feed_url`; `www.` twin; two sites pass; not-allowed and on (both values); not-allowed
    and off.
12. Fixed. The README line gives the counts and says the check was by an automated session and needs a person.
13. Fixed. The dead check is removed.
14. Fixed. "Nature Kenya", "Hapa Kenya"; the Atom row is gone; no note has the double space.

## Self-check against the brief
- None of the wrong rows of finding 2 remains: grep for tamarind, krc.co.ke, akdn, eabl, cricket, crickex, sc.com,
  ktb.go.ke, magicalkenya gave no match.
- No link of finding 3 and no ticketing address: grep for fairmont, serenahotels, tribe-hotel, kempinski,
  ku.ac.ke, blanketsandwine.com/event/, nairobigarage, tikohub, kba.co.ke, the-star, kenyabuzz, ticket gave no
  match. One thing to know: Luma sells tickets as well as listing events; the brief says to keep that row, off.
- Every row has `feed_url`, a `feed_type` that is not `none`, `found_on_url` and `allowed`: `validate` passes and
  the count above shows 0 empty.
- 60 or more: 69.
- No `feed_url` repeats, all `switch` off: 69 distinct of 69; `off` 69; `validate` passes with the new rule.
- Each new rule refuses its bad row: the 9 new tests pass.
- No email, phone or person's name: grep for `@` and for phone patterns gave no match; I read all 207 addresses
  and none carries a person's name.
- Hand-over says finished and is committed (not pushed, as this session's rules say).

## Known limits
- This was an automated check, not a person at a browser. Each address was read once, on 3 Dec 2026.
- 48 of 69 rows are press leads. They help the count more than they help the event feed.
- I treated a missing robots.txt (404) as "cannot be read" and did not fetch. That is the strict reading of the
  brief. It cost these hosts, which a person may want to allow: nairobimarathon.com, villagemarket-kenya.com,
  bomasofkenya.co.ke, mck.or.ke, angacinemas.com, muthaigagolfclub.com, redhillartgallery.com,
  oneoffcontemporaryart.com, nairobigymkhana.com, aeroclubea.com.
- Three feed addresses were not linked on the page I read; I tried the site's standard feed address once and it
  answered with a real feed: The Hub Karen (`/event/feed/`), Capital FM (`/lifestyle/events/feed/`) and The
  Standard (`/rss/headlines.php`). Each row says so. Five other such tries answered 404 or 500 and were not
  recorded.
- Hosts that refused and where I stopped: thejunction.co.ke (401), nation.africa and nairobinews.nation.africa
  (403), theeastafrican.co.ke (403), goethe.de (403), kenyaopen.com (403), amcham.co.ke (403), icpak.com (403),
  mawazoinstitute.org (403), gadgets-africa.com (403), kepsa.or.ke (429). daystar.ac.ke showed a CAPTCHA page; I
  left it.
- Hosts whose certificate does not verify, so not fetched: strathmore.edu (the business school's own site works),
  uonbi.ac.ke, kws.go.ke, alliancefrnairobi.org, outdoorer.co.ke.
- Well-known Nairobi venues still missing because nothing could be proved: Alliance Francaise, Goethe-Institut,
  The GoDown (its old domain now points at an unrelated site), Village Market, Sarit, Two Rivers, Westgate, Bomas,
  KICC's events page (only its news feed is in), Alchemist. Someone who knows Nairobi should name their current
  event pages.
- About 300 addresses were tried; many guessed domains do not exist. The full log is not in the repo (it is in
  this session's scratch folder and will be cleared).

## What is left or risky
- pex11 should treat "press leads" rows as leads only, read the three two-step rows in two steps, and drop
  people's names from any markup.
- Terms of use were read for no site. Luma and Meetup need Nilay's decision; Kenyans.co.ke sets conditions.
- A person should spot-check the 21 event rows before any switch goes on.

## Founder said
nothing
