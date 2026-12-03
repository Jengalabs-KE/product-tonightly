# Review: pex04, round 2 (the fix1 diff on the Nairobi feed seed list)

Reviewed: `git diff ca52feda 559d82a5` on `oracle/pex04` (tip 1a559493; its content is the same as 559d82a5).
Reviewer ran as fable, high. A fresh session that did not write this work. Report only; nothing was changed.

Round: 2
Findings: 8
Blockers: 0
Majors: 1
1. [major] ops/sources/event-feeds.csv:60,70 Two rows say `robots_status` allowed, but the site's robots.txt bars the exact feed address. Business Today and Ghafla both have `Disallow: */feed/` in the group for every crawler, and the row's address is `/feed/`. Business Today also asks for a 30 second wait (`Crawl-delay: 30`). I read robots.txt for all 69 hosts with a matcher that follows the published rules (`*` matches any run of characters): these two are barred, 64 are allowed, 3 refused me (finding 2). The cause is a robots check that does not understand a rule starting with `*`. The done line asks for robots.txt "allowed" on each row, the data rule says we honour robots.txt, and `validate` trusts this column: if either row were switched on, `validate` would pass and we would read a barred address. Fix: drop both rows (67 rows remain; the README line becomes 67 sources, 55 RSS feeds, 46 press leads), or set them to `disallowed`; re-run the robots check on every row with a matcher that handles `*` and `$`; tell pex11 that its fetcher must do the same.
2. [minor] ops/sources/event-feeds.csv:9,11,13,16,17,56,62 Seven rows did not answer a plain, logged-out client today. The Hub Karen (13) and The Kenya Times (62) answered the feed address with status 200 and a browser-check page ("One moment, please..."), not a feed; Blankets and Wine (9) did the same on a later request. Kenyan Wall Street (11), Nairobi Now (16) and People Daily (56) answered 403 on robots.txt. Kenya Museum Society (17) answered 403 on the feed, as it did in round 1. The builder read all seven from the server, so this may depend on where the request comes from. But the builder's cross-check ("answered 200") would not notice a browser-check page. Fix: say "may refuse a plain client" in `notes` on these rows; pex11 must treat an HTML answer where a feed is expected, and any 401, 403 or 429, as a block and stop on that host.
3. [minor] ops/sources/event-feeds.csv:4,6,7,12,16,25 Some `events` rows will not give a current public event, and the hand-over's "13 gave event entries today" counts them. Karen Country Club (4): the page is titled "Member Calendar" and its 50 entries are yoga, tennis and club nights for members of a private club. Kenya International Theatre Festival (7): its one event started on 4 November 2026 and has passed; the note does not say so. National Museums (12): 4 items since 2022, the latest from March 2026. Nairobi Now (16): latest April 2026. Urban Swaras (6): July 2025. Potentash (25, press): 10 items from 2021 to April 2025. By my reading, 10 event rows gave an entry in one read and 6 or 7 gave a current or coming one (see Counts). Fix: say "passed" on row 7; leave row 4 off for good or drop it; give pex11 the true number.
4. [minor] ops/sources/event-feeds.csv:5,24,43,53,57 Conditions written in robots.txt are missing from `notes`. KenyanVibe, Business Daily, Kachwanya and Khusoko carry the same line as Kenyans.co.ke (`Content-Signal: search=yes,ai-train=no,use=reference`), and the Architectural Association says in its robots.txt that crawlers that copy the site to train AI models are not welcome. Only the Kenyans.co.ke row says so. Fix: add the same note to these five rows.
5. [minor] ops/sources/event-feeds.csv:3,7,15 People's names reach pex11 from more rows than the one that warns about it. The Strathmore iCal feed has ORGANIZER lines, the theatre festival's markup has one Person, and the RSS feeds carry writers' names (10 of 10 items on the Rift Valley Institute feed, and on every press feed I read). Only the Luma row says "drop people's names". Fix: one line in the README: pex11 stores no organiser, host or writer names from any feed (rule 2).
6. [minor] ops/sources/event-feeds.csv:53 `source_name` and three addresses on this row are a person's surname: the blog is named after its founder. The brief counts a surname inside an address as personal data. It is the outlet's public trading name, so this is Nilay's call. Fix: Nilay decides; if in doubt drop the row (it is a technology news feed, a thin source for nights out).
7. [minor] ops/tools/opscheck.py:272-296 The two cases the builder left passing, judged. (a) A `feed_url` equal to `site_url`: right to allow for `schema_org` (three good rows need it: lines 7, 21, 22), but it also passes for `rss` and `ical`, where a home page is never a feed. (b) A `found_on_url` or `feed_url` on another domain passes. A blanket rule would refuse honest rows (a feed hosted elsewhere), so leaving (b) is fair; the round 1 case (a domain that redirects to an unrelated site) can only be caught at fetch time. Fix: refuse `feed_url` equal to `site_url` when `feed_type` is `rss` or `ical`, with one test; leave (b) and say so in the README.
8. [low] ops/tools/opscheck.py:299-301 and ops/sources/event-feeds.csv:38 Small things. `_bare_url` puts the whole address in lower case, so two feeds that differ only by capital letters in the path are refused as a repeat (paths can differ by case); an address with `#...` added is not seen as a repeat. Line 38: `site_url` and `found_on_url` are on `www.kenyapublishers.org`, the feed on `kenyapublishers.org`; both answer, but robots.txt is per host. Fix: lower-case the host only; put line 38 on one host.
Tests: pass
Verdict: fix needed

