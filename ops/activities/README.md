# Nairobi things to do

`nairobi.csv` lists things to do in and around Nairobi: 67 rows on 3 Dec 2026. Every row has a source page we read and a map point. The list is short on purpose: a row is here only if a page names the place and the activity.

**These rows are not yet checked by a person.** We read each source page once; nobody has spot-checked the rows. Every row is `hidden` until a person does. Expect mistakes.

## What a row is

Something a named place offers on most days: a forest walk, a museum, bowling, a cinema. Since Nilay's answer of 4 Dec 2026, a bar, rooftop bar, lounge or club is a row too (kind `Bars and clubs`): the venue as a standing night out, with its regular hours. Restaurants are not. Dated events, club nights with a fixed date, and day trips are not.

## Columns

In this order. `python3 ops/tools/opscheck.py validate` checks the format of each.

| Column | What it holds |
| --- | --- |
| `title` | Our own words. Never copied |
| `kind` | One of: Outdoors; Wildlife; Sights and culture; Active and sport; Games and fun; Classes and making; Wellness; Family and kids; Shows and screens; Views and sundowners; Bars and clubs |
| `place_name`, `area` | One named operator or place, and its area |
| `lat`, `lon` | The map point. Required, inside the Nairobi box. See "Map points" |
| `day_parts` | morning (06-12), afternoon (12-17), sundowner (17-19), evening (19-23), late (23-05), joined with `;` |
| `minutes_min`, `minutes_max` | How long it takes, in whole minutes. Empty when the page does not say |
| `best_at` | `sunrise`, `sunset` or empty |
| `price_min_kes`, `price_max_kes` | Lowest and highest price one head pays, VAT in. Both 0 means free. Both empty means the page gives no price |
| `booking`, `booking_link` | `walk_in`, `link`, `call` or `partner`. The link is filled when booking is `link`; no number of 7 or more digits is allowed in it. `call` means "contact the operator first"; no phone numbers are stored. `walk_in` on a row means the page asks for no booking; it does not say the page promises a walk-in |
| `indoor_outdoor`, `weather_matters` | `indoor`, `outdoor` or `both`; `yes` when rain spoils it |
| `group_min`, `group_max`, `age_limit` | Filled only when the operator states them. `age_limit` is a lowest age. There is no highest age (row 27, the soft play, is for ages up to 12 on its page) |
| `good_with_kids` | `yes`, `no` or `unknown` |
| `open_rule`, `own_hours` | `place_hours`, `own_hours`, `daylight` or `by_booking`. `own_hours` is filled only with the `own_hours` rule. See "Hours" |
| `source_url` | The page that names the place and the activity |
| `checked_on` | The day we read that page. Never in the future |
| `confidence` | 0 to 1. 0.7 to 0.8: hours or price are on the operator's page. 0.6 or less: the page names the place and activity but gives few facts |
| `state` | `hidden` on every row |

Empty means "the page does not say". Where a page does say, the row carries it.

## Hours

`own_hours` is `day[-day] HH:MM-HH:MM`, joined with `;`, for example `mon-fri 09:00-17:00;sat 10:00-16:00`. Days are `mon tue wed thu fri sat sun`. An end past midnight is the clock time of the next day: `fri 21:00-04:00` is Friday 21:00 to Saturday 04:00, and midnight is `00:00`. The validator refuses a day part with no overlap with these hours, and refuses `evening` or `late` on a `daylight` row.

When we filled a day part from stated hours, we added it when the place is open at least 60 minutes of it. Closed public holidays (row 51) cannot be held in this format. One page gives hours with no days (JiveGolf): the golf rows read them as every day. The Safari Park piano bar page says "Open from 6.00 P.M. – 3.00 A.M." and "Open Daily", so that row is `mon-sun 18:00-03:00`. Rows with `walk_in` and no booking wording on their page (horse riding, paintball) are our default, not a promise from the page.

## Map points

Every point is the place level, not the door. A person spot-checks.

- **From the cited page's own HTML:** the Giraffe Centre, Nairobi National Museum (the Snake Park shares the museum's point), the Galleria, One Off Gallery, Matbronze, Circle Art Gallery, Garden City Mall, Brown's and Westgate (Westgate's is rounded to three decimals).
- **From Overture Maps open data** (places theme, release 2026-11-18.0, matched by the venue's name, or by the mall that holds the venue): all other rows. Venues inside a mall (Village Market, Waterfront Karen, Thika Road Mall) share the mall's point or the venue's own point where Overture has one. The Karura rows share one point for the forest. Karura's tennis row has no separate point.
- The Sheldrick page holds points we could not tie to the nursery, so row 3 uses Overture's point for the named nursery.
- The Nairobi Museum point on the museum pages is not used for the Nairobi Gallery or the Karen Blixen Museum.

## How the rows were checked

- On 3 Dec 2026 every `source_url` was fetched, logged out, with a plain client name, `robots.txt` read first and obeyed, at most one request a second to a host. A page that shows a bot check was dropped, not worked round.
- Sources are the operators' own pages, or the page of the mall, hotel or forest body that holds the venue. No Google or social media page was fetched. A venue found only on social media has no row.
- Price, hours, age limit and group size come from the cited page or are empty. For three rows a second page of the same site holds part of the facts: the Giraffe Centre (hours), the Arboretum (fees) and Karura tennis (the entry fee is paid on top of the court price).
- Prices are the range across the operator's visitor types. VAT is in; a one-month discount is not stored. Karura tennis is the court price only; forest entry is extra.

## What is missing

- **67 rows.** Night rows 32, free rows 1 (the one page that says free: NCAI), with kids 18, bars and clubs 7. Targets were about 71 rows, about 40 night. What proves "free" where no operator page says so is not settled. Only a page that states it makes a row free.
- Bars and clubs are few because most venues' own pages were blocked to automated readers, gave no hours, or were only on social media.
- No day trips, no row for the national park, the Safari Walk, the Animal Orphanage or Uhuru Gardens (their sites could not be read safely).
- **No Wellness row and no Classes and making row.** The farm rows (Brown's at Tigoni, Kiambethu) are out: both are about 23 to 24 km in a straight line from the centre and off Limuru Road.
- **Left out for want of a sourced map point:** GP Karting (go-karting, paintball, Saturday night racing). Its page can be read and gives prices, hours (Tuesday to Sunday 9am to 6pm) and the activities, but no coordinates, and the Overture point was not checked.
- Rows with `place_hours` have no hours of their own; their `day_parts` are our reading of the kind of place, with lower confidence.
- No upper age. No travel-time check: the one edge row (Mlolongo, 18.6 km in a straight line from the centre) is kept.
- Site terms were not read one by one; `robots.txt` was the test for every host.
- The validator cannot tell a generic place name from a real one, or a guide page from an operator page. That is the reviewer's and the loader's job.

## Data rule

Facts and links only (not yet spot-checked, see the top). Mr. Pang's price is a minimum spend of KES 5,000 a head, not a ticket price. No description, photo, review or price list is copied. No personal data. A source that asks us to remove a row is honoured within 24 hours.
