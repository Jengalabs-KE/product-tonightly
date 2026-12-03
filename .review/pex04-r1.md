# Review: pex04, round 1 (Nairobi feed seed list)

Reviewed tip: `origin/oracle/pex04-seeds1-mac` at 8f4997db (base be34fb64). Reviewer ran as fable, high.
This is a first push: the live spot-check (point 3) is still running. Findings from reading the 68 rows, the
validator and the tests are below and will be updated.

Round: 1
Findings: 12
Blockers: 0
Majors: 3
1. [major] ops/sources/event-feeds.csv:2-69 The done line is met by the row count only. 34 of 68 rows have no feed address (`feed_type` none, `feed_url` empty); 18 of those have nothing at all in `notes`. Only 31 different addresses can be read (29 RSS feeds and 2 marked-up pages), so pex11 cannot reach its 40 sources from this file. Fix: for each `none` row, open the events page and record a real feed or a page with Event markup, or drop the row; add sources until 60 rows have a feed address.
2. [major] ops/sources/event-feeds.csv:22,37,40,42,46 (and 2, 34, 36, 62) The name and the site are not the same organisation, or the row is not a Nairobi events source. Row 37: there is no Aga Khan Museum in Nairobi; the site and feed are the Aga Khan Development Network's world news. Row 46: Kenya Cricket was "found on" crickexinbd.com, an unrelated domain. Row 40: the Nairobi marathon is listed under the bank's own country site. Row 22: the rail operator's company news, as a venue. Row 42: a brewer's company site, as an organiser. Rows 34 and 36 are one body (the tourism board and its brand), national, not Nairobi. Row 62 is a pan-African business news site. Row 2 lists a restaurant under its group's site. Fix: drop 22, 37, 42, 46; point 40 at the marathon's own site or drop it; merge 34 and 36; rename row 2 to the group or use the restaurant's own page.
3. [major] ops/sources/event-feeds.csv:7,8,9,12,28,30,32,38,49,52,55 The "events page link" in `notes` is not a public events listing. Row 8 is a request-for-proposal form. Rows 7, 9, 12 and 32 are room-hire sales pages. Row 30 is one single event. Row 52 is a tennis news article (it also carries a person's surname in the address). Row 38 is another company's ticketing site (the lane keeps ticketing readers off). Row 55 is another company's site (kenyabuzz.com). Row 49 is one entry on a sub-domain. Row 28 is a page fragment. pex11 would fetch these as event pages. Fix: replace each with the site's real events listing or clear the note; never carry a ticketing site's address.
4. [minor] ops/sources/event-feeds.csv:3,4,14,15,50,59,64,65 One source counted several times. Four rows share `https://museums.or.ke/feed/`. The Standard is on rows 50 and 64, Capital FM on rows 59 and 65. 68 rows are about 61 organisations. Fix: one row per feed and per organisation.
5. [minor] ops/sources/event-feeds.csv:25 The one iCal link in the file is hidden in `notes` (`/events/?ical=1`) while the row is filed as `rss` with the site news feed. No row has `feed_type` ical, though iCal is the first type the goal names. Fix: file row 25 as `ical` with that address, once checked.
6. [minor] ops/sources/event-feeds.csv:3-69 None of the 32 RSS rows was checked to carry dated events. 23 say "site news feed  check it carries events"; 9 media rows (53, 54, 55, 59, 60, 61, 66, 67, 69) are general news feeds with no note. The plan allows press RSS as leads, but the file has no way to tell an event feed from a press lead feed. Fix: mark each RSS row "events" or "press leads" (a note is enough) after reading the feed once.
7. [minor] ops/sources/event-feeds.csv:22,24,26,28,31,32,42,49 Kinds that do not fit: universities (28, 31), co-working spaces (26, 32) and a research institute (24) as `culture_centre`; a rail operator (22) as `venue`; a brewer (42) and a bank association (49) as `organiser`. Fix: add `university` (the Explore plan names universities) or drop the rows that are not event sources.
8. [minor] ops/sources/event-feeds.csv:35,59,63,64,65 `site_url` is an old address: the page was found on another domain (nairobi.design, capitalfm.africa, pulse.co.ke, tnx.africa). Robots.txt was read for one domain and the row names another. Fix: set `site_url` to the domain that answers.
9. [minor] ops/tools/opscheck.py:272-279 Bad rows pass `validate`: `feed_type` rss or ical with an empty `feed_url`; `feed_type` none with a `feed_url`; `switch` on with `feed_type` none and no address; an rss `feed_url` equal to `site_url`; one `feed_url` under two `site_url` values; a `found_on_url` on another domain. Fix: in the one rule, require `feed_url` exactly when `feed_type` is not none, refuse `switch` on without a `feed_url`, and refuse a repeated `feed_url`.
10. [minor] ops/tools/tests/test_opscheck.py The new rule has no test. Only `test_repo_files_pass` touches it, and the real file has no row that is not `allowed`, so the rule never runs with a failing row. Fix: add tests for disallowed and on (refused), unreadable and on (refused), disallowed and off (passes), and the cases of finding 9.
11. [minor] ops/sources/README.md:11 The line says each row has "the feed or events page found by hand". The hand-over says the check was automatic, and 18 rows have neither a feed nor an events page. Fix: say what the file holds: how many rows have a feed, and that the check was automatic and needs a person.
12. [low] ops/tools/opscheck.py:275 The first test in `_check_event_feeds` can never fail on its own: `site_url` is required, so "needs a feed_url or a site_url" only repeats "site_url is empty". Fix: remove it or turn it into the `feed_url` check of finding 9.
Tests: pass
Verdict: fix needed

## Was round 1 earned (decision 144 (6))
- Definition of done: yes, the plan row's line. Its tests were a row count, `validate` and a personal-data search.
  No unit test was written for the new rule (finding 10).
- Checks run and pasted: `validate` only, one line. `pytest` was not run by the builder; it passes (below).
- Self-check with limits: yes, and the limits are honest. They are judged under "The hand-over's claims".

## The hand-over's claims
- "robots.txt was read for about 130 candidate sites": cannot be shown. No list of candidates or of dropped sites
  was kept. See the spot-check for the rows re-read.
- "the home page of each allowed site was read for feed links and Event markup": fits the file (every
  `found_on_url` is a home page or a landing page). It also explains findings 1 and 3: a link with "event" in it
  was taken from the home page without opening it.
- "68 rows, all `robots_status` allowed, all `switch` off": true. 68 rows, 68 allowed, 68 off, all checked on
  2026-12-03.
- "one validation rule added": true. One live rule (robots not allowed means off), one dead line (finding 12), and
  the file's format entry, which `validate` needs for any new CSV. No other file's checks changed.
- "`validate` prints OK: 9 data files checked, 0 problem(s)": true (pasted below).
- "a personal-data grep has no match": true for phone numbers and emails. Row 52's `notes` carries a person's
  surname inside a news address; the row is wrong anyway (finding 3).

## The plan row's done line, part by part
- 60 or more rows: yes, 68.
- A feed address on each: no. 34 rows have one.
- A type on each: yes, but 34 are `none`.
- The page where it was found: yes on each; 7 are on another domain than `site_url` (finding 8, and row 46).
- robots.txt "allowed": 68 say so. The check was a whole-site check only; see the spot-check.
- `validate` passes: yes.
- No personal data: no phone or email. One surname in a news address (row 52).

## The disclosed limits, judged
- Crude robots check: see the spot-check; the result is recorded there.
- Home pages only: not fine. It is the cause of findings 1 and 3.
- Terms of use not read: fine for venue and press feeds; not fine for the two aggregator rows (41, 44). See the
  spot-check.
- RSS rows are news feeds: fine for the press rows the plan asks for, if marked (finding 6).

## The validator, attacked (made-up rows, in memory, nothing written)
- rss with empty `feed_url`: passes.
- ical with empty `feed_url`: passes.
- none with a `feed_url` set: passes.
- `switch` on with `feed_type` none and no address: passes.
- rss `feed_url` equal to `site_url`: passes.
- the same `feed_url` under two `site_url` values: passes.
- the same site with and without `www.`: passes (two rows).
- an email inside `feed_url`: passes (address columns are not searched for personal data, as for every file).
- disallowed and on: refused. unreadable and on: refused. empty robots and on: refused.
- disallowed and off: passes (right).
- `http://` feed: refused. email in `notes`: refused.

## Counts
- Rows: 68 (69 lines with the header).
- By `feed_type`: rss 32, schema_org 2, ical 0, none 34.
- By `kind`: media 20, venue 16, organiser 15, culture_centre 10, mall 7.
- `feed_url` empty: 34. Of these, 16 have an "events page link" in `notes` and 18 have nothing.
- Rows with a real feed or marked-up events page: 34 at most (32 rss and 2 schema_org), 31 different addresses.
  None was checked to carry dated events. So 60 is met by the row count only.

## Spot-check
Running. Results follow in the next push.

## Ready for pex11?
Not as it is. pex11 needs 40 sources and 15 that yield an item; this file has 31 different readable addresses at
most, some of them wrong (rows 22, 37). A fix part should first: drop the wrong rows (finding 2); open each events
page and record a real feed or marked-up page (findings 1, 3, 5); keep one row per feed (finding 4); mark press
feeds as leads (finding 6); then add sources until 60 rows have a feed address.

## For the merge seat
Tip reviewed: 8f4997db. `git merge-tree --write-tree origin/main 8f4997db` (main at 761daea1) gives a tree and no
conflict: it merges cleanly. Fix first; do not merge yet.

## Tests
- `timeout 900 python3 ops/tools/opscheck.py validate` (run on the work's copy): `OK: 9 data files checked, 0 problem(s)`
- `timeout 900 python3 -m pytest ops/tools/tests/test_opscheck.py -q` (run on the work's copy): `18 passed in 0.05s`

## Not checked
- The live spot-check, still running.
- The claim of "about 130 candidate sites": no record to check it against.