Why finding 1 is a major and not a minor: it is a real case, in two real rows, of a wrong result in the one safety
column of the file, and it lets the promised rule (never read what robots.txt bars) be got round by a normal
switch-on. Nothing is unsafe today: every row is `off`. The fix is two rows.

## Round 1 blocker and majors
- Finding 1: fixed. Every one of the 69 rows has a feed address, and 60 of them still stand as readable sources
  after this review's doubts (69, less 2 barred by robots.txt and 7 that refused or challenged a plain client
  today). pex11's 40 is reached. Its "15 or more yield an item" is
  reached only if a press article counts as an item; see Ready for pex11.
- Finding 2: fixed. None of the wrong rows is left (no match for the old domains). In the 44 new rows I found no
  name that belongs to another organisation, no address that redirects to another domain (all 28 addresses I
  loaded answered on the recorded address, and each feed's own title matches the row's name), no taken-over domain
  and no ticketing site. Weak fits, each already said in `notes`: Rift Valley Institute (15) is a regional research
  body, and its 10 items are about Sudan, Somalia and the Horn; the Agricultural Society (39), Kenya Publishers
  (38) and Kenya News Agency (54) are national. Karen Country Club is finding 3.
- Finding 3: fixed. `notes` holds no link at all. No address is a request form, a news article, a room-hire page
  or another company's site. Two rows are a one-event page on purpose: the theatre festival's home page (7) and
  the tech summit's Nairobi page (8); each gives one event a year. Luma (21) sells tickets and is the one such row;
  the brief keeps it, off, until Nilay decides.

## The fix builder's claims
- "69 rows, each with `feed_url`, `found_on_url`, allowed, off; ical 2, rss 57, schema_org 10; 69 distinct
  addresses": true by count. "allowed" is false for 2 rows (finding 1).
- "21 `events`, 48 `press leads`": true by count. The 48 split as 33 media and 15 an organisation's own news, not
  35 and 13 as the hand-over says.
- "13 gave entries that day, 1 stale, 3 two-step, 4 empty": the 4 empty and the 2 two-step listings I read are as
  said. Of the 13, I could read 9; two of those hold only past or old entries (finding 3).
- "pex11's 15 is safe only if press feeds count": true, and I agree with the caution.
- "Findings 2, 3, 4, 6 to 9 and 11 to 14 fixed; 5 and 10 in part": I checked 2, 3, 10, 11, 12 and 13 and agree.
  Finding 7 is fixed for Luma, Meetup and Kenyans.co.ke only (finding 4 above). Finding 9: no row I loaded
  redirects.
- "9 new tests, 27 pass in all": true (pasted under Tests).
- "Three guessed addresses answered with a real feed": true for Capital FM and The Standard. The Hub Karen answered
  me with a browser-check page, so I could not confirm it.

## The validator, attacked (made-up rows, in memory, nothing written)
- rss, ical and schema_org with empty `feed_url`: refused (was: passed).
- none with a `feed_url`: refused (was: passed). none with no address, off: passes (right).
- on with `feed_type` none and no address: refused (was: passed).
- the same `feed_url` under two sites: refused. The same with `www.`, a closing slash or capitals: refused.
- the same site with and without `www.`, or with a closing slash: refused. The same `site_url` twice: refused.
- disallowed and on: refused. unreadable and on: refused. empty robots and on: refused.
- disallowed and off: passes (right). unreadable and off: passes (right).
- `http://` feed: refused. email in `notes`: refused. made-up `kind`: refused. `university`: passes.
- still passing: rss `feed_url` equal to `site_url`; `found_on_url` or `feed_url` on another domain; an email
  inside `feed_url`; two feeds that differ only by `#...` (finding 7 and 8).
- wrongly refused: two feeds that differ only by capitals in the path (finding 8). No real row is hit.
- Did the stricter rule refuse a good row? No: the 69 real rows pass, and a good made-up row passes on and off.
- Did it change another data file's checks? No: the rule runs only for `event-feeds.csv` (`spec is EVENT_FEEDS`),
  `validate` still reads 9 files, and the 18 old tests pass.

