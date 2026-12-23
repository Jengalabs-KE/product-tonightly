# Opening hours and ratings in Nairobi

22 December 2026. Row PF44. Counted on staging, read only, at 23:19 Nairobi time. **The first data fill (PF16) has
not run.** No code in the app or the data jobs was changed. Readable copy:
https://claude.ai/artifact/9iWdBJpqxfaKQENkj6sCtY

## The short answer

- **No place shows opening hours or a rating today.** 0 of 9,161. Only the Overture place list is loaded, and it
  carries neither.
- **The first fill will add very few hours.** OpenStreetMap would give hours to 113 places. A small fix to our
  reader would make that 270.
- **Google pages are not "built".** There is a frame that makes no request. Even switched on, as designed it would
  show nothing in the app.
- **Ratings can only come from our own users' Takes,** or from Google. A place needs 5 Takes before a number shows.

## The table

Each cell is **with hours / with a rating / places**. Because every count of hours and ratings is 0, there is no
source and no age to report yet.

Counted: places the app shows (live, somewhere to go out, not closed for good). Left out: 0 demo venues (none are
loaded on staging) and 48,676 everyday places (shops, offices, clinics), which show only when asked for.

| Area | Food | Stays | Wellness | Culture | Drinks | Nightlife | Events | Family | Getaways |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| CBD | 0 / 0 / 472 | 0 / 0 / 199 | 0 / 0 / 310 | 0 / 0 / 86 | 0 / 0 / 64 | 0 / 0 / 68 | 0 / 0 / 57 | 0 / 0 / 40 | 0 / 0 / 18 |
| Westlands | 0 / 0 / 144 | 0 / 0 / 35 | 0 / 0 / 58 | 0 / 0 / 42 | 0 / 0 / 25 | 0 / 0 / 19 | 0 / 0 / 9 | 0 / 0 / 10 | 0 / 0 / 9 |
| Parklands | 0 / 0 / 132 | 0 / 0 / 48 | 0 / 0 / 62 | 0 / 0 / 31 | 0 / 0 / 11 | 0 / 0 / 19 | 0 / 0 / 9 | 0 / 0 / 18 | 0 / 0 / 1 |
| Gigiri | 0 / 0 / 79 | 0 / 0 / 20 | 0 / 0 / 19 | 0 / 0 / 10 | 0 / 0 / 11 | 0 / 0 / 1 | 0 / 0 / 2 | 0 / 0 / 10 | 0 / 0 / 2 |
| Lavington | 0 / 0 / 128 | 0 / 0 / 22 | 0 / 0 / 41 | 0 / 0 / 62 | 0 / 0 / 9 | 0 / 0 / 18 | 0 / 0 / 5 | 0 / 0 / 4 | 0 / 0 / 5 |
| Kileleshwa | 0 / 0 / 105 | 0 / 0 / 75 | 0 / 0 / 49 | 0 / 0 / 93 | 0 / 0 / 18 | 0 / 0 / 13 | 0 / 0 / 13 | 0 / 0 / 10 | 0 / 0 / 4 |
| Kilimani | 0 / 0 / 246 | 0 / 0 / 111 | 0 / 0 / 72 | 0 / 0 / 161 | 0 / 0 / 42 | 0 / 0 / 44 | 0 / 0 / 10 | 0 / 0 / 12 | 0 / 0 / 8 |
| Karen | 0 / 0 / 126 | 0 / 0 / 89 | 0 / 0 / 56 | 0 / 0 / 42 | 0 / 0 / 33 | 0 / 0 / 21 | 0 / 0 / 19 | 0 / 0 / 32 | 0 / 0 / 12 |
| South B/C | 0 / 0 / 62 | 0 / 0 / 31 | 0 / 0 / 16 | 0 / 0 / 31 | 0 / 0 / 20 | 0 / 0 / 8 | 0 / 0 / 5 | 0 / 0 / 3 | 0 / 0 / 5 |
| Rest of the Nairobi box | 0 / 0 / 1,546 | 0 / 0 / 737 | 0 / 0 / 662 | 0 / 0 / 662 | 0 / 0 / 584 | 0 / 0 / 362 | 0 / 0 / 194 | 0 / 0 / 174 | 0 / 0 / 99 |

## What each allowed source could add

Everything is at zero, so the gap is measured by what would still be empty. OpenStreetMap figures come from its
data of 22 December (3,631 going-out venues, 322 with an hours note), matched to our places by the loader's own
rules. Nothing was loaded. "With the fix" means reading a plain "08:00-22:00" as every day, which is what
OpenStreetMap means by it. 164 venues are written that way and we skip them today.

| Area | Places | OpenStreetMap hours | With the fix | Places with their own website |
| --- | ---: | ---: | ---: | ---: |
| CBD | 1,314 | 4 | 6 | 397 |
| Westlands | 351 | 7 | 7 | 144 |
| Parklands | 331 | 2 | 2 | 115 |
| Gigiri | 154 | 3 | 4 | 77 |
| Lavington | 294 | 2 | 2 | 98 |
| Kileleshwa | 380 | 5 | 5 | 160 |
| Kilimani | 706 | 7 | 9 | 248 |
| Karen | 430 | 2 | 2 | 159 |
| South B/C | 181 | 1 | 1 | 56 |
| Rest of the Nairobi box | 5,020 | 80 | 232 | 1,210 |
| **All** | **9,161** | **113** | **270** | **2,664** |

