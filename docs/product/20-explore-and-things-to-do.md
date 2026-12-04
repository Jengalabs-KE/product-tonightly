# 20. Explore and things to do

Written 3 Dec 2026 for tracker row `pex02`. A spec only: no code.

Good-for occasions (dates, after work, birthdays) were added on 4 Dec 2026 for UI row `pui31`. They are in part 8, and in the marked rows of parts 3 and 4. They are beta+1: switched on after the first Explore is live.

**What a person gets.** Open Explore, pick a time (Now, Today, Tonight, This weekend, or a day), and see what to do: places, events and, new, **things to do** such as a forest walk, a museum, go-karting or a pottery class. Each card says, in one or two short lines, why it is there. Ask Tilly the same thing in words ("something to do Saturday afternoon with kids, outdoors, under 1,500") and you get the same cards, from the same request, ranked the same way.

**Decisions this spec assumes.**
- D5 (a): Explore gets the Ask Tilly bar, the time switch (Now, Today, Tonight, Weekend, pick a day) and the kinds. Today keeps the feed (decision 42).
- D6 (a): things to do are a new kind of item beside places and events, for Nairobi now: about 120 by hand plus open map data.
- D7 (a): one personalisation switch, clearer words, checked by the advocate. `pex32` can be built and tested before the words are approved; it goes live only after.

**Each plan rule, and where this spec keeps it.** The rules are the plan's section 0, its personalisation section (3h) and its Tilly section (3j).

| Plan rule | Where this spec keeps it |
| --- | --- |
| Data rule: official APIs, open data, feeds, sitemaps, schema.org markup, partners; robots.txt honoured; never logged in | Part 1, "Where things to do come from"; part 5, "Rules for every tool" |
| No Google page is fetched | Part 5, the refused-host list; part 1 for collectors; the line that closes part 7 |
| Social pages are never fetched; official APIs only after approval; a shared social link is shown, not fetched | Part 5: the refused-host list, `read_shared`, `social_recent`. Part 1 for collectors. Ask 9 |
| Low-cost rule (decision 40): no key and no paid service in queued rows | Part 2: weather is free open data, and travel minutes are worked out in code. Part 5, "What a person notices, by stage": search, image reading and the Meta API stay off until their held rows |
| Kenya Data Protection Act: personal results only with consent; location only with location consent; no personal data in fixtures; "why this" never sensitive | Part 6; the rules in part 4; `where` in part 3. The worked Asks use made-up people and venues |
| Tilly's live look-ups: allowed routes only, on allow-listed public pages | Part 5: the allow-list, and the order in one Ask |
| Store facts and links, credit sources, takedown in 24 hours, new tables covered | Part 1 (facts and links only; Freshness). Part 7, "Takedown and purge" under the tables |
| Decisions are the founder's: no account, key or payment | Part 5 stages; "Open points for the founder" |
| 3h: each signal has its consent; the consent record is the single switch; nothing sensitive is inferred; deleting an account deletes what was learned | Part 6 |
| 3j: a fixed pipeline with code-owned tools; a card with no source is dropped; the intro states only allowed facts; a live find is never Verified; nothing found says so | Part 5; Ask 10 |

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
| Our own list of the top 120 Nairobi things to do | Every field above. A look-up session reads operators' own websites for facts only; a person spot-checks each one | `pex05` |
| OpenStreetMap tags (tourism, leisure, sport, cinema, theatre, nightclub, marketplace) | The long list, with hours where mapped | `pex21` |
| Overture categories | A second list | `pex21` |
| Wikidata and Wikivoyage | What well-known sights are | `pex23` |
| Operators' own websites | Prices and hours, through schema.org markup or a per-site reader, robots.txt honoured | `pex10`, `pex19` |
| Venue claims | The venue corrects its own facts | Built (claims) |

**No collector reads a refused host.** The look-up session (`pex05`), the per-site readers (`pex10`, `pex19`) and every other collector obey the refused-host list in part 5, as Tilly's tools do. An operator's "own website" is its own site on its own domain. It is never its Instagram, Facebook, TikTok, X or Google page. When an operator is only on social media, its facts come from one of three places: a venue claim; a person on our team who enters what the operator told us (a call, a message or a visit); or, later, the official API (`social_recent`, `pex50`). Until one of these gives a source, the thing to do has no source and is not shown.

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
- 05:00 to 06:00 belongs to no day part. It counts as day, not night: something open only then is shown as morning, and the day half of a city day runs from 05:00 to 17:00.
- **Places** get day parts from their hours and their type. A place has a day part on a weekday when it is open for at least 60 minutes inside it. Type rules then remove what makes no sense: a nightclub is never "morning", a museum never "late". Places keep a day-part list for each weekday, and one list for all days (for filters).
- **Events** get day parts from their start and end. An event has every day part it overlaps by at least 30 minutes. With no end time, the event is taken to last 3 hours (settings: `explore.time.event_default_minutes`).
- **Things to do** take their curated day parts. With none, they are worked out from the open rule as for places. `daylight` things to do get morning and afternoon, and sundowner when sunset is after 17:30.
- Day parts are worked out by the database when hours, start or end change, and again each night for the week ahead. They are never typed by a model.

### Time windows

**One meaning of each window, used by Explore, the Today feeds, the web and Tilly** (fixes gap G4).

| Window | Means | What leads |
| --- | --- | --- |
| Now | Open or on now, or starting within 2 hours, and reachable (an estimated 45 minutes of travel at most, when there is a starting point) | Time fit, travel |
| Today | From now to 17:00: day things | Day-part fit, weather, travel |
| Tonight | 17:00 to 05:00 | Events first (nothing is left out for its score), then places, then things to do |
| A picked day | That city day, split into day (05:00 to 17:00) and night (17:00 to 05:00 the next morning) | As Today and Tonight |
| This weekend | Friday 17:00 to Monday 05:00, the end of Sunday's city day; a public holiday beside it joins | A mix across kinds and areas |

The time switch shows Now, Today, Tonight, This weekend and "pick a day" (D5). **"Tomorrow" is not on the switch.** It is a phrase Tilly understands: Tilly sends a picked day with tomorrow's city date.

