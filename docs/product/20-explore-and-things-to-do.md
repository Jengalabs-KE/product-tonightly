# 20. Explore and things to do

Written 3 Dec 2026 for tracker row `pex02`. A spec only: no code.

**What a person gets.** Open Explore, pick a time (Now, Today, Tonight, Tomorrow, This weekend, or a day), and see what to do: places, events and, new, **things to do** such as a forest walk, a museum, go-karting or a pottery class. Each card says, in one or two short lines, why it is there. Ask Tilly the same thing in words ("something to do Saturday afternoon with kids, outdoors, under 1,500") and you get the same cards, from the same request, ranked the same way.

**Decisions this spec assumes.**
- D5 (a): Explore gets the Ask Tilly bar, the time switch (Now, Today, Tonight, Weekend, pick a day) and the kinds. Today keeps the feed (decision 42).
- D6 (a): things to do are a new kind of item beside places and events, for Nairobi now: about 120 by hand plus open map data.
- D7 (a): one personalisation switch, clearer words, checked by the advocate. `pex32` can be built and tested before the words are approved; it goes live only after.

## Where this spec and the older docs disagree

The plan (the context pack for `pex02`) is the decided plan. Where an older doc says something else, this spec follows the plan and says so here.

| Older doc says | This spec follows the plan |
| --- | --- |
| `17`, step 1: "a cheap model turns the request into a structured query" | Now (no keys), the request is read **by rules**, in English, Swahili and Sheng. A model reads it only once a model key exists. Both produce the same Explore request (part 3). |
| `17`, level 2: Firecrawl or Jina Reader read the pages | Live pages are read by **our own polite reader** (`read_page`, built; live in `pex82`). No outside reading service. |
| `17`, level 3: "live pull of specific social accounts through a vendor", "a headless browser" | Refused. Social posts come only through `social_recent`: posts of named **business** accounts from our stored copy, filled through the official Meta API after App Review, with a refresh of at most 3 accounts per Ask. |
| `09`, sources: "curated Instagram and Facebook public pages read logged out through a vendor" | Refused for Explore and Tilly: no route in this spec fetches an Instagram page, a Facebook page or a Google page, logged in or out, directly or through a vendor. |
| `17`, step 5: rank by fit, taste, quality, freshness and travel | One weighted sum with ten parts, weights in settings (part 2), then a mix rule. Buzz is shown, not ranked (as `19`). |
| `17`: Explore, Today and Tilly each read "tonight" their own way (gap G4) | One meaning of each time window, in city time, in settings (part 2). |

Nothing in `19` (buzz) disagrees with the plan. Buzz stays a label, never a ranking input.

## 1. The things-to-do model

### What a thing to do is

A thing to do is **something a place offers on most days**, not a dated event. A forest walk, a museum visit, go-karting, a pottery class, a rooftop at sunset, karaoke.

The test is simple:
- It has a fixed date and start time ("Pottery night, Friday 12 Dec, 19:00"): it is an **event** (`09`).
- You can do it on most days within opening hours, with or without booking ("Pottery class, Tuesday to Sunday, book a slot"): it is a **thing to do**.
- It is somewhere you go to eat or drink, with no activity beyond that: it is a **place**.

One place can offer several things to do. Karura Forest offers a walk, a cycle and a waterfall picnic. A thing to do can also have no place row, only an area or a point (a hike that starts at a gate).

### The three kinds side by side

| | Place | Event | Thing to do (new) |
| --- | --- | --- | --- |
| Example | A rooftop bar | A Saturday club night | Karura Forest walk |
| Time | Opening hours | Start and end | Its own hours, or its place's |
| Day parts from | Hours and type | Start and end | Curated, else its hours |
| Table | `places` (built) | `events` (built) | `activities` (new, `pex20`) |
| Re-checked | As built | As built (`3f`) | Every 90 days |

### The fields

One shape for every thing to do. Every field keeps its own source, as places do.

