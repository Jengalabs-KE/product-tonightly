# Review: pex04, round 1 (Nairobi feed seed list)

Reviewed tip: `origin/oracle/pex04-seeds1-mac` at 8f4997db (base be34fb64). The tip had not moved.
Reviewer ran as fable, high. Report only; nothing in the work was changed.

Round: 1
Findings: 14
Blockers: 1
Majors: 2
1. [blocker] ops/sources/event-feeds.csv:2-69 The done line is met by the row count only, and pex11 cannot build its lists from this file. 34 of 68 rows have no feed address (`feed_type` none, `feed_url` empty); 18 of those have nothing at all in `notes`. Only 31 different addresses can be read (29 RSS feeds and 2 marked-up pages), fewer once the wrong rows go, and pex11 needs 40. Of the 4 RSS feeds I read, none carries dated events. Fix: open each events page and record a real feed or a page with Event markup, or drop the row; add sources until 60 rows have a feed address.
2. [major] ops/sources/event-feeds.csv:22,37,40,42,46 (and 2, 34, 36, 62) The name and the site are not the same organisation, or the row is not a Nairobi events source. Row 46: the Kenya Cricket address now redirects (301) to crickexinbd.com, an unrelated domain, and the row records that domain's robots.txt as "allowed". Row 37: the Aga Khan Museum is in Toronto, not Nairobi; the feed is the Aga Khan Development Network's world news (read: Pakistan, Syria, Singapore, no Nairobi events). Row 40: the Nairobi marathon is listed under the bank's own country site. Row 22: the rail operator's company news, as a venue. Row 42: a brewer's company site, as an organiser. Rows 34 and 36 are one body (the tourism board and its brand), national, not Nairobi. Row 62 is a pan-African business news site. Row 2 lists a restaurant under its group's site (the group's events page does cover it). Fix: drop 22, 37, 42, 46; point 40 at the marathon's own site or drop it; merge 34 and 36; rename row 2 to the group.
3. [major] ops/sources/event-feeds.csv:7,8,9,12,28,30,32,38,49,52,55 The "events page link" in `notes` is not a public events listing. Row 8 is a request-for-proposal form (read). Row 52 is a tennis news article (read); its address carries a person's surname. Rows 7, 9, 12 and 32 are room-hire sales pages. Row 30 is one single event (read; that page does carry Event markup, so the site's listing is worth finding). Row 38 is another company's ticketing site, which the lane keeps off. Row 55 is another company's site (kenyabuzz.com). Row 49 is one entry on a sub-domain. Row 28 is a page fragment. pex11 would fetch these as event pages. Fix: replace each with the site's real events listing or clear the note; never carry a ticketing site's address.
4. [minor] ops/sources/event-feeds.csv:3,4,14,15,50,59,64,65 One source counted several times. Four rows share `https://museums.or.ke/feed/`. The Standard is on rows 50 and 64, Capital FM on rows 59 and 65. With rows 34 and 36, 68 rows are about 62 organisations. Fix: one row per feed and per organisation.
5. [minor] ops/sources/event-feeds.csv:25 The one iCal link in the file is hidden in `notes` (`/events/?ical=1`) while the row is filed as `rss` with the site news feed. No row has `feed_type` ical, though iCal is the first type the goal names. The site also answered 403 "Access Denied" to a plain logged-out request for its feed, so `robots_status` allowed does not mean it can be read. Fix: check the iCal link by hand; if the site still refuses, leave the row off and say so in `notes`.
6. [minor] ops/sources/event-feeds.csv:3-69 No RSS row was checked to carry dated events. 23 rows say "site news feed  check it carries events"; 9 media rows (53, 54, 55, 59, 60, 61, 66, 67, 69) are general news feeds with no note. The plan allows press RSS as leads, but the file cannot tell an event feed from a press lead feed. Fix: read each feed once and mark the row "events" or "press leads" in `notes`.
7. [minor] ops/sources/event-feeds.csv:41,44,53 `robots_status` allowed is not the whole permission, and terms of use were not read. Row 44 (Meetup): robots.txt allows the page but bars every events feed, the site's data paths and filtered searches; its terms were not read. Row 41 (Luma): the markup also carries the names of hosts (18 people on one page), which pex11 must not store (rule 2); its terms were not read. Row 53 (Kenyans.co.ke): robots.txt sets conditions on use (search yes, model training no). Fix: a person reads the terms of rows 41 and 44 and Nilay decides before either is switched on; note the conditions in `notes`; tell pex11 to drop people's names from markup.
8. [minor] ops/sources/event-feeds.csv:22,24,26,28,31,32,42,49 Kinds that do not fit: universities (28, 31), co-working spaces (26, 32) and a research institute (24) as `culture_centre`; a rail operator (22) as `venue`; a brewer (42) and a bank association (49) as `organiser`. Fix: add `university` (the Explore plan names universities) and drop rows that are not event sources.
9. [minor] ops/sources/event-feeds.csv:35,59,63,64,65 `site_url` is an old address: the page was found on another domain (nairobi.design, capitalfm.africa, pulse.co.ke, tnx.africa). The check followed a redirect to another domain and did not say so; row 46 (finding 2) is the bad case of the same cause. Fix: set `site_url` to the domain that answers, and never record robots.txt for a domain the row does not name.
10. [minor] ops/tools/opscheck.py:272-279 Bad rows pass `validate`: `feed_type` rss or ical with an empty `feed_url`; `feed_type` none with a `feed_url`; `switch` on with `feed_type` none and no address; an rss `feed_url` equal to `site_url`; one `feed_url` under two `site_url` values; a `found_on_url` on another domain; the same site with and without `www.`. Fix: in the one rule, require `feed_url` exactly when `feed_type` is not none, refuse `switch` on without a `feed_url`, and refuse a repeated `feed_url`.
11. [minor] ops/tools/tests/test_opscheck.py The new rule has no test. Only `test_repo_files_pass` touches it, and the real file has no row that is not `allowed`, so the rule never meets a failing row. Fix: add tests for disallowed and on (refused), unreadable and on (refused), disallowed and off (passes), and the cases of finding 10.
12. [minor] ops/sources/README.md:11 The line says each row has "the feed or events page found by hand". The hand-over says the check was automatic, and 18 rows have neither a feed nor an events page. Fix: say what the file holds: how many rows have a feed, and that the check was automatic and needs a person.
13. [low] ops/tools/opscheck.py:275 The first test in `_check_event_feeds` can never fail on its own: `site_url` is required, so "needs a feed_url or a site_url" only repeats "site_url is empty". Fix: remove it, or turn it into the `feed_url` check of finding 10.
14. [low] ops/sources/event-feeds.csv:37,51,69 Small wrong labels. Row 51's name is not the body's name (it is Nature Kenya, the East Africa Natural History Society). Row 69's site calls itself Hapa Kenya, not "Hapa Kenya Travel". Row 37's feed is Atom, filed as rss. Two spaces in "site news feed  check" on 23 rows look like a lost dash. Fix: correct the names; tidy the note text.
Tests: pass
Verdict: fix needed

