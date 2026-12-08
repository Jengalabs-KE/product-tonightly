# Recurring events, 2027

**What it is for:** big Nairobi events repeat at about the same time each year. If we hold them in one table, the app can show "Expected in September, date not confirmed" months ahead. The curator also knows when to start looking for the official announcement (doc 16, "Recurring events table").

## The file

`recurring-2027.csv` has 49 rows: 12 public holidays, 3 dated sports events (Safari Rally, Magical Kenya Open, AFCON 2027), and 34 fairs, summits, festivals, film, sport and cultural series.

| Column | Meaning |
| --- | --- |
| `id` | `ev-NNN`. Never reused |
| `category` | `fair`, `summit`, `business`, `festival-music`, `festival-food`, `festival-arts`, `film`, `sport`, `holiday`, `cultural`, `market` |
| `date_2027` | `2027-03-18` (a day), `2027-03-18/2027-03-21` (days), `2027-09` (a month), `2027-04/2027-05` (months) or `2027` (date unknown) |
| `date_basis` | Where the date comes from. `announced: …` only when the organiser or a governing body has published the 2027 date |
| `organiser` | A business or public body. Never a private person |
| `source_url` | Where the date was read. Official site first, otherwise reputable news |
| `confidence` | `confirmed-2027`, `fixed-by-law` (public holidays), `pattern-from-2026`, `pattern-from-2025`, `uncertain` |