| Field | Example | Rule |
| --- | --- | --- |
| Title | "Karura Forest walk" | Our own words. Never copied from a source |
| Kind | Outdoors | One of the ten kinds below |
| Place | Karura Forest | Linked to a place where there is one |
| Area and point | Gigiri; a map point | Always set, from the place or by hand |
| Day parts | Morning, afternoon | Curated; else worked out from the open rule (part 2) |
| How long | About 2 hours | Lowest and highest, in minutes |
| Best at | Sunset | Optional: `sunrise`, `sunset`, or none |
| Price band | Under KES 1,000 a head | Lowest and highest price a head, in the city's currency; "Free" when both are 0 |
| Booking | Walk in, or a booking link | `walk_in`, `link`, `call`, `partner`; the link when there is one |
| Indoor or outdoor | Outdoor | `indoor`, `outdoor`, `both` |
| Weather matters | Yes | True when rain spoils it |
| Group size | 1 to 20 | Smallest and largest group |
| Age limit | All ages | The lowest age allowed, or none |
| Good with kids | Yes | True, false, or not known |
| Open rule | The place's hours | `place_hours`, `own_hours` (a week of hours), `daylight` (sunrise to sunset), `by_booking` |
| Sources, check time, confidence | KFS fee page, checked 1 Dec, 0.9 | As for every item. A card with no source is never shown |
| State | Live | `live`, `hidden`, `removed`, as places |

### The ten kinds

| Kind | Examples |
| --- | --- |
| Outdoors | Forest walks, hikes, parks, picnic spots |
| Wildlife | Nairobi National Park, the giraffe and elephant centres |
| Sights and culture | Museums, galleries, landmarks, markets |
| Active and sport | Go-karting, climbing, horse riding, swimming, golf |
| Games and fun | Bowling, escape rooms, arcades, karaoke, paintball |
| Classes and making | Pottery, painting, cooking, dance |
| Wellness | Spa days, yoga, saunas |
| Family and kids | Play parks, kids' activity centres |
| Shows and screens | Cinemas and theatres as places (no showtimes yet: no free lawful feed for Kenya) |
| Views and sundowners | Rooftops at sunset, viewpoints |

These map onto the Family, Culture and Wellness groups planned for V1 (`03`). Kinds live in `categories`, so a new kind needs no release.

### Where things to do come from

| Source | What it gives | Row |
| --- | --- | --- |
| Our own list of the top 120 Nairobi things to do | Every field above. A look-up session reads operators' own public pages for facts only; a person spot-checks each one | `pex05` |
| OpenStreetMap tags (tourism, leisure, sport, cinema, theatre, nightclub, marketplace) | The long list, with hours where mapped | `pex21` |
| Overture categories | A second list | `pex21` |
| Wikidata and Wikivoyage | What well-known sights are | `pex23` |
| Operators' own pages | Prices and hours, through schema.org markup or a per-site reader, robots.txt honoured | `pex10`, `pex19` |
| Venue claims | The venue corrects its own facts | Built (claims) |

We store facts and links only. We never copy a description, a photo or a review from a source. A row from open map data with no hours and no day parts stays hidden from Explore until a person or a source fills them.

### Freshness

- Every thing to do is re-checked every 90 days. The card shows the check date: "Checked 4 Nov".
- Hours older than 30 days show "Hours may be out of date".
- A source that says "not found" twice hides the thing to do and sends it to a person, as for events.
- A takedown, an opt-out or a purge of a source removes its facts within 24 hours, through the same purge hooks as places.

## 2. Day parts and time windows, in city time

Every time in Explore is **city time**: the time zone of the city the person is looking at (`cities.time_zone`, `Africa/Nairobi` for Nairobi), not the phone's. A visitor in London looking at Nairobi sees Nairobi times. All values below live in settings (`app_config`, key `explore.time`, with a per-city override), not in code.

### Day parts

| Day part | From | To |
| --- | --- | --- |
| Morning | 06:00 | 12:00 |
| Afternoon | 12:00 | 17:00 |
| Sundowner | 17:00 | 19:00 |
| Evening | 19:00 | 23:00 |
| Late | 23:00 | 05:00 the next day |

Rules:
- **The city day starts at 05:00.** "Saturday late" is Saturday 23:00 to Sunday 05:00. At 01:00 on Sunday, the app still says "Saturday night".
- 05:00 to 06:00 belongs to no day part. Something open only then is shown as morning.
- **Places** get day parts from their hours and their type. A place has a day part on a weekday when it is open for at least 60 minutes inside it. Type rules then remove what makes no sense: a nightclub is never "morning", a museum never "late". Places keep a day-part list for each weekday, and one list for all days (for filters).
- **Events** get day parts from their start and end. An event has every day part it overlaps by at least 30 minutes. With no end time, the event is taken to last 3 hours (settings: `explore.time.event_default_minutes`).
- **Things to do** take their curated day parts. With none, they are worked out from the open rule as for places. `daylight` things to do get morning and afternoon, and sundowner when sunset is after 17:30.
- Day parts are worked out by the database when hours, start or end change, and again each night for the week ahead. They are never typed by a model.

