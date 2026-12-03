# Nairobi things to do

`nairobi.csv` lists things to do in and around Nairobi: 63 rows on 3 Dec 2026. The plan asks for 120. The list is short on purpose: a row is here only if a page we read names the place and the activity.

**A person spot-checks the rows before they are loaded.** Every row is `hidden` until then.

## What a row is

Something a named place offers on most days: a forest walk, a museum, bowling, a cinema. Not here: places you go only to eat or drink, club and music nights, dated events, and trips far outside the city.

## Columns

In this order. `python3 ops/tools/opscheck.py validate` checks every one.

| Column | What it holds |
| --- | --- |
| `title` | Our own words. Never copied |
| `kind` | One of: Outdoors; Wildlife; Sights and culture; Active and sport; Games and fun; Classes and making; Wellness; Family and kids; Shows and screens; Views and sundowners |
| `place_name`, `area` | One named operator or place, and its area |
| `lat`, `lon` | The map point. Empty on every row for now (see "What is missing") |
| `day_parts` | morning (06-12), afternoon (12-17), sundowner (17-19), evening (19-23), late (23-05), joined with `;` |
| `minutes_min`, `minutes_max` | How long it takes, in whole minutes. Empty when the page does not say |
| `best_at` | `sunrise`, `sunset` or empty |
| `price_min_kes`, `price_max_kes` | Lowest and highest price a head. Both 0 means free. Both empty means the page gives no price |
| `booking`, `booking_link` | `walk_in`, `link`, `call` or `partner`. The link is filled when booking is `link`. `call` means "contact the operator first"; no phone numbers are stored |
| `indoor_outdoor`, `weather_matters` | `indoor`, `outdoor` or `both`; `yes` when rain spoils it |
| `group_min`, `group_max`, `age_limit` | Filled only when the operator states them |
| `good_with_kids` | `yes`, `no` or `unknown` |
| `open_rule`, `own_hours` | `place_hours`, `own_hours`, `daylight` or `by_booking`. `own_hours` holds the week, such as `mon-fri 09:00-17:00;sat 10:00-16:00`, and is filled only with the `own_hours` rule |
| `source_url` | The page that names the place and the activity |
| `checked_on` | The day we read that page |
| `confidence` | 0 to 1. 0.8: hours or price are on the operator's page. 0.6 or less: the page names the place and activity but gives few facts |
| `state` | `hidden` on every row |

Empty always means "the page does not say". Nothing is guessed.

## How the rows were checked

- On 3 Dec 2026 each `source_url` was fetched, logged out, with a plain client name. `robots.txt` was read first and obeyed. Every source page answered 200.
- Sources are the operators' own pages, or the page of the mall or forest body that hosts the venue. The Wikivoyage guide was used only to find venue names and websites; no row cites it.
- No Google or social media page was fetched. A venue found only on social media has no row.
- Price, hours, age limit and group size come from the operator's site or are empty. For five rows a second page of the same site holds part of the facts: the Giraffe Centre (hours on its FAQ page), Karura tennis (hours on the home page), the escape room (hours on the home page), the Arboretum (fees on its charges page) and Strikez laser tag (hours on the Westgate page).
- Prices are the range across the operator's visitor types (child to adult, citizen to non-resident). Forest and tennis fees are before VAT, as the pages state them.

## What is missing

- **57 rows short of 120**, and short of the 110 the loader needs. Night rows: 23 of 40. Free rows: 0 of 20, because no page we read says "free". With kids: 20 of 20.
- **No map points.** Both OpenStreetMap search services refuse automated readers in `robots.txt`, and the operators' pages give no coordinates. All 63 rows have empty `lat` and `lon`.
- **No row for the national park, the Safari Walk, the Animal Orphanage, Uhuru Gardens, the National Archives or Oloolua.** Their sites could not be read safely (certificate errors).
- **No Wellness row**, and one Classes and making row. No spa, yoga, pottery or cooking page we could read says who may book and when.
- 38 rows have no hours of their own and 50 have no price. `day_parts` on rows without stated hours is our best reading of the kind of place; confidence is lower there.
- Site terms were not read one by one; `robots.txt` was the test for every host.

## Data rule

Facts and links only. No description, photo, review or price list is copied. No personal data. A source that asks us to remove a row is honoured within 24 hours.