## Counts
- Rows: 69 (70 lines with the header). `checked_on` 2026-12-03 on all. `switch` off on all.
- By `feed_type`: rss 57, schema_org 10, ical 2, none 0. Empty `feed_url`: 0. Distinct `feed_url`: 69. Distinct
  sites: 69.
- By `kind`: media 35, organiser 18, venue 7, mall 4, culture_centre 4, university 1.
- By label: `events` 21 (schema_org 10, rss 9, ical 2), `press leads` 48 (all rss; media 33, an organisation's own
  news 15).
- `robots_status`: 69 say allowed. My read of all 69 robots.txt files: 64 allow the exact address, 2 bar it (lines
  60, 70), 3 answered 403 (lines 11, 16, 56).
- The 21 event rows, by what I saw today:
  - gave a current or coming entry in one read: Lets Drift (30), Strathmore Business School (3, June 2027), Karen
    Country Club (50, members), Architectural Association (8; one dated today, seven past), Africa Tech Summit (1,
    10 February 2027), Galleria (1, posted today). Rift Valley Institute gave 10 items, but the item dates are
    posting dates, so I cannot say which are still to come.
  - gave only past or old entries: theatre festival (1, started 4 November 2026), National Museums (4, latest
    March 2026), Urban Swaras (5, July 2025).
  - empty: Pawa254, Lavington Mall, Zen Garden (valid feeds, 0 items).
  - two-step, listing read, no markup on it: Blankets and Wine, Thika Road Mall.
  - not readable by me: The Hub Karen, Kenyan Wall Street, Nairobi Now, Kenya Museum Society.
  - not read this round (off until Nilay decides): Luma, Meetup.
- README line: its numbers (69; 2, 57, 10; 21, 48) match the file. They change if finding 1 is fixed by dropping
  the two rows.
- Personal data: no phone, no email, no contact name. One surname as a brand name (finding 6). No secrets. No
  mention of the AI vendor in the five files or the three commit messages.

## Spot-check
Done on 3 Dec 2026, logged out, plain client with an honest user agent, robots.txt first, one request per page, 6
seconds between requests to one host, no login. I checked 35 of the 69 rows (31 feed addresses requested, 28
loaded as the claimed type) and read robots.txt for all 69 hosts. "Allowed" means robots.txt allows that exact address for a general crawler.
"New" means the row was not in the file round 1 reviewed.

Event rows
- Line 2, Lets Drift, iCal, new: allowed. Loads. A real iCal file: 30 events from 4 to 30 December 2026. `events`
  is true.
- Line 3, Strathmore Business School, iCal, new: allowed (robots.txt has no rules for general crawlers). Loads. A
  real iCal file: 3 events on 1 and 3 June 2027 at the university. `events` is true. It has ORGANIZER lines.
- Line 4, Karen Country Club, markup, new: allowed. Loads. 50 Event blocks, 1 to 31 December 2026. The page is
  "Member Calendar": yoga, tennis, club nights. True as markup; not public events (finding 3).
- Line 5, Architectural Association, markup, new: allowed. Loads. 8 events: one on 3 December 2026, seven from
  September and October 2026; two are online, one is in Diani. `events` is true.
- Line 6, Urban Swaras, markup, new: allowed. Loads. 5 events, all July 2025. Stale, as the note says.
- Line 7, Kenya International Theatre Festival, markup, new: allowed. Loads. 1 event, started 4 November 2026. The
  markup names one person.
- Line 8, Africa Tech Summit Nairobi, markup, new: allowed. Loads. 1 event on 10 February 2027 at Sarit Expo
  Centre. `events` is true.
- Line 9, Blankets and Wine, two-step: robots.txt is empty (no rules). The Kenya listing loads and has no Event
  markup, as the note says. I did not read an event page. A later request to this host got a browser-check page.
- Line 10, Thika Road Mall, two-step: allowed. The listing loads and has no Event markup, as the note says. I did
  not read an event page.
- Line 12, National Museums, RSS: allowed. Loads. A real events feed: 4 items, February 2022 to March 2026.
- Line 13, The Hub Karen, RSS, guessed address: robots.txt allows it. The feed address answered 200 with a
  browser-check page ("One moment, please..."). I stopped on this host. Not confirmed.
- Line 14, Galleria, RSS, new: allowed. Loads. A real events feed: 1 item, posted 3 December 2026.
- Line 15, Rift Valley Institute, RSS, new: allowed. Loads. "Events - Rift Valley Institute": 10 items posted from
  February to November 2026; topics are Sudan, Somalia and the Horn.
- Line 17, Kenya Museum Society, RSS: robots.txt allows it. The feed answered 403. I stopped on this host.
- Lines 18, 19, 20, Pawa254, Lavington Mall, Zen Garden, RSS, new: allowed. Each loads as a valid events feed with
  0 items, as the notes say.