**How it was checked:** by web search on 30 Nov 2026. Every link appeared in the search results. The pages themselves were not opened, so treat dates as read from search summaries. Only 3 non-holiday rows have an announced 2027 date; in the review on 30 Nov those three source pages were opened and the dates match (Safari Rally 18–21 Mar, Magical Kenya Open 18–21 Feb, AFCON 19 Jun–17 Jul; the Open's 2027 course is not named). Everything marked `pattern-from-…` or `uncertain` must be confirmed on the organiser's own page before the app shows a date. Until then the app says "Expected in <month>".

**What to show in the app:**

| Confidence | What users see |
| --- | --- |
| `confirmed-2027`, `fixed-by-law` | The dates |
| `pattern-from-2026`, `pattern-from-2025` | "Expected in <month>, date not confirmed" |
| `uncertain` with a month | Hidden until a person confirms; the curator looks for it |
| `uncertain`, date `2027` | Hidden. The series may have stopped (Koroga, Africa Nouveau, Jameson Connects) |

**Left out on purpose:** events outside Nairobi (Lewa, Diani, Lamu); one-off events of 2026 (Africa Forward Summit, Design Week Africa, Noir Fashion Week, Kenya Bartender Week); school competitions (Kenya Music Festival regional rounds: children, not a night out); events we found no trace of (Chill & Grill, Ongea, Taste of Kenya, a Nairobi wine festival by that name). AFCON 2027 is one-off but stays in: watch parties are a big group occasion in June and July.

## Use it

```bash
# What to look for in the next 6 weeks (each series opens 8 weeks before its window)
python3 ops/tools/opscheck.py due ops/events/recurring-2027.csv --weeks 6

# The admin console's recurring table (X3, Events > Recurring): the fields for "Add a series"
python3 ops/tools/opscheck.py series ops/events/recurring-2027.csv > /tmp/series.json
```

`series` prints one `series.save` field set per non-holiday row: title, organiser, usual month, next window, `FREQ=YEARLY`. The curator enters them in the console's "Add a series" form (the console has no bulk import yet; an ask for B21 is in `ops/README.md`). Public holidays are not series. They feed the "long weekend" prompts and the hub's holiday sections.

## Routine

- **Monday:** run `due`. For each "CONFIRM DATE" row, open the organiser's site or social page and the source link. When a date is announced, update the row (`date_2027`, `date_basis` "announced: …", `confidence` confirmed-2027, the new `source_url`) and the series window in the console.
- **When an edition is announced:** the event itself comes in through discovery or the submit form, is matched to its series, and goes through the queue like any other event.
- **14 days and 3 days before** a business event: re-check the date (dates move).
- **Every December:** copy the file to `recurring-2028.csv` and roll the dates forward as `pattern-from-2027`.

# Weekly programmes

**What it is for:** many Nairobi venues run the same night every week: a quiz, salsa, karaoke, a live band, an open mic, a Sunday brunch, a market. `weekly-programmes.csv` holds the ones we have read on the venue's own public page. The app can then answer "what is on this Tuesday?" without a person typing each night in. Target: 60 active rows, at least 5 for each weekday. The file may hold fewer. A short, true list is right. A row we did not read is not.

## The file

| Column | Meaning |
| --- | --- |
| `id` | `wp-NNN`. Never reused, even after a row is deleted |
| `venue` | The venue's name as its own page writes it |
| `area` | Neighbourhood, as the page states it |
| `weekday` | `monday` to `sunday` |
| `start_time` | `HH:MM`, 24-hour, exactly as the page states it. A page with no start time gives no row |
| `title` | Short name of the night (our words, not the page's marketing text) |
| `price_band` | `1` free or under KES 500; `2` KES 500 to 1,500; `3` KES 1,501 to 4,000; `4` above KES 4,000. Taken from a price or "free" the page states. A page that states no price gives no row |
| `source` | The source tag: the venue's host, for example `safaripark-hotel.com`. Every row of one host carries the same tag |
| `source_url` | The venue's own page where the programme was read. The app shows this link as the credit |
| `date_checked` | The day the page was read (`YYYY-MM-DD`) |
| `robots_txt` | `allowed`. We only keep rows from pages that the host's robots.txt allows for all robots |
| `terms_url` | The venue's terms page, or `none` when the site has no terms page |
| `terms_read_on` | The day the terms page was read. With `none`, the day we looked for one |
| `active` | `yes` or `no`. The kill switch (see below) |

## Terms rule

This follows DECISIONS #46 (8 Dec 2026): free sources and open-source readers of public pages. Nilay takes the terms-of-service risk. Guardrails:

- Public pages only. No fake or bought accounts. No CAPTCHA solving. No paid unblocking or proxies.
- Read slowly: one request at a time, a few seconds apart, back off on HTTP 429. No script that crawls sites.
- Take facts only: venue, weekday, start time, title, price. Never the page's own wording or pictures. Never a reviewer's or poster's name, handle or photo of a person.
- robots.txt decides when a site has no terms page. When a terms page exists, we link it and note the day we read it.
- A page that says its content may not be copied or re-used is left out.
- A refusal (HTTP 401, 403, a bot check) is final for that site. We do not try again another way.
- A search result may point to a page. It is never the source of a fact. Every fact comes from the venue's own page.

## Hosts left out

- Social pages (Facebook, Instagram, TikTok, X).
- Any site behind a login or a bot check.
- Ticketing and listing sites (Eventbrite, Quicket, Ticketsasa, Mookh, Luma, Meetup, 10times, SalsaVida) and review sites.
- Media and city guides.
- Sites the build plan, section 2, marks "No" or "off", and malls marked "[U]".
- A venue whose own page says its content may not be copied or re-used.

The test file lists the refused hosts. A row from one fails the test.

## Kill switch

Set `active` to `no` on every row of one `source`. The test fails if one source holds both values. The app and counts use `active` = `yes` rows only.

## Takedown

When a venue asks, within 24 hours: delete its rows and add its host to the refused list in `ops/tools/tests/test_weekly_programmes.py`. Never reuse the deleted ids.

## Credit and freshness

The app shows the `source_url` link as the credit on each night. Re-check every row every 30 days. Rows that no longer match the page are set to `active` = `no` or deleted.

## Check it

```bash
python3 -m pytest -q ops/tools/tests/test_weekly_programmes.py
python3 ops/tools/opscheck.py validate
```