### Time windows

**One meaning of each window, used by Explore, the Today feeds, the web and Tilly** (fixes gap G4).

| Window | Means | What leads |
| --- | --- | --- |
| Now | Open or on now, or starting within 2 hours, and reachable (travel within 45 minutes) | Time fit, travel |
| Today | From now to 17:00: day things | Day-part fit, weather, travel |
| Tonight | 17:00 to 05:00 | Events first (nothing is left out for its score), then places, then things to do |
| Tomorrow, or a picked day | That day, split into day (06:00 to 17:00) and night (17:00 to 05:00) | As Today and Tonight |
| This weekend | Friday 17:00 to Sunday 24:00; a public holiday beside it joins | A mix across kinds and areas |

Edge cases, each with one answer:
- **Today after 17:00.** The day part of today is over. Explore shows "Today's daytime is over" and two buttons: Tonight and Tomorrow. Tilly answers with Tonight and says so.
- **Tonight before 05:00.** It means the night in progress, from now to 05:00.
- **Tonight before 17:00.** From 17:00 today. Things open now that close before 17:00 are left out.
- **This weekend, asked during the weekend.** From now to the end of the weekend.
- **Holidays.** A public holiday on the Monday makes the weekend end Monday 24:00. A holiday on the Friday makes it start Thursday 17:00. Holidays come from the city calendar (Kenya's first; `pex25`).
- **Weekend rule per city.** The weekend days are a city setting (`pex25`), so a city whose weekend is Friday and Saturday needs no release.
- **Daylight saving.** Windows are worked out in the city's time zone, so a city with clock changes gets the right hours. Nairobi has none.

### Weather and sunset

- Weather comes from the MET Norway forecast API (open data, CC BY 4.0). We identify ourselves, stay under 20 requests a second, and obey its Expires header. Every weather line credits "Weather: MET Norway" (`pex33`).
- Weather is stored by hour for each city, not per item or per person.
- Sunrise and sunset are worked out in code from the city centre's position and the date. No outside call.
- The sundowner day part stays 17:00 to 19:00. The real sunset time is used only in the reason "Best at sunset, 18:32 today".
- With no fresh forecast (older than 6 hours), weather fit counts as neutral and no weather reason is shown.

### Ranking inside a window

The score is a weighted sum. The weights live in settings (`ranking.explore.weights`), one set per window:

| Part | What it measures |
| --- | --- |
| Time fit | Open or on for the window; day-part match; starts soon for Now |
| Taste | The person's taste and affinity (only with personalisation on, part 6) |
| Friends | Friends going or saving (only with personalisation on, and each friend's sharing setting) |
| Quality | Ratings from our own Takes and allowed outside ratings, as built |
| Freshness and confidence | When it was last checked, and how sure we are |
| Travel | Minutes from the person (with location on) or from the chosen area |
| Price fit | Against the budget in the request |
| Momentum | Rising on Plansy (`ranking.momentum`, as built) |
| Novelty | New this week, or not yet seen by this person |
| Weather fit | Outdoor things on a dry day score up; outdoor things in rain score down |

Then:
- **Hard limits always apply**, as built: allergy, diet, faith, age, budget cap. They remove items; they never just lower a score.
- **The mix rule:** at most 3 items of the same category in a row, and no more than half of a screen from one area, so a screen is never all bars.
- **Tonight:** events are placed first. An event that fits the window and the hard limits is never dropped for a low score; it can only move down among events.
- **Buzz is shown, not ranked** (`19`). `ranking.buzz.feed_weight` stays 0.
- With personalisation off, taste and friends weigh 0 and the order is the non-personal one.

## 3. The one Explore request and reply

**One request shape, one reply shape.** The Explore screen, the Today feeds that show a window, the web and Tilly's `find_things` all send the same request and get the same reply. So "tonight" on Explore and "tonight" from Tilly always give the same list.

The route is `POST /explore` (new, part 7). Tilly calls the same code through `find_things`, not through HTTP.

### The request

| Field | Meaning | Default | Example |
| --- | --- | --- | --- |
| `city` | The city to look in | The person's city, else Nairobi | `nairobi` |
| `window` | `now`, `today`, `tonight`, `tomorrow`, `day`, `weekend` | `now` | `today` |
| `date` | Only with `window: day`: the city date | none | `2026-12-06` |
| `dayParts` | Narrow the window to these day parts | all in the window | `["afternoon"]` |
| `where` | `near_me` (needs location consent), `areas` (a list of area ids), `point` with a radius, or `city` | `city` | `{ "areas": ["karen"] }` |
| `kinds` | `place`, `event`, `activity`; any mix | all three | `["activity"]` |
| `categories` | Categories or thing-to-do kinds | none | `["outdoors"]` |
| `filters.pricePerHeadMax` | The most a head, in the city's currency | none | `1500` |
| `filters.free` | Free only | false | |
| `filters.groupSize` | How many people | none | `5` |
| `filters.kids` | Must be good with kids | false | `true` |
| `filters.minAge` | The youngest person going | none | `6` |
| `filters.setting` | `indoor`, `outdoor`, or none | none | `outdoor` |
| `filters.bookable` | Can be booked or has tickets | false | |
| `for` | `me`, or `{ "plan": "<planId>" }` | `me` | |
| `limit` | How many cards | 20 (Explore), 8 (Tilly) | at most 40 |
| `cursor` | The next page | none | |
| `source` | `explore`, `today`, `web`, `tilly`, `plan` (for counts only; never changes the order) | `explore` | |

Rules:
- The request carries **no free text**. Tilly turns words into this request first. The words themselves are never stored with it (part 6).
- `near_me` without location consent falls back to `city`, and the reply says so.
- `for: plan` uses the Plan's group size and each member's hard limits, without saying whose limits they are. It never uses one person's taste, and never shows a personal reason (part 4).
- Budget and group size come from the request or the Plan. They need no consent beyond the request.
- Hard limits from the person's profile (allergy, diet, faith, age) always apply, as built, with the sensitive-profile consent that exists.

### The reply

| Field | Meaning |
| --- | --- |
| `window` | The window as worked out: `start`, `end` (with the city's offset), the time zone, and a label: "Tonight, Sat 6 Dec, 17:00 to 05:00" |
| `personalised` | True only when personalisation is on for this person and the request is `for: me` |
| `where` | What was used: "Near you", "Karen", or "All of Nairobi", and why when it fell back ("Location is off, so this is all of Nairobi") |
| `weather` | One line for the window when there is a fresh forecast, with its credit: "Dry afternoon, 24°. Weather: MET Norway" |
| `sunset` | The city's sunset time on that day |
| `cards` | The items, in order (below) |
| `leftOut` | Counts of what was left out and why: `{ "budget": 3, "hours": 2 }`, shown as "3 left out over your budget" |
| `empty` | Only when there are no cards: the closest things (another day, another area, or the next window) and the sentence to show |
| `nextCursor` | The next page, or none |

Each card:

| Field | Meaning |
| --- | --- |
| `kind`, `id` | `place`, `event` or `activity`, and its id |
| `title`, `subtitle`, `category`, `area` | What to show on the card |
| `timeLine` | One line of time: "Starts 20:00", "Open till 23:00", "Open all day", "About 2 hours" |
| `dayParts` | The item's day parts in the window |
| `price` | The band: "Under KES 1,000 a head", "Free", "KES 1,500 to 3,000" |
| `booking` | `walk_in`, `link`, `call`, `partner`, `tickets`, with the link |
| `trust` | `Verified`, `Found` or `Unconfirmed`, as built |
| `sources` | Each source: name, link, when checked. A card with none is dropped before sending |
| `flags` | Warnings that win over everything else: "Sold out", "Not re-checked yet", "Hours may be out of date", "Expected in February, date not confirmed" |
| `buzz` | The buzz label from `ranking.buzzText()`, or none (`19`) |
| `reasons` | Every reason, in order, each a code and its sentence (part 4). The card shows the first 2; "Why this?" shows them all |
| `actions` | Book, Get tickets, Directions, Save, Plan this, Not for me |

Never in the reply: a score, a weight, another person's name without their sharing setting, a sensitive fact as a reason, the words a person typed, a cost.

### Why this?

Tapping "Why this?" opens a sheet with:
- every reason in `reasons`;
- each source with its link and check time;
- **Not for me** (hides the item for this person; part 6);
- the personalisation switch, with the approved words (D7).

It needs no extra route: everything is in the card.

## 4. Reason codes and their sentences

Reasons are **built in code from facts in the row**, never written by a model (`pex34`). Each reason is a code and a sentence. The sentence below is exact; `{…}` is filled from the row. Times are city time, 24-hour.

| Code | Exact sentence | Shown when | Personal? |
| --- | --- | --- | --- |
| `time.starts_in` | "Starts in {n} minutes" | An event starts within 2 hours | No |
| `time.starts_at` | "Starts at {HH:MM}" | An event starts later in the window | No |
| `time.on_now` | "On now, till {HH:MM}" | An event is running now | No |
| `time.open_till` | "Open till {HH:MM}" | A place or thing to do is open now or in the window | No |
| `time.open_all_day` | "Open all day" | Open across the whole window | No |
| `time.best_at_sunset` | "Best at sunset, {HH:MM} today" | Best-at is sunset and the window holds sunset. "today" becomes "tomorrow" or the weekday | No |
| `time.day_part` | "Good for a {weekday} {day part}" | The item's day parts match the window: "Good for a Saturday afternoon" | No |
| `time.takes` | "Takes about {n} hours, done by {HH:MM}" | A thing to do with a known length, started now | No |
| `taste.saved_similar` | "You saved {n} {category, plural}" | The person saved at least 3 items of this category | Yes |
| `taste.been_before` | "You've been here {n} times" | At least 2 visits or plan wins here | Yes |
| `taste.follows` | "You follow {venue or organiser}" | The person follows the venue or organiser | Yes |
| `taste.matches` | "Matches your taste for {tag}" | A strong match to the person's taste tags | Yes |
| `taste.asked` | "Like what you asked Tilly for" | It matches a recent parsed request of theirs | Yes |
| `friends.going` | "{n} friends are going" | At least 1 friend is going. With names: "{name} and {n} other friends are going", only when every named friend allows it | Yes |
| `friends.saved` | "{n} friends saved this" | At least 2 friends saved it | Yes |
| `distance.minutes` | "{n} minutes from you" | Location is on and travel time is known | Yes |
| `distance.area` | "In {area}" | The person picked that area | No |
| `price.under_budget` | "Under your KES {amount} a head" | The request has a budget and the item fits. The currency follows the city | No |
| `price.free` | "Free" | The item costs nothing | No |
| `group.fits` | "Takes groups of up to {n}" | The request or Plan has a group size and it fits | No |
| `kids.ok` | "Good with kids" | The request asks for kids and the item is marked good with kids | No |
| `fresh.checked` | "Checked {age} on the {source kind}" | Checked within 24 hours: "Checked 2 hours ago on the ticket page" | No |
| `fresh.venue` | "Confirmed by the venue {age}" | The venue confirmed it within 7 days | No |
| `buzz.label` | The buzz label that exists (`ranking.buzzText()`, `19`) | A buzz label applies | No |
| `weather.dry` | "Dry {day part}, good for outdoors" | Outdoor, weather matters, and the forecast for its day part is dry | No |
| `weather.indoors` | "Rain from {HH:MM}, and this one is indoors" | Rain is forecast in the window and the item is indoors | No |
| `new.this_week` | "New this week" | First seen in the last 7 days | No |

Ages read: "just now" (under 10 minutes), "{n} minutes ago", "{n} hours ago", "yesterday", "on {d Mon}".

### Rules

- **At most 2 reasons on a card.** The order is: time first for Now and Tonight; then friends, taste, distance, price, weather, fresh, new, buzz. For Today and the weekend, day-part and weather reasons come first.
- **Personal reasons** (marked "Yes") show only to that person, only with personalisation on (location for `distance.minutes`), and **never on a shared screen** such as a Plan, a shared link or a group vote.
- **A sensitive fact is never the stated reason.** A halal kitchen can show "Halal" as a fact on the card for everyone. It is never "Because you eat halal".
- Hard limits remove items silently. The reply counts them in `leftOut` with neutral words ("2 left out for your diet settings"), seen only by the person.
- **Buzz never sits beside a warning.** A card marked "Sold out", "Cancelled" or "Not re-checked yet" shows no buzz reason (`buzzAllowedWith`, built).
- English now. Swahili sentences come with the Swahili copy pass; codes do not change.
- A new reason needs a code, a sentence here, and a test that builds it from a row.
