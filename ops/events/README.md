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

`weekly-programmes.csv` is for weekly nights and days in Nairobi (quiz, salsa, karaoke, live band, open mic, brunch, markets). Facts only. **It has no rows yet** (4 Dec 2026): no page checked met the Terms rule.

| Column | Meaning |
| --- | --- |
| `id` | `wp-NNN`. Never reused |
| `venue`, `area` | The business and its part of town |
| `weekday` | `monday` to `sunday` |
| `start_time` | `HH:MM`, as the page states it |
| `title`, `price_band` | The programme; price band `1` to `4` |
| `source_url`, `date_checked` | The venue's own page and the day it was read |
| `robots_txt` | `allowed` |
| `terms_url`, `terms_read_on` | The site's terms and the day they were read |

## Terms rule

This is the one place for the rule (plan decision 4, default; Nilay can change it).

- KICC, National Museums of Kenya, Goethe-Institut, Two Rivers Mall, The Hub Karen, Century Cinemax: read a page only after that site's terms are read.
- Other venues: only schema.org markup the venue put on its own events page, facts and links, where robots.txt allows.
- Every row needs a terms link and the date read. Terms not found or not readable: no row.
- A site that says its content may not be copied or re-used is left out. A refusal (such as HTTP 403) is final.

## Hosts left out

Social sites (Facebook, Instagram, TikTok, X), anything behind a login or bot check, ticketing and listing sites, media and city guides, and every site marked "No", "off" or "[U]" for malls in section 2 of the build plan.

## Routine

Re-check each row every 30 days.
