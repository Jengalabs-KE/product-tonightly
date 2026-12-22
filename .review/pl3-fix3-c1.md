# Check: pl3-fix3, partner file importer

Round: 1
Findings: 6
Blockers: 0
Majors: 2

Checked: the pl3-fix3-event-dedup branch at 8eb3bb2d, on a local merge with origin/main at 94c1f241 (clean, not pushed). Read by a session that did not write it. Report only, nothing fixed. All data made up.

## Are the old blocker and major fixed?

- **Blocker: fixed.** A copy of the real `nairobi.toml` plus one `partner` source loads, reads a file, and writes listings and sightings under the partner's name.
- **Major: partly fixed.** With no id column, one title at one time at two venues now gets two ids. Two different venue names with separate ticket links give two listings. With one shared booking link the two can still become one listing (finding 1).

## Findings

1. **[major] services/discovery/src/discovery/dedupe.py:360-379: two events sharing a booking link are merged into one.** A shared ticket link is treated as proof of one event. It is checked before the "two ids at one source" rule at line 384. When the venue names match, or one contains the other, the rows are merged.
   - Two rows with their own ids `q1` and `q2`, "Java House", Westlands Road and Ngong Road: one stored item, one live listing. The Ngong Road event is gone. No error and no question to a person.
   - "Brew Bistro" and "Brew Bistro Karen": one listing, under "Brew Bistro Karen".
   - Same result with no id column, with an event-page link and with an organiser-page link.
   - With different venue names the two are queued for a person. With separate links there are two listings.
   - This breaks README.md:546 ("two venues stays two events") and happens to a chain's quiz night, the case the first review gave. The link rule is older than this fix.

2. **[major] services/discovery/src/discovery/adapters/partner.py:367 with dedupe.py:194: with no id column, a time moved by up to 90 minutes is ignored.** The new time makes a new id. The shared ticket link then merges it with the stored row, and the old time wins. Tried 19:00 moved to 18:00, 19:30, 20:00, 20:15 and 20:30: the listing and the stored item stayed at 19:00, also after one more run. No error, nothing queued. People would turn up at the wrong time. README.md:552 says the two may be matched, not that the old time stays. With the partner's own ids the time updates correctly.

3. **[minor] partner.py:529: a line break in an iCal field is not skipped.** `LOCATION:The\nAlchemist` is stored as a venue with a line break in it. A broken SUMMARY loads with the break turned into a space. No report. README.md:555 says such a field is skipped and reported. JSON and CSV do skip it.

4. **[minor] partner.py:367: with no id, rewriting the same time gives a second item.** `16:00Z` then `19:00+03:00` (the same moment) stored two items. No ticket link in this run.

5. **[minor] config.py:239: an agreement cannot have an end date.** Adding `expires` is refused at load, and an agreement signed in 2019 is still read. An expired agreement stops the feed only if a person switches the source off. No document read here promises more.

6. **[minor] partner.py:367: with no id, a time moved by a week leaves the old listing live, and the writer joins old and new into a weekly series.** The stale night then looks like a real one. The README warns that the old listing stays, not about the series.

## What held

| Tried | Result |
|---|---|
| Line break in a CSV title; row with no start; short row | each skipped, reported with its row number; the other rows loaded |
| Partner ids, time moved by 1 hour, then 1 week | same listing, new time |
| Agreement missing; no name; signed in the future | refused when the city config loads |
| Partner names differ; differ only by case | nothing read, reported |
| Partner names differ only by spacing | read |
| iCal with no UID, one title at two venues; an event with no start | two items; the bad one reported |
| Same file twice | no new items or listings |
| Source off in every city config | yes: `nairobi.toml` is the only city file and its partner block is all comments |

Seen, not counted: a partner event is published without a person only with a ticket link and a checked venue on our map. Otherwise it is queued, or held when the score is under 0.60. This is the scoring rule for the whole pipeline.

The older minors 3 and 5 to 9 of `.review/pex18-c1.md` are listed as open by the fix session. They were not tried again.

## Tests

Tests: pass

services/discovery, on the merged tree:

- Whole suite, offline: `1460 passed, 129 skipped in 23.15s`
- Whole suite with Postgres: `1588 passed, 1 skipped in 47.51s`
- test_partner.py, test_partner_feeds.py, test_adapters.py, offline: `110 passed, 1 skipped in 0.77s`

Postgres was a throwaway local server with all 125 migrations. Sign-in, storage, realtime and vault were stand-ins, and execute rights on the extension functions were granted by hand. It is not the real stack. The file runs called the pipeline and the live writer directly, with made-up venues and ticket pages treated as loading. Lint and types were not judged.

## Verdict

Verdict: not clean. The blocker is fixed. Two majors are open (findings 1 and 2). Fix both before any partner source is switched on.