Why finding 1 is a blocker and not a major: the file exists to give pex11 its source lists, and pex11 cannot reach
its 40 from it. That is the main path not working. Nothing is unsafe today: every row is `off`.

## Was round 1 earned (decision 144 (6))
- Definition of done: yes, the plan row's line. Its tests were a row count, `validate` and a personal-data search.
  No unit test was written for the new rule (finding 11).
- Checks run and pasted: `validate` only, one line. The builder did not run `pytest`; it passes (below).
- Self-check with limits: yes, and the limits are honest. They are judged below.

## The hand-over's claims
- "robots.txt was read for about 130 candidate sites": cannot be shown. No list of candidates or dropped sites was
  kept. For the 12 rows I re-read, robots.txt does allow the path (see the spot-check).
- "the home page of each allowed site was read for feed links and Event markup": fits the file (every
  `found_on_url` is a home page or a landing page). It is also the cause of findings 1 and 3: a link with "event" in
  it was copied from the home page without being opened.
- "68 rows, all `robots_status` allowed, all `switch` off": true. 68 rows, 68 allowed, 68 off, all checked on
  2026-12-03.
- "sites whose robots.txt could not be read were dropped, not listed": cannot be shown; no row says otherwise.
- "one validation rule added": true. One live rule (robots not allowed means off), one dead line (finding 13), and
  the file's format entry, which `validate` needs for any new CSV. No other file's checks changed: the base copy
  still prints "OK: 8 data files checked", the work prints 9, and the 18 old tests pass.