| Kind | Places | OpenStreetMap hours | With the fix | Places with their own website |
| --- | ---: | ---: | ---: | ---: |
| Food | 3,040 | 60 | 71 | 875 |
| Stays | 1,367 | 13 | 14 | 621 |
| Wellness | 1,345 | 5 | 5 | 453 |
| Culture | 1,220 | 8 | 11 | 221 |
| Drinks | 817 | 19 | 146 | 103 |
| Nightlife | 573 | 1 | 2 | 133 |
| Events | 323 | 1 | 1 | 90 |
| Family | 313 | 6 | 19 | 102 |
| Getaways | 163 | 0 | 1 | 66 |

Of the 113, only 29 are places we list today. The other 84 would arrive as new places (237 of the 270). Another
12 (15 with the fix) are unsure matches that a person has to decide.

**Least covered even after the fill:** CBD, Karen, Parklands, South B/C and Lavington; nightlife, events,
getaways and wellness.

| Source | Opening hours | Ratings |
| --- | --- | --- |
| OpenStreetMap | 113, or 270 with the fix. Comes with the first fill | **Never** |
| Venues' own websites (venuecrawl) | **0 today:** one site is cleared and it has no hours page. At most 2,664 places on 2,003 sites, and each site must be checked and cleared first. How many publish hours was **not measured**: no venue site was opened | **Never** |
| Venues that claim their page | 0 today (no claims on staging). A venue can type its own hours, and they beat every other source | **Never** |
| Promoter and "add a place" submissions | **None.** Promoters send event times, not venue hours. The place form has no hours field | **Never** |
| Overture, Foursquare open places | None | **Never** |
| Our users' Takes | None | Yes, from 5 Takes on a place. 0 Takes today |

## What the app says today where something is missing

It should say "not known" and never guess. Read from the code, not walked on a phone.

| Screen | No hours | No rating |
| --- | --- | --- |
| Explore, web (list, map, search by name, filter chips) | Nothing about hours | Nothing about ratings |
| Explore, phone (home rows, See all, search) | "Hours not checked yet". Under Trending now, places show nothing | Nothing about ratings |
| Search results and suggestions | "Hours not checked yet" or "hours not confirmed" | |
| Place page, web | "We don't have checked hours yet. Call ahead." | "No takes yet". No Google box |
| Place page, phone | "Not checked yet. Call ahead." under Opening hours. At the top, nothing for places we have not confirmed as open (most of them) | A dash and "New on Plansy" |

Where there are no hours, none of these guesses, but not all of them say "not known" either: the web Explore, the
phone's Trending now places and, for most places, the top of the phone place page say nothing about hours. **One
case does guess:** if a week has some days and not others, a missing day shows as "Closed". That is right for OpenStreetMap, where an unlisted day means closed. It is wrong
for a venue website when our reader could not read one line. Fix this before venuecrawl is switched on.

## One question for you: where should hours and ratings come from?

On 22 December you answered "Google Maps public pages". This asks again because the plan said the job was built,
and it is not, and the job has been held until you decide with Google's terms in front of you.

**A. Keep Google pages off (recommended).** Hours from OpenStreetMap, venue claims and cleared venue websites.
Ratings from our users' Takes. Cost: nothing. What you get: most places keep saying "not known", and ratings stay
empty until testers post enough Takes. This also affects the 100-place check, which asks whether hours are right.

**B. Go further with Google Maps public pages.**

- **The terms forbid it.** Read on 8 December 2026, not re-read today. The Google Maps Additional Terms
  (27 January 2026) say you may not "mass download or create bulk feeds of the content", or use Google Maps to
  build a "business listings database" for a similar service. Google's Terms of Service (30 July 2026) list
  "scraping content that doesn't belong to you" as a ground to suspend access. Its robots.txt does allow place
  pages.
- **What could happen:** Google blocks this server's address; a legal letter; having to remove the data; a
  suspended Google key if we hold one.
- **What it still needs after your yes:** a reader to be written; a change to the job's own rule, which refuses to
  run while the terms forbid it; a Google place ID for each place (staging has none, and getting them needs a Google
  key with billing on); and more work to show anything, because the job stores what it reads where no screen shows it.
- **It is slow:** at 40 pages a night, one pass over 9,161 places takes about 230 nights.

**Why A:** B risks a block and a letter for data that would take months to collect and would not yet show. A is
thin, but honest. Google's paid-account route (its Places service, with a free monthly allowance) is a separate
decision and is not part of this question.

## Count again after the first fill

```
node scripts/coverage-hours-ratings.mjs
node scripts/coverage-hours-ratings.mjs --export-places /tmp/places.json
python3 -I -B scripts/coverage-hours-ratings.osm.py fetch /tmp/osm.json --agent "open-data-count/1.0"
python3 -I -B scripts/coverage-hours-ratings.osm.py count /tmp/places.json /tmp/osm.json
```

The first command prints the counts with sources and ages. The other three redo the OpenStreetMap what-if; delete
both files afterwards.