Edge cases, each with one answer:
- **Today after 17:00.** The day part of today is over. Explore shows "Today's daytime is over" and two buttons: Tonight, and "Pick a day", which opens on tomorrow. Tilly answers with Tonight and says so.
- **Today between 00:00 and 05:00.** The city day is still yesterday, and its daytime is over. The answer is the same as after 17:00: Tonight, the night in progress.
- **Today between 05:00 and 06:00.** The new city day has started. Today runs from now to 17:00.
- **Tonight before 05:00.** It means the night in progress, from now to 05:00.
- **Tonight before 17:00.** From 17:00 today. Things open now that close before 17:00 are left out.
- **This weekend, asked during the weekend.** From now to the end of the weekend.
- **The end of the weekend.** The plan says "Sunday midnight". This spec reads that as the end of Sunday's city day, Monday 05:00, so Sunday's late night is kept as Saturday's is.
- **Holidays.** A public holiday on the Monday makes the weekend end Tuesday 05:00. A holiday on the Friday makes it start Thursday 17:00. Holidays come from the city calendar (Kenya's first; `pex25`).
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
| Travel | Estimated minutes from the starting point (below) |
| Price fit | Against the budget in the request |
| Momentum | Rising on Plansy (`ranking.momentum`, as built) |
| Novelty | New this week. With personalisation on, also not yet shown to this person (part 6) |
| Weather fit | Outdoor things on a dry day score up; outdoor things in rain score down. Neutral when the setting is not known |

Then:
- **Hard limits always apply**, as built: allergy, diet, faith, age, budget cap. They remove items; they never just lower a score.
- **The mix rule:** at most 3 items of the same category in a row, and no more than half of a screen from one area, so a screen is never all bars.
- **Tonight:** events are placed first. An event that fits the window and the hard limits is never dropped for a low score; it can only move down among events.
- **Buzz is shown, not ranked** (`19`). `ranking.buzz.feed_weight` stays 0.
- With personalisation off, taste and friends weigh 0, novelty uses only "new this week", and the order is the non-personal one.
- **Travel minutes are an estimate worked out in code.** The straight-line distance is multiplied by a detour factor and divided by a city speed. Both are settings (`ranking.explore.travel`, per city; Nairobi starts at 1.4 and 20 km an hour). There is no routing service and no outside call, so nothing is paid (decision 40). Our own routing on OpenStreetMap data can replace the estimate later without changing the request or the reply.
- **The starting point** depends on `where`: `near_me` uses the device's position (location consent); `point` uses that point; `areas` uses the centre of the nearest picked area; `city` has no starting point. With no starting point, travel counts as neutral, Now's 45-minute limit is not applied, and no distance reason is shown.
- **Indoor, outdoor and kids, by kind.** Things to do have their own fields (part 1). Places read their tags: `outdoor` alone means outdoor, `outdoor` with `indoor` means both, `kid-friendly` means good with kids. Events get two fields in `pex24`, `setting` and `kids`, filled from the source's own facts, else from the event's place. Weather matters for a thing to do when its field says so, and for a place or event when its setting is outdoor only. When a fact is not known: `filters.setting` and `filters.kids` leave the item out, weather fit is neutral, and no weather or kids reason is shown.

## 3. The one Explore request and reply

**One request shape, one reply shape.** The Explore screen, the Today feeds that show a window, the web and Tilly's `find_things` all send the same request and get the same reply. So "tonight" on Explore and "tonight" from Tilly always give the same list.

The route is `GET /explore` (new, part 7). Tilly calls the same code through `find_things`, not through HTTP.

### The request

| Field | Meaning | Default | Example |
| --- | --- | --- | --- |
| `city` | The city to look in | The person's city, else Nairobi | `nairobi` |
| `window` | `now`, `today`, `tonight`, `day`, `weekend`. There is no `tomorrow`: it is `day` with tomorrow's date | `now` | `today` |
| `date` | Only with `window: day`: the city date | none | `2026-12-06` |
| `dayParts` | Narrow the window to these day parts | all in the window | `["afternoon"]` |
| `where` | `near_me` (needs location consent), `areas` (a list of area ids), `point` with a radius (only a map pick or a named place), or `city` | `city` | `{ "areas": ["karen"] }` |
| `kinds` | `place`, `event`, `activity`; any mix | all three | `["activity"]` |
| `categories` | Categories or thing-to-do kinds | none | `["outdoors"]` |
| `filters.pricePerHeadMax` | The most a head, in the city's currency | none | `1500` |
| `filters.free` | Free only | false | |
| `filters.groupSize` | How many people | none | `5` |
| `filters.kids` | Must be good with kids | false | `true` |
| `filters.minAge` | The youngest person going | none | `6` |
| `filters.setting` | `indoor`, `outdoor`, or none | none | `outdoor` |
| `filters.goodFor` (beta+1, part 8) | Must suit these occasions: up to 2 keys from doc `21`'s ten good-for tags (`date_night`, `work_drinks`, `birthdays` and the rest). An item stays only when it holds every named tag at Fact, Checked or Strong (doc `21`, part 7) | none | `["date_night"]` |
| `filters.bookable` | Can be booked or has tickets | false | |
| `for` | `me`, or `{ "plan": "<planId>" }` | `me` | |
| `limit` | How many cards | 20 (Explore), 8 (Tilly) | at most 40 |
| `cursor` | The next page | none | |
| `source` | `explore`, `today`, `web`, `tilly`, `plan` (for counts only; never changes the order) | `explore` | |

Rules:
- The request carries **no free text**. Tilly turns words into this request first. The words themselves are never stored with it (part 6).
- `near_me` without location consent falls back to `city`, and the reply says so.
- **The device's own position travels only as `near_me`.** A `point` is a place the person chose: a pin dropped on the map, or a named place. It carries `from: map_pick` or `from: named_place`, and a client never fills it from the device's position. So location consent cannot be stepped round with a point.
- **No position is stored with a request.** Before a parsed request is kept (in `agent_runs`, or as a demand signal), `near_me` is kept as the words `near_me` with no coordinates, and a `point` is replaced by the area it falls in.
- `for: plan` uses the Plan's group size and each member's hard limits, without saying whose limits they are. It never uses one person's taste, never shows a personal reason (part 4), and its reply has no `leftOut`.
- Budget and group size come from the request or the Plan. They need no consent beyond the request.
- Hard limits from the person's profile (allergy, diet, faith, age) always apply, as built, with the sensitive-profile consent that exists.

### The reply

| Field | Meaning |
| --- | --- |
| `window` | The window as worked out: `start`, `end` (with the city's offset), the time zone, and a label: "Tonight, Sat 5 Dec, 17:00 to 05:00" |
| `personalised` | True only when personalisation is on for this person and the request is `for: me` |
| `where` | What was used: "Near you", "Karen", or "All of Nairobi", and why when it fell back ("Location is off, so this is all of Nairobi") |
| `weather` | One line for the window when there is a fresh forecast, with its credit: "Dry afternoon, 24°. Weather: MET Norway" |
| `sunset` | The city's sunset time on that day |
| `cards` | The items, in order (below) |
| `leftOut` | Only with `for: me`: counts of what was left out and why, `{ "budget": 3, "hours": 2 }`, shown as "3 left out over your budget". Never sent for a Plan |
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

Never in the reply: a score, a weight, another person's name without their sharing setting, a sensitive fact as a reason, the words a person typed, a device position, a cost.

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
| `taste.saved_similar` | "You saved {n} {category, plural}" | The person saved at least 3 items of this category, and the category is not sensitive | Yes |
| `taste.been_before` | "You've been here {n} times" | At least 2 visits or plan wins here, and the venue is not sensitive | Yes |
| `taste.follows` | "You follow {venue or organiser}" | The person follows the venue or organiser, and it is not sensitive | Yes |
| `taste.matches` | "Matches your taste for {tag}" | A strong match to the person's taste tags, and the tag is not sensitive | Yes |
| `taste.asked` | "Like what you asked Tilly for" | It matches a recent parsed request of theirs | Yes |
| `friends.going` | "{n} friends are going" | At least 1 friend is going. With names: "{name} and {n} other friends are going", only when every named friend allows it | Yes |
| `friends.saved` | "{n} friends saved this" | At least 2 friends saved it | Yes |
| `distance.minutes` | "{n} minutes from you" | Location is on and travel time is known | Yes |
| `distance.area` | "In {area}" | The person picked that area | No |
| `price.under_budget` | "Under your KES {amount} a head" | The request has a budget and the item fits. The currency follows the city | No |
| `price.free` | "Free" | The item costs nothing | No |
| `group.fits` | "Takes groups of up to {n}" | The request or Plan has a group size and it fits | No |
| `kids.ok` | "Good with kids" | The request asks for kids and the item is marked good with kids | No |
| `goodfor.match` (beta+1, part 8) | "Good for {tag label}": "Good for date night", "Good for work drinks", "Good for birthdays". The label is doc `21`'s, in lower case | The request names the tag in `filters.goodFor`, and the item holds that tag at Fact, Checked or Strong (doc `21`, part 7). Never for Likely. Never on a card with a warning flag. **On a card it is the pill, not a why-line reason:** doc `21` part 4 ("The pill") rules, so the matching good-for reason is shown as the pill and is not repeated in the why-line. It stays in the "Why this?" sheet and in Tilly's wording | No |
| `fresh.checked` | "Checked {age} on the {source kind}" | Checked within 24 hours: "Checked 2 hours ago on the ticket page" | No |
| `fresh.venue` | "Confirmed by the venue {age}" | The venue confirmed it within 7 days | No |
| `buzz.label` | The buzz label that exists (`ranking.buzzText()`, `19`) | A buzz label applies | No |
| `weather.dry` | "Dry {day part}, good for outdoors" | Outdoor only (not both), weather matters, and the forecast for its day part is dry | No |
| `weather.indoors` | "Rain from {HH:MM}, and this one is indoors" | Rain is forecast in the window and the item is indoors | No |
| `new.this_week` | "New this week" | First seen in the last 7 days | No |

Ages read: "just now" (under 10 minutes), "{n} minutes ago", "{n} hours ago", "yesterday", "on {d Mon}".

### Rules

- **At most 2 reasons on a card,** one from each group, taken in the order below. A second reason from the same group shows only when no other group has one. The sheet lists every reason in the same order.
- **The night order** is used for Now, for Tonight, and for any card in the night half (from 17:00) of a picked day or the weekend. Every code has a place:
  1. Time: `time.starts_in`, `time.on_now`, `time.best_at_sunset`, `time.starts_at`, `time.open_till`, `time.open_all_day`, `time.takes`, `time.day_part`.
  2. Friends: `friends.going`, `friends.saved`.
  3. Taste: `taste.follows`, `taste.been_before`, `taste.saved_similar`, `taste.matches`, `taste.asked`.
  4. Distance: `distance.minutes`.
  5. Fit: `goodfor.match`, `group.fits`, `kids.ok`. (When the request names a good-for tag, `goodfor.match` moves up to sit right after the Time group, as doc `21` part 4 says; in the day order, right after `time.day_part`.)
  6. Price: `price.free`, `price.under_budget`.
  7. Weather: `weather.dry`, `weather.indoors`.
  8. Fresh: `fresh.venue`, `fresh.checked`.
  9. Area: `distance.area`.
  10. New: `new.this_week`.
  11. Buzz: `buzz.label`.
- **The day order** is used for Today, and for any card in the day half (before 17:00) of a picked day or the weekend. `time.day_part` comes first, then the weather group, then the night order from the top. `time.day_part` counts as the time reason.
- **Which half a card is in.** An event is in the half where it starts. A place or thing to do is in the day half when one of its morning or afternoon day parts is in the window; otherwise it is in the night half.
- **Personal reasons never name anything sensitive.** A list in settings (`app_config`, key `ranking.sensitive`, `pex32`) names the sensitive tags and categories: faith (halal, kosher, places of worship, faith events), health (clinics, recovery and sobriety, medical diets), sex and sexual orientation (LGBTQ venues and events, adult venues), ethnic or community groups, and politics. The advocate checks the first list with the consent words. `taste.matches`, `taste.saved_similar`, `taste.follows` and `taste.been_before` are never built for a tag, category, venue or organiser on that list; the next reason in the order shows instead. `friends.going` and `friends.saved` are not built for a sensitive venue or event either. A test for each of these six codes proves it (`pex34`).
- **Personal reasons** (marked "Yes") show only to that person, only with personalisation on (location for `distance.minutes`), and **never on a shared screen** such as a Plan, a shared link or a group vote.
- **A sensitive fact is never the stated reason.** A halal kitchen can show "Halal" as a fact on the card for everyone. It is never "Because you eat halal".
- Hard limits remove items silently. With `for: me`, the reply counts them in `leftOut` with neutral words ("2 left out for your diet settings"), seen only by the person. A Plan screen shows no left-out line and its reply carries no `leftOut`: in a small group a count would hint at one member's diet or age.
- **Buzz never sits beside a warning.** A card marked "Sold out", "Cancelled" or "Not re-checked yet" shows no buzz reason (`buzzAllowedWith`, built). The same goes for `goodfor.match`.
- English now. Swahili sentences come with the Swahili copy pass; codes do not change.
- A new reason needs a code, a sentence here, and a test that builds it from a row.

## 5. Tilly's tool contracts

Tilly's finder stays a **fixed pipeline with code-owned tools**, as built. The model never fetches anything itself. Page text is data. The reading step has no tools and cannot send, book or call a tool; its output must match the schema.

### Rules for every tool

- **Code calls the tools,** in a fixed order. A model may only fill the Explore request and pick which of the top results to re-check.
- **Every call is logged** in `agent_tool_calls` (tool, run, inputs without free text, outcome, cost), as built.
- **Every paid step books its cost first,** per person (`private.b28_month_reserve`) and for the company (`private.b28_budget_reserve`), as built. A tripped service means the tool returns `skipped: budget` and Tilly says so.
- **Every fetch goes through our polite reader** with our own named user agent, robots.txt honoured, the page cache, the allow-list, the refused-host list and the opt-out lists. If robots.txt or the terms cannot be read, the page is "could not be read" and is not fetched.
- **The allow-list:** `read_page` and `check_fresh` read a page only when its host is on the allow-list (below). A host that is not on it is not read.
- **Refused hosts:** Google, Meta (Facebook, Instagram, Threads, WhatsApp), TikTok and X pages are never fetched by any tool, on any hop. The full list is below. A link to one is answered with "I can't open that link. Send a screenshot instead." No log-in, no proxy, no disguised client, no CAPTCHA workaround.
- **Every result is a card with at least one source.** A card with no source is dropped before sending (test in `pex44`).
- **The intro line may only state facts that are in the answer.** These are: facts on the cards; the reply's `window` (with a holiday that moved it), `where`, `weather` and `empty`; `leftOut` when the request is `for: me`; facts that `open_knowledge` returned, with their credit; and which tools were skipped and why ("live search is not on yet", "I've used today's live searches").
- **Who writes the intro and the Plan pitches.** Until a model key exists, both are code templates filled from those facts. Once a model words them, it is given only those facts and nothing else.
- **A live find is never "Verified"** and never beats a verified item on freshness alone.
- **Takedowns:** every answer is checked again just before it is sent, as built.

**The allow-list** lives in settings (`app_config`, key `tilly.reader`, set up in `pex45`), so a person can add a host with no release. A host is on it when it is one of these:

| Kind | Hosts |
| --- | --- |
| Known ticketing, listing, news and blog hosts | The reader's lists by kind, as built, moved into settings. The reader's "social" kind is not on the allow-list |
| Stored sites | The official site of a live place, organiser or thing to do that we already store, and any host in `sources` that has not opted out |

- The refused-host list and the opt-out lists win over the allow-list.
- `check_fresh` reads only a link already stored for the item, and only when its host is still on the allow-list.
- A search result on any other host is not read and does not become a card. Its host is counted, so a person can decide whether to add it.
- **A link the person shares** (`read_shared`) is its own allowed route in the plan. It may be on any public web host that is not refused and has not opted out. One page is read; no link on it is followed.
- `open_knowledge` calls only the Wikidata and Wikivoyage APIs. `social_recent` calls only the official Meta API.

**The refused-host list.** A host is refused when it is on this list or is a subdomain of a host on it. The check runs on the first hop and on every redirect. A short link is itself a refused host, so its first hop is never made. Settings can add hosts to the list but can never remove one.

| Family | Refused hosts |
| --- | --- |
| Google | `google.com` and every Google country domain (`google.co.ke`, `google.co.uk`, `google.de`, `google.com.ng` and the rest: any host whose name before the public suffix is `google`); `goo.gl` (so also `maps.app.goo.gl`); `g.page`; `g.co`; `share.google`; `googleusercontent.com`; `youtube.com`; `youtu.be` |
| Meta | `facebook.com`, `fb.com`, `fb.me`, `fb.watch`, `m.me`, `messenger.com`, `instagram.com`, `instagr.am`, `ig.me`, `threads.net`, `threads.com`, `whatsapp.com`, `wa.me`, `fbcdn.net`, `cdninstagram.com` |
| TikTok | `tiktok.com` (so also `vm.tiktok.com` and `vt.tiktok.com`), `tiktokv.com`, `tiktokcdn.com` |
| X | `x.com`, `twitter.com`, `t.co`, `twimg.com` |

**The built reader does not yet match this part.** Today it refuses only eight hosts: `facebook.com`, `instagram.com`, `tiktok.com`, `x.com`, `twitter.com`, `threads.net`, `google.com` and `maps.google.com` (`services/agents/src/live/page-reader.ts`). It reads any other host. So a pasted `maps.app.goo.gl`, `g.page`, `google.co.ke`, `fb.me`, `instagr.am` or `t.co` link would be fetched today, and there is no allow-list. This spec changes no code. Closing the gap is work for the rows that own the reader:
- `pex45` adds the allow-list for `check_fresh` and `read_page`.
- `pex47` adds the full refused-host list before `read_shared` goes live. Its test sends one link from each family (a Google country domain, a Google short link, and a Meta, a TikTok and an X short link) and a fetch spy shows no call.
- `pex82` repeats that test on search results before live search is switched on.
- `pex39` keeps one test that tries every host on the list.

### The order in one Ask

1. **Understand.** Rules (now) or a model (once a key exists) turn the words into an Explore request. One clarifying question only when the window or city cannot be known.
2. **`read_shared`**, if the person sent a link, screenshot or poster.
3. **`find_things`** with the request.
4. **`check_fresh`** on up to 4 of the top results.
5. **`open_knowledge`**, when the request is about a sight or the store has fewer than 3 good results for a well-known place.
6. **`social_recent`**, when the request names a business account we hold (after Meta approval).
7. **`web_search` + `read_page`**, when there are still fewer than 3 good results and the person has live Asks left.
8. **`queue_find`** for every live find.
9. **Answer:** at most 8 cards, 3 good ones preferred, with the one-line intro.

### `find_things` (`pex44`)

| | |
| --- | --- |
| Does | The one Explore request. Returns places, events and things to do |
| Input | The Explore request (part 3), with `source: tilly`, `limit` at most 8, and `for` set to `me` or the Plan |
| Output | The Explore reply (part 3): cards with sources, trust, flags, buzz and reasons |
| Cost | None (our own database). Counts as one Ask |
| Time | Under 3 seconds |
| Never | Takes free text; returns a card with no source; shows a personal reason in a Plan |
| Fails | Returns `empty` with the closest things; Tilly says "I couldn't find …" and gives them |

### `check_fresh` (`pex45`)

| | |
| --- | --- |
| Does | Re-reads the stored source pages of up to 4 results, live |
| Input | Up to 4 `{ kind, id }` from `find_things` |
| Reads | Only links already stored for that item (`event_sources`, `place_sources`, `discovery_item_sources`, the activity's sources). Never a new link |
| Output | For each item: `still_on`, `changed` (with the fields that changed), `sold_out`, `ended`, `not_found`, or `could_not_read`; and the new check time |
| Writes | One row per page in `discovery_rechecks`, as the discovery re-checks do. A change goes through the normal change rules (`16`) |
| Cost | Counts against the `pages` service; at most 4 pages per Ask; page cache 6 hours |
| Time | Under 8 seconds; slower pages are skipped and the card keeps its old check time |
| Never | Fetches a refused host or a host that is not on the allow-list; follows a link off the stored page |

### `open_knowledge` (`pex46`)

| | |
| --- | --- |
| Does | Facts about well-known sights and areas from open sources |
| Input | A place or area name, or a Wikidata id, and the city |
| Reads | Wikidata and Wikivoyage through their public APIs (we identify ourselves, stay inside their published limits); OpenStreetMap from our own stored copy (`pex21`), not the live map servers |
| Output | Facts only: what it is, opening hours where mapped, fees where stated, the official site link, each with its source and licence credit (Wikidata CC0; Wikivoyage CC BY-SA, facts only, no copied text; OpenStreetMap ODbL "© OpenStreetMap contributors") |
| Writes | A cached answer for 30 days. A new sight goes to `queue_find` |
| Cost | $0 |
| Never | Copies article text; treats a Wikivoyage listing as Verified |

### `read_shared` (`pex47`)

| | |
| --- | --- |
| Does | Reads what the person shared: a link, a screenshot or a poster |
| Input | One link, or one uploaded image (through the upload links that exist) |
| Link | Read by our polite reader: schema.org markup first, then the page text as data. Any public web host that is not refused and has not opted out. A refused host is not fetched (see above) |
| Image | Read by a vision model, only once a model key exists. Until then: "I can't read images yet." Tilly then answers from what we know |
| Output | One candidate place, event or thing to do, as `Unconfirmed`, with the person's share as its source ("Shared by you") |
| Writes | The candidate through `queue_find`. The image is deleted after reading, as voice notes are |
| Cost | One page, or one vision call within the person's $0.50 month |
| Never | Stores faces, names or phone numbers from the image; shows the candidate to anyone else before it passes the queue |

### `social_recent` (`pex50`)

| | |
| --- | --- |
| Does | Recent posts of **named business accounts** (venues, promoters) |
| Input | Up to 3 business account handles from our curated list, matched to the request |
| Reads | Our stored copy, filled only through the official Instagram API (Business Discovery) after Meta App Review. A refresh of up to 3 accounts per Ask through that API |
| Output | Facts only (a date, a time, a price, the venue) and the link to each post, with its post time. Never the caption, never the image |
| Writes | Facts to `queue_find` as `Found` |
| Cost | Counts against the `social` service |
| Stage | Off until Meta approval. Until then it returns `skipped: not_enabled` |
| Never | Reads a personal account, Stories or anything logged in; fetches the Instagram page itself |

### `web_search` + `read_page` (built; live in `pex82`)

| | |
| --- | --- |
| Does | Searches the live web, then reads the best 2 to 4 pages |
| Search | Brave Search API, as built |
| Read | Our own polite reader, as built (`TILLY_READER=own`) |
| Limit | 5 live Asks a day per person (founder decision 18); 4 pages per Ask; 15 seconds |
| Output | Candidates as `Found` or `Unconfirmed`, each with its page link and read time |
| Never | Reads a refused host, or a host that is not on the allow-list (search results on those hosts are dropped before reading) |

### `queue_find` (built)

Sends every live find to the verification queue with its source, fields and confidence. A find from `read_shared` is marked as shared by a person. A request we could not answer becomes a demand signal (parsed request only).

### What a person notices, by stage

| Stage | Tilly can |
| --- | --- |
| Now (no keys) | Understand "something to do Saturday afternoon with kids, outdoors, under 1,500" by rules, in English, Swahili and Sheng; answer from the store with `find_things`; re-check the top results with `check_fresh`; add open facts with `open_knowledge`; read a link you paste |
| After Meta approval | Add what named venues and promoters posted (`social_recent`) |
| After the search key and a model | Search the live web and read pages, 5 times a day per person; read screenshots and posters |

## 6. The consent map

One row for each personal signal in the plan's personalisation section (3h), and one more that this spec adds: what you have already been shown, which novelty needs. "Consent" names the type in `consents` that must be granted.

| Signal | Where it is kept | Used for | Consent | When consent is off | On account deletion | Row |
| --- | --- | --- | --- | --- | --- | --- |
| Onboarding taste | `taste_profiles` (built) | Taste score; `taste.matches` | Personalisation | Taste weighs 0; no taste reason | Deleted (built) | Built |
| Saves, Takes, plan wins, RSVPs, hides, "not for me" | Their own tables; learned scores in `ranking.affinity`; hides in `item_hides` | Taste score; `taste.saved_similar`, `taste.been_before`. Hides always remove the item | Personalisation | Affinity is not read and not worked out; a withdrawal deletes the person's affinity rows. No taste reason. **Hides still apply**: they are the person's own choice, not a learned signal | Affinity and hides deleted (test) | `pex32` |
| Venues and organisers you follow or keep going to | `place_follows`; visits and plan wins; `ranking.affinity` | Taste score; `taste.follows`, `taste.been_before` | Personalisation | Not read, and no affinity is worked out from it; no reason. The follow itself stays (it is a choice) | Deleted (test) | `pex32` |
| Friends going or saving | RSVPs, plan members and saves of people you follow (built tables) | Friends score; `friends.going`, `friends.saved` | Personalisation, **and** each friend's own sharing setting | Friends weigh 0; no friends reason. A friend who does not share is never counted, even as a number | Your rows leave every friend's counts | `pex32` |
| What you asked Tilly (the parsed request only, never the words) | The parsed request in `agent_runs` (built), with no position in it (part 3). The words in `ask_texts` are never read for this | Taste score; `taste.asked` | Personalisation | Not read, and no affinity is worked out from it; no reason | Learned scores deleted (test); `agent_runs` as built | `pex32` |
| Distance from you | Not stored: the position is used for the one request and dropped. It is stripped from the parsed request before that is kept (part 3) | Travel score; `distance.minutes`; `where: near_me` | Location | `near_me` falls back to the city; travel is from the chosen area, or neutral for the whole city | Nothing kept | Built |
| What you have already been shown (added by this spec) | `ranking.item_seen` (new): person, item, when last shown; kept 30 days | Novelty score ("not yet shown to you"). It has no reason sentence | Personalisation | Not written and not read; novelty uses only "new this week". A withdrawal deletes the person's rows | Deleted (test) | `pex32` |
| Budget, group size | Only in the request, or in the Plan | Price fit, group fit; `price.under_budget`, `group.fits` | None beyond the request | Not applicable: used only when the person or Plan gives them | Nothing kept beyond the Plan | Built |

### Rules

- **The consent record is the single switch** (`pex31`). The latest `personalisation` row in `consents` decides. Saying no, or withdrawing, turns every personal signal off **in the same request**, and the order falls back to the non-personal one. `taste_profiles.personalisation` becomes a copy of the consent, kept in step by the database, and is no longer read by ranking.
- **One switch, clearer words** (D7). The words name the new signals: saves, plans, RSVPs, friends going, what you asked Tilly. The advocate checks the words (decisions 12 and 21). `pex32` is built and tested first; it goes live only after the words are approved, under a new `wording_version`.
- **Off means not processed, not only not shown.** With personalisation off, the re-learn job skips the person and nothing is written to `ranking.affinity` or `ranking.item_seen` for them. A withdrawal deletes their rows in both tables in the same request. Their saves, Takes, RSVPs, follows and hides stay: those are the person's own records. If they say yes again, affinity is learned afresh from those records. Tests prove the skip and the delete (`pex32`).
- **Nothing sensitive is inferred.** Health, faith and other sensitive matters come only from what a person typed into their own profile, under the sensitive-profile consent that exists. They act only as hard limits, never as a reason or a taste score.
- **Affinity never learns a sensitive target.** The re-learn job writes no row for a tag or category on the sensitive list (part 4), and none for a place or organiser whose main category is on it. Saving a halal restaurant or a church event teaches the taste score nothing about faith. A test proves it (`pex32`).
- **Personal reasons stay personal.** Never on a Plan, a shared link or a vote.
- **Deleting an account deletes the learned taste and affinity rows,** with hides and place follows. A test proves it (`pex32`).
- **Signed-out visitors** get the non-personal order only.

## 7. Every table and route that changes

### Migration timestamps

The plan of record (`plan/EXPLORE-AND-TILLY-PLAN-2026-12-03.md`) names six migration files in its queue rows. The plan wins: row owners use those six names as written. The rows whose migration the plan does not name get the timestamps below. Settled on 3 Dec 2026.
- every one is after the newest migration on `main` today (`20261205130000`), and none is used by a built migration;
- the plan's six sit on 6 and 7 Dec 2026, ten minutes apart, numbered `pex_01` to `pex_06`;
- the plan also keeps `20261206123000_pex_buzz_grant.sql` for `pex15`, used only if the role lacks the grant;
- the consent switch (`pex31`) sorts between the Explore function and affinity, because the affinity migration deletes rows when consent is withdrawn and so needs the switch first;
- the other added files come after the plan's last one, ten minutes apart;
- a row that needs a second migration adds 1 to the seconds of its first.

| Row | Migration | Named by | What it adds or changes |
| --- | --- | --- | --- |
| `pex20` | `20261206120000_pex_01_activities.sql` | Plan | Things to do (below) |
| `pex24` | `20261206121000_pex_02_dayparts.sql` | Plan | Day parts on places, events and things to do; `setting` and `kids` on events |
| `pex25` | `20261206122000_pex_03_city_settings.sql` | Plan | Weekend rule and holidays per city |
| `pex30` | `20261207120000_pex_04_explore.sql` | Plan | The Explore function, the shared window function and their settings |
| `pex31` | `20261207120500_pex_07_consent_switch.sql` | This spec | The consent record as the single switch |
| `pex32` | `20261207121000_pex_05_affinity.sql` | Plan | Learned affinity, seen history, hides, place follows, the sensitive list, and the delete on withdrawal |
| `pex33` | `20261207122000_pex_06_city_context.sql` | Plan | Weather by hour and sunset per city |
| `pex45` | `20261207123000_pex_08_item_rechecks.sql` | This spec | Live re-checks of any item; the reader's allow-list setting |
| `pex46` | `20261207124000_pex_09_knowledge_facts.sql` | This spec | Cached open-knowledge facts |
| `pex50` | `20261207125000_pex_10_social_posts.sql` | This spec | The stored copy of business accounts' posts |

Rows with no migration: `pex34` (reasons are code), `pex47` (uses the upload links and queue that exist), `pex05`, `pex21`, `pex23` (they fill `activities` and places; no new tables), `pex40` to `pex42` (screens).

### Tables

| Table | Change | Row |
| --- | --- | --- |
| `activities` | **New.** One row per thing to do, with the fields in part 1, city, area, point, state, check time and confidence. Public can read live rows; only the service writes | `pex20` |
| `activity_field_values` | **New.** The source of each field, as `place_field_values` | `pex20` |
| `activity_sources` | **New.** Links each thing to do to its rows in `sources`, with the page link and check time | `pex20` |
| `ranking.activity_docs` | **New.** The search document for each thing to do, as `ranking.place_docs` | `pex20` |
| `saves` | **Changed.** Adds `activity_id`, beside `place_id`, `event_id` and `collection_id` | `pex20` |
| `purge_runs` trigger | **Changed.** A purge of a source deletes its facts from every activity table in the same transaction (see "Takedown and purge" below). Later rows add their own tables to it | `pex20`, then `pex45`, `pex46`, `pex50` |
| `wh_export.activities` | **New** warehouse view: no links to people, facts only | `pex20` |
| `places`, `events`, `activities` | **Changed.** Add `day_parts` (a list) and, for places and things to do, `day_parts_week` (a list per weekday). Worked out by `private.day_parts_from_hours()` on change and each night | `pex24` |
| `events` | **Changed.** Adds `setting` (`indoor`, `outdoor`, `both`, or not known) and `kids` (yes, no, or not known), each with its source (part 2) | `pex24` |
| `app_config` `explore.time` | **New** setting: day-part bounds, the city day start (05:00), window rules, event default length | `pex24` |
| `cities` | **Changed.** Adds `weekend` (the weekend days and start time). Time zone and currency already exist | `pex25` |
| `city_holidays` | **New.** One row per city and public holiday, from the city calendar the warehouse holds | `pex25` |
| `consents` | **Unchanged table.** Adds `private.personalisation_on(user)`, which reads the latest row. Ranking reads only this | `pex31` |
| `taste_profiles` | **Changed.** `personalisation` becomes a copy kept in step with the consent by a trigger | `pex31` |
| `ranking.affinity` | **New.** One row per person and target (category, tag, place, organiser, area), with a score and when it was worked out. Never a sensitive target (part 6). Only the service reads and writes it; the person reads their own rows through the data export. Deleted with the person, and when they withdraw personalisation | `pex32` |
| `ranking.item_seen` | **New.** One row per person and item shown to them, with when; kept 30 days. Written only with personalisation on. Only the service reads and writes it; the person reads their own rows through the data export. Deleted with the person, and when they withdraw personalisation | `pex32` |
| `item_hides` | **New.** "Not for me" and hides: person, kind, item, when. Only the owner reads and writes their own rows. Deleted with the person | `pex32` |
| `place_follows` | **New.** A person follows a venue. Organisers join once promoter accounts exist (`09`, J3). Only the owner reads and writes their own rows. Deleted with the person | `pex32` |
| `app_config` `ranking.affinity` | **New** setting: signal weights and decay | `pex32` |
| `app_config` `ranking.sensitive` | **New** setting: the sensitive tags and categories that affinity never learns and personal reasons never name (parts 4 and 6) | `pex32` |
| `city_weather_hours` | **New.** One row per city and hour: rain chance and amount, temperature, symbol, fetched time, expiry, credit | `pex33` |
| `city_daylight` | **New.** One row per city and date: sunrise and sunset, worked out in code | `pex33` |
| `ranking.window()` | **New** function: turns a window, a date and now into a start and end in city time. Used by Explore, the feeds and Tilly | `pex30` |
| `ranking.explore()` | **New** function: the Explore request in, the ordered items with their reason facts out | `pex30` |
| `ranking.feed()` | **Changed.** Uses `ranking.window()`, so "tonight" means the same everywhere (G4) | `pex30` |
| `app_config` `ranking.explore` | **New** setting: weights per window, mix rule, Now travel limit, and the travel estimate (detour factor and speed per city) | `pex30` |
| `item_rechecks` | **New**, append-only for the app: one row per live re-check of any place, event or thing to do (kind, id, link, status, what changed, when). Only the purge path may delete from it. `discovery_rechecks` stays for discovery items | `pex45` |
| `app_config` `tilly.reader` | **New** setting: the reader's allow-list by kind, and hosts added to the refused-host list (part 5) | `pex45` |
| `knowledge_facts` | **New.** Cached facts from Wikidata and Wikivoyage: entity, fact, source link, licence, fetched time; kept 30 days. Purged with its source | `pex46` |
| `social_accounts` | **New.** The curated list of business accounts we may read through the official API, with the venue or organiser each belongs to | `pex50` |
| `social_posts` | **New.** Per post: account, link, post time, the facts read from it. **No caption, no image.** Purged with its source | `pex50` |

**Takedown and purge cover every new table.** The 24-hour clock and the tools are the built ones. A removed source cannot write back, as built.

| Table | What a purge of a source, or a removal by domain, does |
| --- | --- |
| `activity_field_values` | Deletes the values that came from that source |
| `activity_sources` | Deletes the links to that source |
| `activities` | A thing to do left with no source is hidden at once (a card with no source is never shown) and goes to a person. A removed item is set to `removed` |
| `ranking.activity_docs` | Rebuilt without the removed facts, or deleted when the thing to do is hidden or removed |
| `item_rechecks` | Deletes the rows whose link belongs to that source or domain. The purge path is the one exception to append-only |
| `knowledge_facts` | Deletes the cached facts from that source |
| `social_posts`, `social_accounts` | Deletes the account's posts; the account leaves the curated list |
| `item_hides`, `ranking.affinity`, `ranking.item_seen` | Rows that point at a removed item are deleted with it. `saves` of a removed thing to do follow the built rule for a removed place |

- **Removal by item** covers a thing to do, as it covers a place or an event.
- **Removal by venue** removes the place and every thing to do linked to that place, with their rows in the tables above.
- `pex20` writes the purge path for the activity tables. `pex45`, `pex46`, `pex50` and `pex32` each add their own tables to the same path in their own migration.
- `pex39` tests each row of this table: after a purge, no fact, link or changed value from the removed source is left in any of them.

### Routes

| Route | Change | Who | Row |
| --- | --- | --- | --- |
| `GET /explore` | **New.** The Explore request in, the Explore reply out (part 3) | Anyone; personal parts for members with consent | `pex35` |
| `GET /activities/:activityId` | **New.** A thing-to-do page: facts, sources, day parts, booking, the place it belongs to | Anyone | `pex20` |
| `GET /me/hides` | **New.** What you marked "Not for me", to undo | Members | `pex32` |
| `PUT /me/hides` | **New.** "Not for me" on a place, event or thing to do | Members | `pex32` |
| `DELETE /me/hides/:hideId` | **New.** Undo | Members | `pex32` |
| `POST /places/:placeId/follow` | **New.** Follow a venue | Members | `pex32` |
| `DELETE /places/:placeId/follow` | **New.** Unfollow | Members | `pex32` |
| `PUT /me/saves` | **Changed.** Accepts `activityId` | Members | `pex20` |
| `GET /me/saves` | **Changed.** Returns saved things to do | Members | `pex20` |
| `GET /search` | **Changed.** Includes things to do | Anyone | `pex20` |
| `GET /places/:placeId` | **Changed.** Shows the place's things to do and day parts | Anyone | `pex20`, `pex24` |
| `GET /events/:eventId` | **Changed.** Shows day parts | Anyone | `pex24` |
| `GET /feeds/:feed` | **Changed.** Windows from `ranking.window()` | Anyone | `pex30` |
| `POST /me/consents` | **Changed.** A no to personalisation turns every personal signal off in the same request, and deletes the person's affinity and seen-history rows (the delete is added in `pex32`) | Members | `pex31`, `pex32` |
| `POST /ask` | **Changed.** The `understood` event carries the Explore request; `options` cards are Explore cards, with things to do and reasons | Anyone | `pex44` |
| `POST /plans/:planId/tilly-picks` | **Changed.** Picks come from `find_things` with `for: plan`; no personal reasons and no `leftOut` | Plan members | `pex44` |
| `POST /me/account-deletion` | **Changed.** Also deletes affinity, seen history, hides and place follows (test) | Members | `pex32` |
| `GET /me/data-export` | **Changed.** Includes affinity, seen history, hides and place follows | Members | `pex32` |

### Jobs

| Job | When | Row |
| --- | --- | --- |
| Work out day parts for the week ahead | Each night, 03:00 city time | `pex24` |
| Fetch the MET Norway forecast per city, obeying its Expires header | About hourly | `pex33` |
| Work out sunrise and sunset for the next 14 days | Each night | `pex33` |
| Re-learn affinity | Each night, and within 5 minutes of a save, Take, RSVP or hide. Skips anyone with personalisation off. Never learns a sensitive target | `pex32` |
| Delete seen history older than 30 days | Each night | `pex32` |
| Re-check things to do older than 90 days | Each night, a share at a time | `pex20` |

**No route, job, collector or look-up session in this spec fetches a Google page, an Instagram page, a Facebook page, a TikTok page or an X page,** or any other host on the refused-host list (part 5). Social facts come only through the official API into `social_posts` (`pex50`).

## 8. Good-for occasions (beta+1)

> Q8 taken as (b) by the plan's default, 4 Dec; Nilay may override, in which case this section is dropped. (Dropping it also removes the two rows marked "beta+1" in parts 3 and 4, the note on `goodfor.match` in the night order, and Ask 11.)

Written 4 Dec 2026 for UI row `pui31` (`design/PLANSY-UI-EXPLORE-2026-12-03.md`, Q8 and screen line E4). Spec only: no code.

**What a person gets.** Tap **Dates**, **After work** or **Birthdays** on Explore, or ask Tilly for "date night tonight in Kilimani". You see only places that real evidence says suit that night. Each card says so in four words: "Good for date night". Tap "Why this?" and tap that line to see the evidence behind it.

**This spec does not make a second tag set.** The tags, their ids, their evidence and their levels (Fact, Checked, Strong, Likely) are doc `21`'s (`docs/product/21-trending-and-good-for.md`, parts 5 to 7). This part only says how Explore uses them. Where a word below is doc `21`'s, it is used as doc `21` writes it.

### When it switches on

- **The four chips that exist do not change.** Kids, Groups, Outdoors and On a budget stay on `filters.kids`, `filters.groupSize`, `filters.setting` and `filters.pricePerHeadMax`. Nothing in parts 1 to 7 changes for them.
- **The occasion chips are beta+1: switched on after the first Explore is live.** The switch is the on/off of each tag's row in doc `21`'s `good_for_tags`. While a tag is off, `filters.goodFor` ignores it and no `goodfor.match` is built for it. Tilly's intro does not claim a filter ran when it did not (part 5: the intro states only facts that are in the answer).

### The tag set, by chip

| Chip (UI plan) | Doc `21` key | `tags.slug` | Doc `21` label | In doc `21`? |
| --- | --- | --- | --- | --- |
| Dates | `date_night` | `good-for-dates` | Date night | Yes. The slug exists in `tags` today |
| After work | `work_drinks` | `work-drinks` | Work drinks | Yes. A new tag, added by `pbp41` |
| Birthdays | `birthdays` | `birthdays` | Birthdays | Yes. A new tag, added by `pbp41` |
| Sundowners | none | none | none | **No.** Doc `21` has no sundowner tag, and this spec does not add one. The chip waits for Nilay's answer (Open points below) |

### Where each tag comes from

This is doc `21` part 5 (the tag map) and part 6 (the evidence families), read for these three tags. Every source is our own data or an allowed source; nothing here fetches a refused host.

| Tag | Take picks (family 1) | What groups did (family 3) | A hard fact (family 4) | Events | Things to do |
| --- | --- | --- | --- | --- | --- |
| `date_night` | Takes tagged `good-for-dates` | Plans with `plans.occasion = 'date'` and 2 people "in" | None | The venue's level, at half weight | No source |
| `work_drinks` | Takes tagged `work-drinks`; `after-work` counts at half weight | Plans with `plans.occasion = 'team_outing'` | None | The venue's level, at half weight | No source |
| `birthdays` | Takes tagged `birthdays` | Plans with `plans.occasion = 'birthday'` | None | The venue's level, at half weight | No source |

- All three can also take evidence from the other families as doc `21` part 6 sets them: Take text read by rules (family 2), our team's check (family 6, once it runs), and cleared city guides (family 8). Official-API posts (family 7) and licensed review text (family 9) are off in doc `21`.
- **A venue never lifts its own tag** (doc `21`, the family 4 rule): a claimed venue's own claim shows as "The venue says" and never matches a filter.
- **No Google-derived text or rating is ever evidence** (doc `21`, part 6, "Never").
- **Which kinds can match.** Places: yes. Events: only through the venue's level at half weight, which doc `21`'s example G3 shows is often not enough. Things to do: none of the three has a source in doc `21`, so no thing to do holds them today. Doc `21` would have to add one first.
- **None of the tags is sensitive** (doc `21`, part 5: none is on `ranking.sensitive`). No hard limit is traded for a good-for level.

### How `filters.goodFor` works

- **Keys.** Up to 2 keys from doc `21`'s ten (part 5). An unknown key makes the request invalid, as for any other field.
- **Two keys mean both.** An item stays only when it holds every named tag at Fact, Checked or Strong.
- **Likely is not enough.** A Likely item stays out unless the request also sets `filters.includeLikely` (doc `21`, part 7). Even then it gets no `goodfor.match`: doc `21` words it "May suit" (`goodfor.may_suit`), and only on the item's page and in Tilly's wording.
- **Order of work.** Hard limits remove items first. `filters.goodFor` then keeps the rest that qualify. A good-for level never brings back an item a hard limit removed (doc `21`, part 7).
- **It is a filter, not a hard limit.** What it removes is not counted in `leftOut` and is never named in a Plan.
- **Windows, `where` and the other filters are unchanged.** `filters.goodFor` never changes a window.
- **Consent.** None beyond the request. The key is a tag name with no person in it. It is kept in the parsed request like any other filter (part 3: no free text, no position).
- **Plans.** `goodfor.match` is not personal, so it may show on a Plan's picks.

### What the reason says

`goodfor.match` is in part 4. Its sentence is built in code from the item's tag and level, never by a model. It sits in the Fit group, and moves up to just after the Time group when the request names the tag. Doc `21` calls the same reason `goodfor.tag` (Open points).

Tapping the reason opens doc `21`'s "Why good for…" sheet, with its `gfe.*` lines, its source links and its **Not right** button. This part adds nothing to that sheet.

### Tilly

Tilly turns "date night", "birthday" and "after work" into keys by rules and sends the same Explore request (doc `21`, `pbp66`). She says "good for" only for Fact, Checked or Strong, and "may suit" for Likely (doc `21`, `pbp67`).

### What changes in the build

- **No new table and no migration here.** The tags, evidence and levels are doc `21`'s (`pbp41`, `pbp46`, `pbp49`).
- **Server (`pui32`).** Explore reads the field and builds the reason. Tests: a request with `filters.goodFor: ["date_night"]` returns only items that hold the tag; `goodfor.match` is built from a row (part 4: a new reason needs a test); it is never built for a Likely item, a warned card or an off tag.
- **Chips (`pui33`).** The chip row sets `filters.goodFor`.

## Eleven worked Asks

Each Ask shows the request, the reply and the reasons. Venue names in quotes ("Sky Deck") are made up. Public sights are named, but their prices, hours and times here are illustrations, not checked facts. The people are made up. Dates are December 2026: Thursday 3, Friday 4, Saturday 5.

### Ask 1: a Saturday afternoon outdoors with kids

- **Who and when:** a member, personalisation on, location on, Thursday 3 Dec, 10:05.
- **Words:** "something to do Saturday afternoon with kids, outdoors, under 1,500"
- **Request:** `window: day`, `date: 2026-12-05`, `dayParts: [afternoon]`, `kinds: [activity, place]`, `where: near_me`, `filters: { kids: true, setting: outdoor, pricePerHeadMax: 1500 }`, `for: me`.
- **Tools:** read by rules; `find_things`; `check_fresh` on the top 3.
- **Reply:** "Saturday afternoon looks dry. Three outdoor things good with kids, all under KES 1,500 a head." Cards: Karura Forest walk; Nairobi Arboretum picnic; Giraffe Centre visit. Weather line: "Dry afternoon, 25°. Weather: MET Norway". `leftOut: { budget: 2 }`: "2 left out over your budget".
- **Reasons:**
  - Karura Forest walk: "Good for a Saturday afternoon" · "Dry afternoon, good for outdoors". In the sheet also: "18 minutes from you", "Good with kids", "Under your KES 1,500 a head", "Checked just now on the operator's page".
  - Nairobi Arboretum picnic: "Good for a Saturday afternoon" · "Dry afternoon, good for outdoors". In the sheet also: "12 minutes from you".
  - Giraffe Centre visit: "Good for a Saturday afternoon" · "You saved 3 wildlife places". It is marked both indoor and outdoor, so it passes the outdoor filter but gets no weather reason.
- A day window, so the day order applies: the day-part reason, then weather, then the rest.

### Ask 2: what's on now, near me

- **Who and when:** a member, personalisation on, location on, Friday 4 Dec, 21:10.
- **Words:** "what's on now near me"
- **Request:** `window: now`, `where: near_me`, all kinds, `for: me`.
- **Tools:** `find_things`; `check_fresh` on the event.
- **Reply:** "Three things on or open near you right now." Cards: an Afrobeats night at "Club Ngoma" (event); "Sky Deck" rooftop bar (place); karaoke at "Mic Room" (thing to do).
- **Reasons:**
  - Afrobeats night: "Starts in 50 minutes" · "2 friends are going". In the sheet also: "Checked 1 hour ago on the ticket page".
  - "Sky Deck": "Open till 02:00" · "9 minutes from you".
  - Karaoke at "Mic Room": "Open till 01:00" · "14 minutes from you".

### Ask 3: tonight in Westlands, four of us, under 2,000

- **Who and when:** a member, personalisation on, location off, Friday 4 Dec, 16:30.
- **Words:** "tonight in westlands, 4 of us, under 2k"
- **Request:** `window: tonight`, `where: { areas: [westlands] }`, all kinds, `filters: { groupSize: 4, pricePerHeadMax: 2000 }`, `for: me`.
- **Tools:** `find_things`; `check_fresh` on the top 4.
- **Reply:** "Tonight in Westlands for 4, under KES 2,000 a head. Events first." Cards in order: a comedy night (event, 20:00); a live band night (event, 21:30); "Mama Grill" (place); bowling at "Strike Lanes" (thing to do). The window label reads "Tonight, Fri 4 Dec, 17:00 to 05:00".
- **Reasons:**
  - Comedy night: "Starts at 20:00" · "Under your KES 2,000 a head".
  - Live band night: "Starts at 21:30" · "Under your KES 2,000 a head". In the sheet also: "Selling fast · Mookh" (the buzz label, last in the order).
  - "Mama Grill": "Open till 23:00" · "You've been here 3 times".
  - Bowling: "Open till 00:00" · "Takes groups of up to 8".
- Location is off, so there is no "minutes from you" reason; travel is estimated from the centre of Westlands. "In Westlands" is in every sheet, low in the order.

### Ask 4: a long holiday weekend, in Swahili

- **Who and when:** a member, personalisation on, Monday 21 Dec, 12:00.
- **Words:** "tuende wapi weekend hii, kitu ya nje" ("where shall we go this weekend, something outside")
- **Request:** `window: weekend`, `filters: { setting: outdoor }`, all kinds, `where: city`, `for: me`.
- **Tools:** read by rules (Swahili); `find_things`.
- **Reply:** "Friday is Christmas, so your weekend starts Thursday evening. Here's a mix for outside." The window label reads "This weekend, Thu 24 Dec 17:00 to Mon 28 Dec 05:00". Cards across kinds and areas: a Christmas Eve outdoor carols event (event, Thursday 19:00); Nairobi National Park game drive (thing to do); Ngong Hills hike (thing to do); a garden brunch at "Bustani" (place, Sunday).
- **Reasons:**
  - Carols event: "Starts at 19:00" · "Dry evening, good for outdoors". In the sheet also: "New this week". It starts in the night half, so the night order applies.
  - Game drive: "Good for a Saturday morning" · "Dry morning, good for outdoors".
  - Ngong Hills hike: "Good for a Sunday morning" · "Dry morning, good for outdoors".
  - "Bustani": "Good for a Sunday morning" · "Matches your taste for brunch". In the sheet also: "Open till 16:00". It has indoor and garden tables, so it passes the outdoor filter but gets no weather reason.
- The intro names the holiday because it moved the window; that is a fact from the reply's `window`.
- Holidays come from `city_holidays`; the 26th (Boxing Day) is already inside the weekend.

### Ask 5: a museum tomorrow morning, and what it is

- **Who and when:** a signed-out visitor on the web, Thursday 3 Dec, 20:00.
- **Words:** "museum tomorrow morning? what's the national museum about"
- **Request:** "tomorrow" is not a window, so Tilly sends `window: day`, `date: 2026-12-04`, `dayParts: [morning]`, `kinds: [activity, place]`, `categories: [sights_and_culture]`, `where: city`, `for: me` (not personal: signed out).
- **Tools:** `find_things`; `open_knowledge` for "Nairobi National Museum".
- **Reply:** "Two museums open Friday morning. The Nairobi National Museum covers Kenya's history, culture and nature (Wikidata)." Cards: Nairobi National Museum; the Karen Blixen Museum. The fact line credits Wikidata and links the museum's own site.
- **Reasons:**
  - Nairobi National Museum: "Good for a Friday morning" · "Open till 17:30".
  - Karen Blixen Museum: "Good for a Friday morning" · "Open till 18:00". Its card also shows the flag "Hours may be out of date" (hours older than 30 days).
- Signed out, so no personal reasons and no distance. No other group has a reason, so a second time reason shows.
- The line about the museum is a fact from `open_knowledge`, with its credit, which the intro may state.

### Ask 6: "today" after 17:00

- **Who and when:** a member, personalisation on, location on, Thursday 3 Dec, 18:05.
- **Words:** "anything to do today?"
- **Request:** Tilly reads `window: today`; the window rules say today's daytime is over, so it sends `window: tonight`, all kinds, `where: near_me`, `for: me`.
- **Tools:** `find_things`.
- **Reply:** "Today's daytime is over, so here's tonight." Cards: a sundowner at "Sky Deck" rooftop (thing to do, best at sunset); a jazz night (event, 20:00); an escape room at "Locked In" (thing to do).
- **Reasons:**
  - Sundowner at "Sky Deck": "Best at sunset, 18:38 today" · "11 minutes from you".
  - Jazz night: "Starts at 20:00" · "Matches your taste for jazz".
  - Escape room: "Open till 22:00" · "12 minutes from you".

### Ask 7: personalisation switched off

- **Who and when:** a member who withdrew personalisation on 1 Dec, location on, Friday 4 Dec, 19:30. They had saved 5 rooftop bars.
- **Words:** "rooftop bars tonight"
- **Request:** `window: tonight`, `kinds: [place]`, `categories: [rooftop_bar]`, `where: near_me`, `for: me`.
- **Tools:** `find_things`.
- **Reply:** `personalised: false`. The order is the non-personal one. Cards: "Sky Deck"; "Level 9"; "Cloud Lounge".
- **Reasons:**
  - "Sky Deck": "Open till 02:00" · "9 minutes from you" (location consent is separate and still on).
  - "Level 9": "Open till 01:00" · "13 minutes from you". In the sheet also: "Checked 3 hours ago on the venue page".
  - "Cloud Lounge": "Open till 00:00" · "16 minutes from you". In the sheet also: "New this week".
- Never shown: "You saved 5 rooftop bars", any friends reason, any taste reason. The withdrawal took effect in the request that recorded it. That request also deleted their affinity and seen-history rows, and the re-learn job has skipped them since. Novelty here is only "new this week".

### Ask 8: Tilly's picks for a Plan

- **Who and when:** a Plan of 6 for Saturday evening; one member has a nut allergy in their sensitive profile; one is 17. Saturday 5 Dec, asked Thursday 3 Dec, 13:00.
- **Words:** (the "Tilly's picks" button on the Plan)
- **Request:** `window: day`, `date: 2026-12-05`, `dayParts: [evening]`, all kinds, `where: city`, `filters: { groupSize: 6 }`, `for: { plan: <planId> }`.
- **Tools:** `find_things`, through the pitch rules (at most 3 picks).
- **Reply:** three pitches by Tilly: a go-karting session at "Kart Arena" (thing to do); a nyama choma place, "Choma Yard" (place); a family-friendly open-air film night (event, 19:30, marked outdoor). The reply has no `leftOut`, and the Plan screen shows no left-out line.
- **Reasons:**
  - Go-karting: "Open till 22:00" · "Takes groups of up to 12".
  - "Choma Yard": "Open till 23:00" · "Checked 5 hours ago on the venue page".
  - Film night: "Starts at 19:30" · "Dry evening, good for outdoors".
- No personal reason on any pitch. The 18+ club nights and the places that cannot serve a nut-free meal were removed without saying whose limit it was, and without a count. The pitches are code templates until a model key exists.

### Ask 9: a link to an Instagram post

- **Who and when:** a member, Thursday 3 Dec, 15:00. No model key yet.
- **Words:** "is this on saturday?" plus a link to an Instagram post by a venue.
- **Request:** `read_shared` gets the link. Instagram is a refused host, so it is not fetched. Tilly then sends `window: day`, `date: 2026-12-05`, all kinds, `where: city`, matched to the venue named in the link's account handle where it is in `social_accounts`.
- **Tools:** `read_shared` (refused, nothing fetched); `find_things`; `social_recent` returns `skipped: not_enabled` (before Meta approval).
- **Reply:** "I can't open that link. Send a screenshot instead. Here's what we know is on at 'Club Ngoma' on Saturday." Card: Saturday's Amapiano night at "Club Ngoma" (event, `Found`). If they send a screenshot before a model key exists, Tilly says "I can't read images yet" and answers from what we know.
- **Reasons:**
  - Amapiano night: "Starts at 22:00" · "Checked 6 hours ago on the ticket page".

### Ask 10: nothing found

- **Who and when:** a member, Wednesday 2 Dec, 09:00. Live search is not on yet (no search key).
- **Words:** "salsa class thursday morning in karen"
- **Request:** `window: day`, `date: 2026-12-03`, `dayParts: [morning]`, `kinds: [activity, event]`, `categories: [dance]`, `where: { areas: [karen] }`, `for: me`.
- **Tools:** `find_things` (empty); `web_search` returns `skipped: not_enabled`; `queue_find` logs a demand signal (the parsed request only).
- **Reply:** `empty` is set. "I couldn't find a salsa class on Thursday morning in Karen. Closest: a Saturday morning class in Lavington, or a Thursday evening salsa night in Westlands. This is from what we already know." "Tell me when one shows up" appears later (alerts, V1). Once live search is on, a person who has used all 5 live Asks for the day reads instead: "I've used today's live searches, so this is from what we already know."
- **Reasons:**
  - Saturday class in Lavington: "Good for a Saturday morning" · "New this week".
  - Thursday evening salsa night: "Starts at 19:30" · "Checked 2 hours ago on the venue page".
- "In Westlands" is not used: the person picked Karen, and `distance.area` names only the area they picked.

### Ask 11: date night tonight (beta+1)

- **Who and when:** a member, personalisation on, location off, Friday 4 Dec, 15:00. The Dates chip is on, as it is once part 8 is switched on.
- **Words:** "date night tonight in kilimani, under 3k". Tapping **Dates** with **Tonight** and "Kilimani" picked, and a budget of KES 3,000, sends the same request.
- **Request:** `window: tonight`, `where: { areas: [kilimani] }`, `kinds: [place, event, activity]`, `filters: { goodFor: [date_night], pricePerHeadMax: 3000 }`, `for: me`.
- **Tools:** read by rules (`date night` becomes the key `date_night`); `find_things`; `check_fresh` on the top 3.
- **Reply:** "Tonight in Kilimani: three places good for date night, under KES 3,000 a head." The window label reads "Tonight, Fri 4 Dec, 17:00 to 05:00". Cards: "Candle & Fig"; "Moyo Wine Room"; "Terrace Nine". `leftOut: { budget: 1 }`: "1 left out over your budget".
- **Pill and reasons** (the request names the tag, so each card's pill is "Good for date night", as doc `21` part 4 says, and the why-line does not repeat it; the why-line takes the first two of the other reasons, in the night order):
  - "Candle & Fig" (Strong for date night): Pill "Good for date night". Why-line: "Open till 23:00" · "Under your KES 3,000 a head". In the sheet also: "Good for date night", "Checked 4 hours ago on the venue page", "In Kilimani". Tapping the pill opens the evidence sheet: "11 Takes say so" · "4 date plans picked it".
  - "Moyo Wine Room" (Strong): Pill "Good for date night". Why-line: "Open till 00:00" · "You've been here 2 times". In the sheet also: "Good for date night", "Under your KES 3,000 a head", "In Kilimani". The visit line is personal, so it shows only to this member.
  - "Terrace Nine" (Strong): Pill "Good for date night". Why-line: "Open till 22:00" · "Under your KES 3,000 a head". In the sheet also: "Good for date night", "In Kilimani".
- Not on the list: "Garden Nook" is only Likely for date night, so the filter leaves it out. With `filters.includeLikely` it would come after the three, with no `goodfor.match`. No event or thing to do matched: a thing to do has no source for this tag (part 8), and an event takes only half of its venue's level. The 1 left out for budget is a hard limit; the filter's own removals are not counted.
- No friends reason appears because no friend is going to any of the three. Location is off, so there is no distance line.
- Before beta+1 the Dates chip is not shown, and the same words give the list without the filter and without `goodfor.match`.

## Open points for the founder

- **Holidays in the app database.** The plan says the Kenya calendar is built in the warehouse. The weekend window needs it live, so `pex25` copies it to `city_holidays`. If that is not wanted, the weekend window cannot honour holidays.
- **Migration timestamps (settled 3 Dec 2026).** The plan of record wins. Part 7 now uses the plan's six file names and puts `ranking.explore()`, `ranking.window()` and the feed change in `pex30`. `pex44` is Tilly's `find_things` tool, which calls that function. The four files this spec adds (`pex31`, `pex45`, `pex46`, `pex50`) are not in the plan's rows yet; their row owners should copy the names from part 7.
- **"Tomorrow" on the time switch.** D5 (a) lists Now, Today, Tonight, Weekend and pick a day, so this spec leaves Tomorrow off the switch and keeps it as a phrase Tilly understands. Adding it as a sixth choice is the founder's call.
- **Allow-list or block list.** The plan says Tilly's reader works "on allow-listed public pages", so part 5 defines an allow-list. The built reader uses a block list. If a block list is preferred, that is a founder decision to record; until then the allow-list stands.
- **How wide the refused-host list is.** Part 5 takes the careful reading: every Google-owned and Meta-owned host, so YouTube and WhatsApp links are not opened either. Narrowing it is the founder's call.
- **The sensitive list.** Part 4 gives a first list of sensitive tags and categories. The advocate should check it with the consent words (D7).
- **Seen history.** Novelty's "not yet shown to you" needs a new per-person record (`ranking.item_seen`, 30 days), under the personalisation consent. If that is not wanted, novelty stays "new this week" only.
- **Venue follows.** "Venues you follow" needs `place_follows`, which does not exist; organiser follows wait for promoter accounts (J3).
- **Good-for occasions (Q8, part 8).** Taken as (b), the plan's default, until Nilay answers. If he answers (a), part 8 is dropped.
- **One reason, two names.** Part 4 here calls the good-for reason `goodfor.match`, as the UI plan does. Doc `21` calls the same fact `goodfor.tag`, with the same sentence. One name should go. Doc `21` also shows `goodfor.tag` whenever the level qualifies; `goodfor.match` shows only when the request names the tag.
- **Good-for tag on the card: spec 21 and the UI plan differ (for Nilay).** This spec follows doc `21` part 4, "The pill" (`docs/product/21-trending-and-good-for.md`, the pill bullet, about line 173): the matching good-for reason is the pill and is not repeated in the why-line. The UI plan (`design/PLANSY-UI-EXPLORE-2026-12-03.md` on `oracle/puiplan`, "Good-for on cards", about line 229) says: "A good-for tag is not drawn on the card (it would break one tag per card)", and the reason is a why-line reason `goodfor.match`. Nilay settles which holds. Until then this spec's rule (pill) stands, and neither doc is changed.
- **Sundowners and things to do.** Doc `21` has no sundowner tag, and no source that lets a thing to do hold Date night, Work drinks or Birthdays. The Sundowners chip, and these three chips on things to do, wait for a change to doc `21`.
- **Older docs.** `09` and `17` still describe vendor reads of social pages and a deep-search level 3. This spec refuses both for Explore and Tilly; those docs should be updated to match.