- "`validate` prints OK: 9 data files checked, 0 problem(s)": true (pasted below).
- "a personal-data grep has no match": true for phone numbers and emails. Row 52's `notes` carries a person's
  surname inside a news address; the row is wrong anyway (finding 3).

## The plan row's done line, part by part
- 60 or more rows: yes, 68.
- A feed address on each: no. 34 rows have one.
- A type on each: yes, but 34 are `none`.
- The page where it was found: yes on each; on 7 rows it is on another domain than `site_url` (rows 35, 37, 46, 59,
  63, 64, 65; findings 2 and 9).
- robots.txt "allowed": 68 say so; true for the 12 I re-read, but for row 46 it is another site's robots.txt.
- `validate` passes: yes.
- No personal data: no phone or email. One surname in a news address (row 52).

## The disclosed limits, judged
- Crude robots check (whole-site only): fine for a first list. All 12 paths I re-read are allowed for a general
  crawler, and the fetcher reads robots.txt again before each fetch. Not fine where it followed a redirect to
  another domain (finding 9).
- Home pages only: not fine. It is the cause of findings 1 and 3.
- Terms of use not read: fine for a venue's own feed; not fine for the two aggregator rows (finding 7).
- RSS rows are news feeds: fine for the press rows the plan asks for, once marked (finding 6); not fine as the
  count of event feeds.

## Rules (point 6)
- No secrets, no hard-coded paths, no change to `main`, no mention of the AI vendor in the four files or the two
  commit messages. No phone, email or contact name. The README line is plain English but wrong on one fact
  (finding 12).

## The validator, attacked (made-up rows, in memory, nothing written)
- rss with empty `feed_url`: passes.
- ical with empty `feed_url`: passes.
- none with a `feed_url` set: passes.
- `switch` on with `feed_type` none and no address: passes.
- rss `feed_url` equal to `site_url`: passes.
- the same `feed_url` under two `site_url` values: passes.
- the same site with and without `www.`: passes (two rows).
- `found_on_url` on another domain: passes.
- an email inside `feed_url`: passes (address columns are not searched for personal data, as for every file).
- disallowed and on: refused. unreadable and on: refused. empty robots and on: refused.
- disallowed and off: passes (right).
- `http://` feed: refused. email in `notes`: refused. empty `site_url`: refused.
- One rule or more: one live rule. No other data file's checks changed.

## Counts
- Rows: 68 (69 lines with the header).
- By `feed_type`: rss 32, schema_org 2, ical 0, none 34.
- By `kind`: media 20, venue 16, organiser 15, culture_centre 10, mall 7.
- `feed_url` empty: 34. Of these, 16 have an "events page link" in `notes` and 18 have nothing.
- Rows with a feed address: 34 (32 rss and 2 schema_org), 31 different addresses. So 60 is met by the row count
  only, not by rows with a feed.
- Rows shown today to carry dated events: 2 (rows 41 and 44, both aggregators with unread terms). Of the 4 RSS
  feeds read, 2 are news, 1 is a wrong organisation and 1 refused the request.

## Spot-check
Done on 3 Dec 2026, logged out, plain client, one request per page, robots.txt first, no login. "Allowed" below
means robots.txt allows that exact path for a general crawler.

RSS rows
- Row 4, Nairobi National Museum, `https://museums.or.ke/feed/`: allowed. Loads; a real RSS feed; 10 items from
  January 2025 to November 2026, all filed "Latest News": notices, fees, a questionnaire, a supplier notice, two
  museum-night announcements. No event dates in the feed. News, not events; about five items a year. Rows 3, 14
  and 15 are this same feed.
- Row 25, Kenya Museum Society, `https://www.kenyamuseumsociety.org/feed/`: allowed. The site answered 403
  "Access Denied". I stopped on this host, so the iCal link in `notes` was not tried.
- Row 37, Aga Khan Museum Nairobi, `https://the.akdn/en/feed.xml`: allowed. Loads; it is an Atom feed; 25 items of
  the network's world news. No Nairobi event. Wrong row.
- Row 53, Kenyans.co.ke, `https://www.kenyans.co.ke/feeds/news`: allowed, with conditions written in robots.txt
  (search yes, model training no). Loads; a real RSS feed; 20 items, all from the same day: politics, courts,
  crime. No events. Press leads at most.