- Lines 11 and 16, Kenyan Wall Street and Nairobi Now: robots.txt answered 403. Not fetched.

Press rows
- Line 23, Capital FM, guessed address: allowed. Loads. "Events - Capital FM": 10 articles, 12 to 30 November
  2026. `press leads` is true.
- Line 59, The Standard, guessed address: allowed. Loads. 30 headlines, 2 November to 3 December 2026, mostly
  politics. `press leads` is true.
- Line 24, KenyanVibe, new: allowed, with conditions (finding 4). Loads. 10 event articles, 27 October to 3
  December 2026, about Nairobi shows. True.
- Line 25, Potentash, new: allowed. Loads. 10 items, September 2021 to April 2025. Stale, as the note says.
- Line 64, NTV Kenya, new: allowed. Loads. 100 items, 18 November to 3 December 2026. General news. True.
- Line 38, Kenya Publishers, new: allowed. Loads. 7 items, August 2024 to May 2026: book fairs in Meru, Kisii,
  Mombasa, Abidjan and Nairobi.
- Lines 31, 35, 36, 37, 46, 58, 65 (KICC, Nairobi Orchestra, Soma Nami Books, Marketing Society, Kenyan Digest,
  Nairobi Leo, Buzz Central): allowed. Each loads as a real RSS feed whose own title matches the row's name. KICC's
  latest item is from September 2026, Soma Nami's from August 2026, the Marketing Society's from July 2026.
- Line 62, The Kenya Times, new: robots.txt allows it. The feed answered with a browser-check page. Stopped.
- Line 56, People Daily, new: robots.txt answered 403. Not fetched.
- Lines 60 and 70, Business Today and Ghafla, new: robots.txt bars the address. Not fetched (finding 1).

What the spot-check says: the types and labels are true on every row that loaded. The gaps are the two barred
rows, seven rows that refuse a plain client, and event rows that hold little that is current.

## Ready for pex11?
Yes for the 40, once finding 1 is fixed. With care for the 15.
- Sources: 69 rows; 67 after the two barred rows go; 65 without Luma and Meetup; about 58 if the seven rows of
  finding 2 keep refusing. All well over 40.
- "15 or more yield an item": the plan's source table names press RSS as a kind of source that comes from pex04,
  so press rows count as sources, and they do yield items: 13 of the 13 press feeds I loaded gave items, 8 of them
  from the last 30 days. Event rows alone do not reach 15 today: 10 gave an entry in one read, 6 or 7 a current one.
  So the count is safe only if a press article counts as an item. The orchestrator or Nilay should say so in
  pex11's brief before it starts. If only dated events count, pex11 needs more event sources first (the builder's
  list of well-known venues still missing is the place to start).
- pex11 should also: match `*` and `$` in robots.txt; stop on a browser-check page even when the status is 200;
  read the two-step rows in two steps; keep Nairobi items only on rows 15, 38, 39 and 54; store no people's names;
  leave Karen Country Club, Luma and Meetup off.

## For the merge seat
- Tip reviewed: `oracle/pex04` at 1a559493 (fix1's tip 559d82a5, merged; no content difference between the two).
- `git merge-tree --write-tree origin/main origin/oracle/pex04` (main at 7cf1cff0) gives tree 83306938 and no
  conflict. It merges cleanly: 7 files added or changed, none in conflict.
- Fix first, then merge. The fix is small: lines 60 and 70 of the CSV (and the README numbers if the rows are
  dropped). It needs one targeted check: the two rows, the README line, `validate` and the tests. The minors can go
  to OPEN-ITEMS.md.

## Tests
Run on this branch, whose `ops/` files are those of `oracle/pex04` at 1a559493:
- `timeout 900 python3 ops/tools/opscheck.py validate`: `OK: 9 data files checked, 0 problem(s)`
- `timeout 900 python3 -m pytest ops/tools/tests/test_opscheck.py -q`: `27 passed in 0.05s`

## Not checked
- 34 rows were read in the file and had their robots.txt read, but their feed address was not fetched: lines 21,
  22, 26 to 30, 32 to 34, 39 to 45, 47 to 55, 57, 60, 61, 63 and 66 to 69.
- Lines 11, 13, 16, 17, 56 and 62: the host refused or challenged me, so the feed was not read. I did not work
  round it.
- Luma and Meetup (lines 21, 22): not opened this round; round 1 read both. Their terms of use are still unread.
- The second step of the two-step rows (9, 10, 11): I read no single event page.
- Whose name is on the ORGANIZER lines of the Strathmore iCal feed, and who the one Person in the theatre
  festival's markup is: I kept to one request per page and did not go back.
- Terms of use of any site. Whether the feeds give the same answers from the server pex11 will run on.
- The builder's fetch log ("about 300 addresses tried"): it is not in the repo.