Marked-up rows
- Row 41, Luma Nairobi, `https://luma.com/nairobi`: allowed (robots.txt has rules for one search crawler only).
  Loads logged out. Real Event markup: a list of 9 events with start dates from 3 December 2026 and Nairobi
  places. Only the "popular" events, not a full calendar. The markup also names 18 people. The plan expected an
  iCal feed for Luma; the row holds the page. Terms not read.
- Row 44, Meetup Nairobi, `https://www.meetup.com/find/ke--nairobi/`: allowed for this page without filters.
  robots.txt bars the events feeds, the data paths and filtered searches. Loads logged out. Real Event markup: 16
  events with dates and places. The terms page answered 403, so the terms were not read.

`none` rows with an events link
- Row 2, Carnivore Restaurant, `https://www.tamarind.co.ke/events`: allowed. Loads: "Upcoming Events at Tamarind
  Group Nairobi", with dated events from 6 to 31 December 2026, and it names the restaurant. No Event markup, no
  feed. A real listing that no allowed reader can read yet; it is the group's page.
- Row 8, Nairobi Serena Hotel, `https://www.serenahotels.com/meetings-events/rfp`: allowed. The page is a "Request
  for Proposal" form. No events. Wrong link.
- Row 18, Westgate Shopping Mall, `https://www.westgate.co.ke/events`: allowed. Loads; an events page with event
  cards. Its markup describes the mall, not events. No feed.
- Row 24, British Institute in Eastern Africa, `https://biea.ac.uk/events/`: allowed. Loads; lists events with a
  page each (some are held outside Kenya). No Event markup on the list, no feed.
- Row 30, Blankets and Wine, the single-event address in `notes`: robots.txt is empty (no rules). Loads; one event
  on 21 March 2027 in Nairobi, with real Event markup. One event, not a listing.
- Row 52, The Star Kenya, the address in `notes`: allowed. The page is a tennis news article. No events. Wrong
  link.

One extra request: row 46's `https://www.cricketkenya.co.ke/` answers 301 to `https://crickexinbd.com/`. I did not
open that site.

What the spot-check says: the crude robots check did not give a wrong "allowed" on these 12 paths. The real gaps
are elsewhere: 0 of 4 RSS feeds carry dated events, 3 of 6 events links are real listings with no markup, 2 of 6
are wrong pages, and one site refuses a plain request.

## Ready for pex11?
No. pex11 needs 40 sources and 15 that yield an item. This file has 31 different readable addresses at most, 28
once rows 22 and 37 and the refused row 25 are set aside, and only 2 are shown to carry dated events. A fix part
should, in this order:
- First, drop the wrong rows (finding 2) and the wrong links (finding 3).
- Then, for each row kept, open the events page and record a real iCal or RSS events feed, or a page with Event
  markup. Start with rows 25 (iCal), 30 (markup on event pages), 21, 23, 29, 31, 51, 59 and 69 (each has an events
  page and a feed), and the museums calendar.
- Keep one row per feed (finding 4); mark press feeds as leads (finding 6).
- Add sources until 60 rows have a feed address. The file has 7 malls and 10 culture centres (4 of them are
  universities or co-working spaces); someone who knows Nairobi should name the venues still missing.
- Tighten the rule and add its tests (findings 10, 11, 13); correct the README line (finding 12).
- Leave rows 41 and 44 off until the terms are read and Nilay decides (finding 7).

## For the merge seat
Tip reviewed: 8f4997db. `git merge-tree --write-tree origin/main 8f4997db` (main at 761daea1) gives a tree and no
conflict: it merges cleanly, no file in conflict. Fix first; do not merge yet.

## Tests
Run on the work's own copy (`../pex04-under-review` at 8f4997db):
- `timeout 900 python3 ops/tools/opscheck.py validate`: `OK: 9 data files checked, 0 problem(s)`
- `timeout 900 python3 -m pytest ops/tools/tests/test_opscheck.py -q`: `18 passed in 0.05s`

## Not checked
- The other 56 rows were read in the file but not fetched live.
- Row 25's iCal link: the host refused the first request (403), so I stopped there.
- Terms of use of Meetup (its terms page answered 403) and of Luma (a ticket-selling site; I read only the one
  page the brief names). A person should read both.
- crickexinbd.com (row 46), tikohub.com (row 38) and kenyabuzz.com (row 55): not opened.
- The claim of "about 130 candidate sites" and of dropped sites: no record to check against.
- Whether single event pages on rows 18 and 24 carry Event markup: only the listing pages were read.
