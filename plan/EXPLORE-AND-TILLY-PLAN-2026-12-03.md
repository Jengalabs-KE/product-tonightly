# Explore and Tilly: the build plan

Written 3 Dec 2026. Status: **proposal, waits for Nilay's decisions in section 6.** Nothing here is built yet. Nothing was bought, signed up for or sent.

**What Nilay asked for (3 Dec):** "We want Plansy's Explore to be powerful with the agent. You can ask it to find things to do. It searches the web and social media and finds things to do in the day or night. It also finds events for the day, events for the night, personalised events, etc. Plan how to build all those scrapers and all those systems to provide a powerful Explore and Tilly."

**How to read the marks.** [V] checked on the provider's own page on 3 Dec 2026. [P10] taken from `plan/10` (checked 30 Nov). [U] not verified; row `pex01` checks it before anyone relies on it. [E] our estimate.

## Summary

- **Most of the engine exists.** The discovery pipeline, the feeds, search, the buzz label, Tilly's finder and the admin queue are built and tested. What is missing is **data flowing through them** and **three new ideas**: things to do that are not events, day versus night, and one shared "when" for Explore and Tilly.
- **Today only one outside event source is switched on** (Luma Nairobi). The ticketing parsers are built but off. The social adapters are built but not merged. The seed lists are almost empty. So the first job is to fill the hub, for free.
- **Tilly answers from our data by rules today.** It has no model key and no search key, so it never looks at the live web. This plan adds three live look-ups that need no key and no money, then the search key and the model when Nilay allows.
- **"Searches social media" has a hard, honest limit.** There is no lawful, free way to search Instagram, TikTok, Facebook or X in the open. What we can do: read named business accounts through Meta's official API (after Meta approves our app), read accounts that venues connect, read 30 hashtags a week, and read links, screenshots and posters that our own users share. Stories and personal accounts stay out of reach. The plan builds every one of the allowed routes and none of the others.
- **Cost now: $0.** Every row in the queue runs on free routes. Section 2 gives the paid route and its cost for each source at launch.
- **The queue has 57 rows in 6 waves** (section 5). The 49 rows in waves 1 to 5 need no account, no key and no money, and wave 1 can start today. They assume the recommended answers to D5, D6 and D7. Wave 6 holds 8 rows that wait for Nilay or for Meta.
- **11 decisions for Nilay** (section 6). The four that unblock the most: the ticketing sites' terms (D1), a free model for reading pages (D3), the search key (D4) and "things to do" as a new kind of item (D6).

## 0. How the plan keeps each hard rule

| Rule | How this plan keeps it |
| --- | --- |
| Data rule (repo rule 1) | Collectors use only: official APIs, open data, iCal and RSS feeds, sitemaps, schema.org markup on public pages, partner feeds, venue and user submissions. The fetcher that exists already honours robots.txt, waits 5 seconds per host, never logs in, and stops a host on a block, a login wall or a CAPTCHA. No row changes that. Row `pex39` re-checks all of it. |
| No Google scraping | No row fetches any Google page. Google place IDs and live ratings stay with the 10 Jan decision (N-14). |
| Social | Instagram, Facebook and TikTok **pages** are never fetched, by Tilly or by discovery. Only their official APIs are called, and only after approval. A user's shared social link is shown, not fetched. |
| Low-cost rule (decision 40) | Every queued row runs with no key and no paid service. Paid switches (model host, search key, vendor) are separate held rows in wave 6. |
| Kenya Data Protection Act | Personalised results only for people who said yes to "personalisation". Location only with the location consent. No personal data in git or fixtures. "Why this" never shows a sensitive fact. Row `pex38` reviews it. |
| Tilly's live look-ups | Allowed routes only: our own polite reader on allow-listed public pages, open knowledge APIs, the official search API inside its free credit, official social APIs inside free limits, and the user's own shared links. Never a logged-in browser. |
| Store facts and links, credit, takedown in 24 hours | Every item keeps its sources. Every card shows where it came from and when we checked. The takedown and purge tools that exist cover the new tables too (rows `pex20`, `pex39`). |
| Decisions are Nilay's | No row creates an account, a key or a payment. Rows that need one are held and named in section 6. |

## 1. What exists today, and the gaps

### Built (on `main` unless a branch is named)

| Part | Where | State |
| --- | --- | --- |
| Places from Overture (57,837 in Nairobi) | `services/ingest` | Built, tested |
| Places from OpenStreetMap, matched to Overture | `services/ingest` (`osm.py`, `match.py`) | Built, merged 3 Dec |
| Discovery pipeline: fetch, change check, parse, match, de-dup, score, queue, re-check, takedown | `services/discovery` | Built, tested. Runs nightly on the server with zero spend |
| Adapters: Luma, iCal, RSS, schema.org markup | `services/discovery/.../adapters` | Built. **Only Luma Nairobi is on.** The venue iCal list and the organiser RSS list are empty. The markup seed list has 1 address |
| Ticketing parsers: Ticketsasa, Mookh, Quicket | `adapters/ticketing.py` | Built, **off**. They wait for Nilay's yes on each site's terms |
| Reading pages that have no markup | `extract.py` | Built, but there is no model provider. Such pages wait |
| Poster reading | `adapters/poster.py` | Stub. Posters go to a person in the queue |
| Official social adapters: Instagram Business Discovery, connected Instagram, Facebook Page, TikTok | branch `oracle/plsocial` | Built on fixtures. Review found 3 blockers. A fix part (`plsocial-fix1`) has started. Not merged. Also waits for Meta App Review |
| Vendor import (Google data) | `services/vendor-import` | Built, off, paused by the low-cost rule |
| Events store: events, sources per event, sessions, series, submissions, venue changes | `supabase/migrations` | Built |
| Event submissions: form, link, poster upload | `apps/api/src/modules/submissions` | Built. A person decides each one |
| Search and 12 feeds (For You, Nearby, Right Now, Events tonight, This weekend, New this week and more) | `packages/ranking` | Built, tested. Taste comes from onboarding only |
| Buzz label and its hourly job | `packages/ranking`, `services/warehouse` | Built. Almost nothing feeds it yet |
| "Trending now" hourly job | branch `oracle/pltrend` | Built. Review found 2 blockers (the job is never scheduled; no admin page). Not merged |
| Tilly's finder: Ask routes, caps, budget breakers, source links, trust labels | `apps/api/src/modules/ask`, `services/agents` | Built, tested. **Answers by rules from our data.** The live web path (search plus our own page reader) is coded and off: no key |
| Explore on the phone | `apps/mobile/src/features/explore` | Search, chips, list or map, feed rows. **No Ask bar. No "when" switch** |
| Explore on the web | `apps/web/app/(consumer)/explore`, `events` | Place search and map. The events page has tonight, weekend, week |
| Ask on the web | `apps/web/app/(consumer)/ask` | Does its own simple search. **It does not call Tilly** |
| Admin: queue, events, sources, agents | `apps/admin` | Built |
| Source lists and seeds | `ops/sources`, `ops/accounts`, `ops/events` | 36 sources listed, 16 business-event sources, 30 hashtags, 49 recurring events. The Instagram account list is empty |

### The gaps

| # | Gap | What it means for a user |
| --- | --- | --- |
| G1 | One live event source | Explore looks empty. Tilly has little to answer from |
| G2 | No "things to do" that are not events | "What can we do on Saturday afternoon?" has no good answer: no hikes, parks, museums, karting, markets, classes |
| G3 | No day versus night | Nothing knows that a rooftop is for sunset and a museum is for the morning |
| G4 | Three different meanings of "tonight" | The feeds end tonight at 05:00, Tilly at 03:00, the web page has its own. Answers can disagree |
| G5 | No single Explore request | Explore is a set of fixed rows. There is no "show me everything for Saturday night near me" |
| G6 | Thin personalisation | Taste comes only from onboarding. Saves, Takes, plans and RSVPs teach nothing yet. The consent record is not wired to the ranking switch |
| G7 | "Why this" is patchy | Only some place cards and Tilly's cards say why. Events and the main feeds do not |
| G8 | Tilly never looks live | No search key, no model key, and no key-free live route |
| G9 | The same event from three sources | Matching exists for new finds. It does not match well against events already live, and it has no test set |
| G10 | Weekly nights are not modelled from sources | "Quiz every Tuesday" arrives as many loose events or not at all |
| G11 | Buzz has no inputs | Ticket "few left" signals are seen by discovery but never written to buzz |
| G12 | One city only | The loaders and the clock are written for Nairobi (the clock is fixed at UTC+3) |

## 2. The source map

Nairobi first. The last table says how each source carries to any city.

### 2a. Places

| Source | What it gives | How we get it lawfully | Fresh | Cost now | At launch | Risk | State |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Overture Maps | Every place: name, type, location, often phone and website | Open data download | Monthly | $0 | $0 | Low | Built |
| OpenStreetMap | Places, opening hours, and tags for parks, museums, sport, viewpoints | Open data (ODbL credit shown) | Daily extract | $0 | $0 | Low | Built for venues; activity tags are row `pex21` |
| Wikidata and Wikivoyage | Landmarks, museums, parks, "see" and "do" lists, with stable IDs | Open APIs. Wikidata is CC0 [U]; Wikivoyage is CC BY-SA [U]: we keep facts and a link, and write our own line | Monthly | $0 | $0 | Low | New: `pex23` |
| Venue claims and "add a missing place" | Hours, menu, booking method, new places | Our own forms | Real time | $0 | $0 | Low | Built |
| Venue websites (schema.org LocalBusiness) | Hours, address, phone | Public pages, robots.txt honoured | Weekly, on change | $0 | $0 | Low to medium | Adapter built; seeds from `pex10` |
| Foursquare OS Places | A second open place list | Open data, but the download needs a sign-up [P10] | Monthly | $0 | $0 | Low | Waits for D9 |
| Google place IDs and live rating on tap | IDs, live rating | Official API | Live | Not used | Free up to 1,000 taps a month, then about $20 per 1,000 [P10] | Low | Waits for the 10 Jan decision |
| Data vendor (Google data) | Ratings, counts, hours | Paid vendor, founder's risk | Monthly | **Paused** | About $75 once, $15 a month | High | Built, off |

### 2b. Events

| Source | What it gives | How we get it lawfully | Fresh | Cost now | At launch | Risk | State |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Submissions: form, pasted link, poster upload, posters forwarded on WhatsApp | Events straight from promoters, venues and users | Consented | Real time | $0. A person reads posters | Poster reading by a model: about $0.18 per 1,000 [E] | Low | Built; poster reading is a stub |
| iCal and RSS feeds (Luma Nairobi, venues, organisers, malls, culture centres, universities) | Clean dated events | Public feeds | Nightly | $0 | $0 | Low | Adapter built; only Luma is listed. Seeds: `pex04`, `pex10`, `pex11` |
| schema.org Event markup on venue, hotel, mall and organiser pages | Title, date, venue, price, ticket link, with no model | Public pages, robots.txt honoured | 6 to 12 hours; hourly inside 36 hours | $0 | $0 | Low to medium | Adapter built; 1 seed |
| Ticketing listing pages: Ticketsasa, Mookh, Quicket | Paid events with prices and ticket links | Public pages. robots.txt allows them [P10]. **Terms:** Mookh's bar copying without written consent; the other two could not be read [P10] | 6 to 12 hours | $0, **off** | $0. A partner feed is better | Medium | Built, off. Waits for D1 |
| Hustlesasa | Paid events | robots.txt cannot be read, so nothing is fetched | n/a | Off | Only by a partner feed | n/a | Off |
| Partner feeds (ticketers, malls, hotels, culture centres) | The cleanest events and offers | A feed they send or allow | As sent | $0 | $0; we give traffic back | Low | Adapter: `pex18`. Emails: `pex06` (Nilay sends) |
| Community calendars with no feed (for example KICC, national theatre, culture institutes, museums, parks authority, listing guides) | Culture, family and business events | A per-site reader, only for sites whose robots.txt and terms allow it | Daily | $0 | $0 | Medium | New: `pex19`, after `pex01` clears each site |
| Pages with no markup at all | Events hidden in plain text | Our reader plus a small open model with no tools | Weekly | $0 on our own server (slow), if D3 says yes | Hosted open model: $5 to 20 a month [P10] | Medium | Provider: `pex16` |
| Instagram Business Discovery | Latest posts of named business accounts (300 to 1,000) | Meta's official API | 2 to 4 times a day | $0, **waits for Meta App Review** | $0 | Low | Adapter on `oracle/plsocial`; switch-on is `pex81` |
| Instagram hashtag search | Leads for new promoters, 30 hashtags a week [P10] | Official API | Weekly | $0, waits for App Review | $0 | Low | Later, with `pex81` |
| Venue-connected Instagram, Facebook Page, TikTok | The venue's own posts and Page events | Official APIs with the venue's consent | Near real time | $0, waits for App Review and the venue claim flow | $0 | Low | Adapter on `oracle/plsocial`; flow is `pex87` |
| Weekly programmes ("quiz Tuesday", "salsa Thursday", "Sunday brunch") | The backbone of weeknights and weekend days | From feeds, venue pages, claims and the curator, stored as a series | Weekly | $0 | $0 | Low | New: `pex13` |
| Recurring big events (49 listed for 2027) | "Expected in February" months ahead | Our own table | Monthly | $0 | $0 | Low | Listed; shown by `pex13` |
| Press and city-guide RSS | Leads and one buzz mention per outlet per day | Public feeds, facts only | Daily | $0 | $0 | Low | Adapter built; feeds from `pex04` |
| Newsletters (chambers, embassies, malls) | Business and community events | A team inbox that subscribes | Daily | $0, waits for D10 | $0 | Low | Held: `pex85` |
| Web search for gaps | Things nobody listed | Brave Search API [V]: $5 free credit a month (about 1,000 searches), a card is asked for; results may not be stored on a standard plan | Daily, driven by unanswered Asks | $0 inside the credit, **waits for D4** | $5 per 1,000 searches | Low to medium | Built in Tilly, off. Held: `pex82` |
| Facebook events, Instagram pages, TikTok pages, X | n/a | **Never fetched.** Facebook's robots.txt forbids it; Instagram redirects to a login; X is paid and thin here [P10] | n/a | n/a | n/a | n/a | Refused in code |

### 2c. Things to do, by day and by night

These are not dated events. They are things a place offers: a forest walk, a museum, go-karting, a pottery class, a rooftop at sunset, karaoke.

| Source | What it gives | How | Cost now | At launch | Risk | State |
| --- | --- | --- | --- | --- | --- | --- |
| OpenStreetMap tags (tourism, leisure, sport, cinema, theatre, nightclub, marketplace) | The long list of activity places, with hours where mapped | Open data | $0 | $0 | Low | `pex21` |
| Overture categories | A second list of activity places | Open data | $0 | $0 | Low | `pex21` |
| Wikidata and Wikivoyage | The well-known sights, with what they are | Open APIs | $0 | $0 | Low | `pex23` |
| Our own list of the top 120 Nairobi things to do | Day parts, how long it takes, price band, booking link, indoor or outdoor, kids or not | A look-up session reads operators' own public pages; facts only; a person spot-checks | $0 | Curator time | Low | `pex05` |
| Operators' own pages (parks authority fees, museums, karting, classes) | Prices and hours | schema.org markup or a per-site reader, robots.txt honoured | $0 | $0 | Low to medium | Through `pex10`, `pex19` |
| Weather and daylight | "Dry evening, good for outdoors"; sunset time | MET Norway forecast API [V]: open data, CC BY 4.0 credit, identify ourselves, under 20 requests a second, obey the Expires header. Sunset is worked out in code | $0 | $0 | Low | `pex33` |
| Kenya calendar and holidays | A Monday holiday makes a long weekend | Our own table | $0 | $0 | Low | Built in the warehouse; used by `pex30` |
| Experience marketplaces (tours, classes) | Bookable experiences | Affiliate partner APIs [U] | Not used | Free to join, paid by commission [U] | Low | Later; needs an account, so Nilay's call |
| Cinema times, match screenings | "What's showing", "where to watch the game" | No free lawful feed found for Kenya [U] | Not used | To be researched | n/a | Later; `pex01` checks |

### 2d. What Tilly may look up live, at question time

Tilly stops at the first step that gives 3 good results.

| Step | Route | Needs | Cost now | At launch | State |
| --- | --- | --- | --- | --- | --- |
| 1 | **Our own store** (places, events, things to do) | Nothing | $0 | $0 | Built; widened by `pex44` |
| 2 | **Fresh pull:** re-read the source pages of the top few results, right now, to catch "sold out", "cancelled" or a new time | Nothing. Only pages already on our allow-list | $0 | $0 | New: `pex45` |
| 3 | **Open knowledge:** Wikidata, Wikivoyage and OpenStreetMap, for places and things to do, also in a city we have not loaded | Nothing. Polite limits (Nominatim is 1 request a second and no autocomplete [V]) | $0 | $0 | New: `pex46` |
| 4 | **The user's own link, screenshot or poster.** A normal web link is read by our polite reader. A social link is never fetched: we show it and ask for a screenshot, which goes through the poster path | Nothing | $0 | Poster model, cents | New: `pex47` |
| 5 | **Official social, inside free limits:** what named business accounts posted (from our own stored copy), plus a refresh of at most 3 named accounts | Meta App Review | $0, waits | $0 | Fixture build: `pex50`; live: `pex81` |
| 6 | **Web search:** one Brave search, then our own reader on the best 2 to 4 pages | The Brave key (D4); a model to read free text (D3) | $0 inside the credit | About 2 US cents an Ask on the planned mix [P10] | Built, off. Held: `pex82`, `pex83` |
| Never | A logged-in browser, a search-engine scraper, any Google page, any Instagram, Facebook or TikTok page | | | | Refused in code; test in `pex39` |

Caps stay as built: 20 Asks a day, 5 live web Asks a day (decision 18), and the company's daily budget breakers. Steps 2 to 4 are free, so they do not use the 5.

### 2e. Any city

| Layer | How it carries to a new city |
| --- | --- |
| Places and things to do | Overture, OpenStreetMap, Wikidata: the same loaders with a new area box (`pex25`) |
| Feeds and markup | The seed finder (`pex10`) probes the new city's venue websites for feeds and markup, with no hand work |
| Ticketing | One reader or feed per country. Where Ticketmaster sells, its official API gives events with a free key: 5,000 calls a day, 5 a second [V]; it has no Kenya coverage [U]. Eventbrite has no public search since 2019 [V], only an organiser's or venue's own events |
| Social | The same official APIs; a new account list per city |
| Clock, calendar, currency | From the city's settings, not fixed to Nairobi (`pex25`, `pex44`) |
| A city we have never loaded | Tilly answers from open knowledge (step 3) and says plainly that Plansy is new there |

## 3. The system design

### 3a. The picture

```
 COLLECTORS (one per source type)                          SIGNALS
 open data: Overture, OSM, Wikidata                         weather, daylight, holidays
 feeds: iCal, RSS, Luma, partner feeds                      saves, Takes, plans, RSVPs, Asks
 pages: schema.org markup, per-site readers, sitemaps       buzz: ticket, press, posters, social
 official social: Instagram, Facebook Page, TikTok                  |
 people: submissions, posters, claims, shared links                 |
        |                                                           |
        v                                                           |
 CHANGE CHECK  -> unchanged? stop, no cost                          |
        v                                                           |
 READ: rules and markup first; a small open model only if needed    |
        v                                                           |
 NORMALISE: one shape for events, places, things to do              |
        v                                                           |
 MATCH: which venue? same event as one we have? part of a series?   |
        v                                                           |
 SCORE: 0.90+ goes live | 0.60 to 0.90 to a person | below: held    |
        v                                                           |
 STORE: places, events (+ sources, sessions, series), things to do  |
        |   every value keeps its source, link and check time       |
        v                                                           v
 FRESHNESS: re-check, sold out, cancelled, moved, ended, takedowns -> INDEX: search, day parts,
        |                                                             time windows, taste
        v                                                           |
 ONE EXPLORE REQUEST: when + where + what + who for  <--------------+
        |                         |
        v                         v
 EXPLORE SCREEN               TILLY
 time switch, kinds,          1 store -> 2 fresh pull -> 3 open knowledge
 list or map, "why this"      -> 4 your link -> 5 official social -> 6 web search
                              every card: source, checked time, trust label, why
                              new finds go back to SCORE and the queue
```

### 3b. Collectors

One adapter per source type, all behind the interface that exists in `services/discovery`. New ones in this plan:

| Collector | Row | Note |
| --- | --- | --- |
| Seed finder | `pex10` | Visits each known venue's own website once. Finds feeds, markup, event sitemaps and the business social handles the site links to. Proposes seeds; a person or a rule approves them |
| Partner feed | `pex18` | A feed described by a small settings file (JSON, CSV or iCal). Trust 1.0 |
| Per-site readers | `pex19` | For up to 4 sites with no feed, each cleared first by `pex01` |
| Activity loader | `pex21`, `pex22` | Things to do from open map tags and from our own list |
| Wiki collector | `pex23` | Sights and their IDs |
| Social API client | `plsocial-fix1` (running) | A separate client for the official API hosts only. The page fetcher keeps refusing social sites |
| Weather | `pex33` | One call per city per hour at most |

### 3c. The normaliser

One shape for each kind of item. Events and places keep the shapes they have. **Things to do** is new (decision D6, designed in `pex02`):

| Field | Example |
| --- | --- |
| Title, kind | "Karura Forest walk", outdoors |
| Place or area | Linked to a place where there is one |
| Day parts | Morning, afternoon |
| How long | About 2 hours |
| Price band | Under KES 1,000 a head |
| Booking | Walk in, or a booking link |
| Indoor or outdoor, weather matters | Outdoor, yes |
| Group size, age limit, good with kids | 1 to 20, all ages, yes |
| Open rule | The place's hours, or its own |
| Sources, check time, confidence | As for every item |

**Day parts** (city time): morning 06:00 to 12:00, afternoon 12:00 to 17:00, sundowner 17:00 to 19:00, evening 19:00 to 23:00, late 23:00 to 05:00. Places get day parts from their hours and type. Events get them from their start and end.

### 3d. Matching: the same event from three sources

1. **Sure keys first.** Same normalised ticket link, same iCal ID, or same event address on the organiser's site: the same event.
2. **Then candidates:** events on the same local day at the same place (or within 150 m, or with a similar venue name).
3. **Score each pair:** title word overlap, start-time gap, performers in common, organiser match, price match.
4. **Decide:** 0.85 and above merges; 0.60 to 0.85 goes to a person as "Same event?"; below stays apart.
5. **New finds are matched against live events too**, not only against other new finds (gap G9).
6. **When sources disagree on the date, time or venue,** the event is never published or changed automatically. It goes to a person, and the card says "Sources disagree, checking".
7. **Each field is won by the most reliable source** (claimed venue, then partner feed, ticket page, markup, social post, web page). Every source stays listed as "Also seen on".
8. **Series:** the same venue, weekday and similar title in 3 or more weeks becomes one series with dated nights. A festival is one event with sessions.
9. **Every merge can be undone.** A labelled test set of 60 pairs guards the rules (`pex12`).

### 3e. The store

The tables exist. This plan adds:

| Addition | Why | Row |
| --- | --- | --- |
| `activities`, with sources per field, the purge hooks and the search documents | Things to do | `pex20` |
| Day parts on places, events and activities | Day versus night | `pex24` |
| City settings: time zone, currency, weekend rule | Any city | `pex25` |
| City context: weather by hour, sunset | Outdoor fit | `pex33` |
| Event affinity per person | Personalised events | `pex32` |

Each migration gets its own fixed timestamp in its row, so two rows can never clash.

### 3f. Freshness and expiry

| Rule | Detail |
| --- | --- |
| Re-checks | As built: daily for the next 7 days, every 3 hours on the day, hourly in the last 6 hours |
| Ended | An event is "ended" after its end time, or 6 hours after its start when no end is known. Ended events leave Explore, search and Tilly at once. Their page stays and says "This has ended" (`pex14`) |
| Vanished | A source page that returns "not found" twice hides the event and sends it to a person |
| Stale | An event in the next 3 days not re-checked for 48 hours shows "Not re-checked yet" and drops in order (built) |
| Things to do | Re-checked every 90 days; the card shows the check date. Hours older than 30 days show "may be out of date" |
| Expected | A recurring big event shows as "Expected in February, date not confirmed" until a source gives the date |

### 3g. Ranking: now, today, tonight, weekend

**One meaning of each window, in city time, used by Explore, the feeds, the web and Tilly** (fixes gap G4). The values live in settings, not in code.

| Window | Means | What leads |
| --- | --- | --- |
| Now | Open or on now, or starting within 2 hours, and reachable | Time fit, travel |
| Today | From now to 17:00: day things | Day-part fit, weather, travel |
| Tonight | 17:00 to 05:00 | Events first (nothing left out for its score), then places, then things to do |
| Tomorrow, or a picked day | That day, split into day and night | As Today and Tonight |
| This weekend | Friday 17:00 to Sunday midnight; a public holiday beside it joins | A mix across kinds and areas |

The score is a weighted sum, with weights in settings: time fit, taste, friends, quality, freshness and confidence, travel, price fit, momentum, novelty, weather fit. Then a mix rule so one screen is not all bars. Hard limits (allergy, diet, faith, age, budget) always apply, as built. Buzz is shown, not ranked, as decided.

### 3h. Personalisation

| Signal | Used when | Consent |
| --- | --- | --- |
| Onboarding taste | Built | Personalisation |
| Saves, Takes, plan wins, RSVPs, hides, "not for me" | New: `pex32` | Personalisation |
| Venues and organisers you follow or keep going to | New: `pex32` | Personalisation |
| Friends going or saving | New: `pex32` | Personalisation, and each friend's own sharing setting |
| What you asked Tilly (the parsed request only, never the words) | New: `pex32` | Personalisation |
| Distance from you | Built | Location |
| Budget, group size | From the request or the Plan | None beyond the request |

Rules:
- The consent record becomes the single switch. Saying no, or withdrawing, turns every personal signal off in the same request, and the order falls back to the non-personal one (`pex31`).
- Nothing is inferred about health, faith or other sensitive matters. Those come only from what a person typed into their own profile, under the sensitive-profile consent that exists.
- Deleting an account deletes the learned taste and affinity rows. A test proves it.

### 3i. "Why this"

- Built **in code from facts in the row**, never by a model (`pex34`).
- At most 2 short reasons on a card. "Why this?" opens a sheet with every reason, each source with its link and check time, "Not for me", and the personalisation switch.

| Kind of reason | Example |
| --- | --- |
| Time | "Starts in 40 minutes" · "Open till 23:00" · "Best at sunset, 18:32 today" |
| Taste | "You saved 3 rooftop bars" |
| Friends | "Two friends are going" (names only where each friend allows it) |
| Distance | "12 minutes from you" |
| Price | "Under your KES 2,000 a head" |
| Fresh | "Checked 2 hours ago on the ticket page" |
| Buzz | The buzz label that exists |
| Weather | "Dry evening, good for outdoors" |
| New | "New this week" |

Personal reasons show only to that person, only with personalisation on, and never on a shared screen such as a Plan. A sensitive fact is never the stated reason.

### 3j. How Tilly uses it

Tilly's finder stays a **fixed pipeline with code-owned tools**. The model never fetches anything itself, page text is treated as data, and the reading step has no tools. This is as built.

| Tool | What it does | Row |
| --- | --- | --- |
| `find_things` | The one Explore request: when, where, what kind, filters, for me or for a Plan. Returns places, events and things to do | `pex44` |
| `check_fresh` | Re-reads the stored source pages of up to 4 results | `pex45` |
| `open_knowledge` | Wikidata, Wikivoyage, OpenStreetMap | `pex46` |
| `read_shared` | The user's link, screenshot or poster | `pex47` |
| `social_recent` | Posts of named business accounts from our stored copy; a refresh of up to 3 accounts | `pex50` |
| `web_search` + `read_page` | Brave, then our polite reader | Built; live in `pex82` |
| `queue_find` | Sends every live find to the verification queue | Built |

**How answers cite sources.** Every card carries its sources (name, link, when checked), a trust label (Verified, Found, Unconfirmed) and a one-line why. This is built. New in this plan:
- A card with no source is dropped before sending (test in `pex44`).
- The intro line may only state facts that are on the cards.
- A live find is never "Verified" and never beats a verified item on freshness alone.
- When Tilly finds nothing, it says so, gives the closest thing, and offers "Tell me when one shows up" (later).

**What a user will notice, by stage:**

| Stage | Tilly can |
| --- | --- |
| Now (no keys) | Understand "something to do Saturday afternoon with kids, outdoors, under 1,500" by rules, in English, Swahili and Sheng; answer from the store; re-check the top results live; read a link you paste |
| After Meta approval | Add what named venues and promoters posted |
| After the search key and a model | Search the live web and read pages, 5 times a day per person |

## 4. Quality and trust

| Problem | What we do | Where |
| --- | --- | --- |
| The same event twice | Matching in 3d, the "Same event?" queue, undo | `pex12` |
| Spam and fake events | The always-to-a-person rules that exist (new source's first 20, free events at new venues, payment to a personal number, unknown paid "summits"); trust per source learned from corrections; submissions rate-limited | Built; kept |
| Wrong times | Never publish when sources disagree; day and time must parse without a guess; "this Friday" is resolved against the post date; a re-check before the night; "Report wrong time" on every card; two trusted reports mark it "checking" | Built in part; `pex12`, `pex14` |
| Cancelled, postponed, moved, sold out | Re-checks read the status. Cancelled leaves Explore; its page stays 7 days. People who saved it are told. Tilly's fresh pull catches it at question time | Built; `pex45` |
| Ended | Out of every list at once | `pex14` |
| Takedown | "Remove or correct this" on every item; 24-hour clock; removal by item, source, venue or domain; a purge removes a source's rows everywhere, the new tables too; a removed source cannot write back | Built; extended in `pex20`; checked in `pex39` |
| Source credit | Every card: "Found on [source], checked 2h ago" and a link out. Open data credits (OpenStreetMap, Overture, Wikidata, MET Norway) on the credits page. We write our own descriptions; we never copy captions or posters | Built in part; `pex34`, `pex40` |
| Text from pages trying to steer Tilly | Page text is data; the reader has no tools; output must fit the shape; tested with planted instructions | `pex16`, `pex51` |
| A source goes quiet or blocks us | The night report shows each source's yield and last success; a blocked host is stopped, never retried another way | `pex17` |
| Coverage we cannot see | A hand-made "true list" of one weekend is compared with the hub: share covered, hours from announcement to live, wrong items per 100 | `pex61` |

## 5. The build queue

**How to use it.** Same columns as the agency build plan, section 3. The rows are not in that table yet: the orchestrator's owner copies them in, and its scribe gives the final priority numbers. Proposed tier: 4 (the rest of the Plansy beta scope).

- **Rows in one lane run one after another** (the After column), because they share files. Lanes run side by side: D discovery, I ingest and store, R ranking, T Tilly, U screens.
- **Every build row is followed by review** under decision 144 (rule 7: repeat until no blocker or major, inside the cap). The review rows below are the cross-cutting ones.
- **No GitHub Actions** (rule 11). Each row runs only its own package's lint, typecheck and tests. Rows with database tests run on the server.
- **Nothing paid, no account, no key** in any queued row (decision 40).
- % is the share of a week's usage [E].

### Lanes that must finish first (already in flight; not re-queued here)

| Lane | What is still needed | Rows that wait for it |
| --- | --- | --- |
| `plsocial-fix1` (started) | The 3 blockers: a separate client for the official API hosts; the two adapters registered; dateless leads go to a person, not the bin | `pex50`, `pex81`, `pex87` |
| `pltrend` | A fix part: schedule the hourly job; add the admin page; send item IDs with link-out taps | `pex41`, `pex42` (they show the Trending row) |
| `b44v` (venue routes, held on a test change) | Merge | `pex87` |
| Ranking test `b46_002` fails on `main` | A fix part | `pex15` |

### Wave 1: facts, spec and seeds (can start today)

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 131.01 | 4 | `pex01` | Plansy | 1 | Check every [U] in section 2 on the providers' own pages: licences and limits (Wikidata, Wikivoyage, Overpass, MET Norway, Ticketmaster, Eventbrite, free model tiers), and robots.txt plus terms for 25 named Nairobi sites (listing guides, culture centres, theatres, museums, parks, malls, cinemas). Logged out; no sign-up | `knowledge/research/2026-12-explore-source-facts.md` | none | lookup | cloud, server | The note has one row per source: address, date, what robots.txt says, what the terms say or "could not be read", and a clear yes, no or "ask Nilay" | 0.2 | queued |
| 131.02 | 4 | `pex02` | Plansy | 1 | The Explore spec: the things-to-do model, day parts, the time windows, the one Explore request and reply, the reason codes with their sentences, Tilly's tool contracts, the consent map, and every table and route that changes | `docs/product/20-explore-and-things-to-do.md` | none | deep | cloud, server | The doc has those 7 parts; 10 worked Asks show the request, the reply and the reasons; it lists each migration with its timestamp | 0.5 | queued |
| 131.03 | 4 | `pex03` | Plansy | 1 | Review the spec against rule 1, the privacy pack, the hard limits and decisions 40 and 42 | `.review/pex02-r1.md` | pex02 | review | cloud, server | No blocker or major left open; fixes are in the doc | 0.2 | queued |
| 131.04 | 4 | `pex04` | Plansy | 1 | Feed seeds, batch 1: for 60 Nairobi venues, organisers, malls, culture centres and media, find by hand the public iCal, RSS or marked-up events page | `ops/sources/event-feeds.csv`, `ops/sources/README.md`, `ops/tools/opscheck.py` (one rule) | none | lookup | cloud, server | 60 or more rows, each with the feed address, its type, the page where it was found, and robots.txt "allowed"; `opscheck.py validate` passes; no personal data | 0.3 | queued |
| 131.05 | 4 | `pex05` | Plansy | 1 | The Nairobi things-to-do list: 120 day and night activities, facts only, from operators' own pages and open data | `ops/activities/nairobi.csv`, `ops/activities/README.md` | pex02 | lookup | cloud, server | 120 rows with the spec's columns and a source link each; at least 40 day, 40 night, 20 with kids, 20 free; validate passes | 0.4 | queued |
| 131.06 | 4 | `pex06` | Plansy | 1 | Draft the partner emails for Nilay to send: four ticketers, one listing guide, malls, culture centres. Each asks for a feed or written permission, and offers credit and tracked clicks | `ops/messages/partner-feeds/` | none | scribe | cloud, server | 7 drafts in plain English, each under 150 words; nothing is sent | 0.1 | queued |

### Wave 2: fill the hub (lanes D and I)

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 131.10 | 4 | `pex10` | Plansy | 2 | Seed finder: for each known venue website, read robots.txt and the home page once; find iCal and RSS links, schema.org events, an events sitemap and linked business social handles; write a proposal file. Never enables a source by itself | `services/discovery/src/discovery/seedprobe.py`, its tests and fixtures, one command in `cli.py` | none | build | cloud, server | On 12 saved sites it finds every planted feed and markup; a host with unreadable robots.txt is skipped; social hosts are refused; no model call | 0.4 | queued |
| 131.11 | 4 | `pex11` | Plansy | 2 | Seeds apply: build the city's feed, RSS and markup source lists from `event-feeds.csv` plus approved finder rows. The config is generated, not hand-edited. Then one real night run on the server | `services/discovery/src/discovery/seedapply.py`, `config/cities/nairobi.toml`, `config/seeds/`, tests | pex04, pex10 | build | server | Offline tests pass; the night run reads 40 or more sources, 15 or more yield an item, zero spend, zero blocked-host retries; the night report is in the hand-over | 0.4 | queued |
| 131.12 | 4 | `pex12` | Plansy | 2 | Event matching v2 (section 3d): sure keys, matching against live events, performers and organisers, "sources disagree" to a person, a labelled test set | `services/discovery/src/discovery/dedupe.py`, `writer.py` (match part), `tests/test_match_v2.py`, `tests/fixtures/match/` | pex11 | build-plus | server | On 60 labelled pairs: 0 wrong merges, 27 of 30 true merges; a disagreeing pair is queued and not published; undo-merge tests still pass | 0.6 | queued |
| 131.13 | 4 | `pex13` | Plansy | 2 | Series and sessions: weekly nights become one series with dated nights; festivals get sessions; recurring big events show as "expected" until dated | `services/discovery/src/discovery/series.py`, `writer.py` (series part), tests | pex12 | build | server | 4 weeks of "quiz Tuesday" fixtures give 1 series with 4 nights; a 3-day festival gives 1 event with 3 sessions; an expected event turns dated when a source appears | 0.4 | queued |
| 131.14 | 4 | `pex14` | Plansy | 2 | Ended and vanished: the sweep and the rules in section 3f, proven across feed, search, Ask and the event page | `services/discovery/src/discovery/freshness.py`, tests; `packages/ranking/test/db/ended.test.ts` | pex13 | build | server | With a fixed clock, an event past its end is in no feed, no search and no Ask answer, and its page says ended; two "not found" checks hide an event and queue it | 0.4 | queued |
| 131.15 | 4 | `pex15` | Plansy | 2 | Buzz inputs: discovery writes ticket signals ("few left", tier sold out, extra date) and press mentions through `ranking.record_buzz()`, with the same guards as the writer that exists | `services/discovery/src/discovery/buzzout.py`, tests; a grant migration `20261206123000_pex_buzz_grant.sql` only if the role lacks it | pex14, `b46_002` fixed | build | server | A fixture night writes the three ticket signals and one press mention per outlet per day; social families are refused; a purge of the source removes them | 0.4 | queued |
| 131.16 | 4 | `pex16` | Plansy | 2 | A zero-cost reader for pages with no markup: a provider for a model served on our own server, off by default, with a nightly page cap, a time limit and the shape check. The model itself is not installed by this row | `services/discovery/src/discovery/extract.py`, `budget.py`, tests with a fake local endpoint | pex15 | build | cloud, server | 20 saved pages read into the event shape against the fake endpoint; a page with planted instructions gives shape-valid output and no action; with the setting unset nothing changes; spend stays 0 | 0.4 | queued |
| 131.17 | 4 | `pex17` | Plansy | 2 | Source health: a check that the source list, the database's sources and the city config agree; per-source yield, last success and blocks in the night report | `ops/tools/opscheck.py` (new command), `services/discovery/src/discovery/monitor.py`, tests | pex16 | build | cloud, server | The check fails on a planted mismatch and passes on `main`; the report lists every source with its last yield | 0.3 | queued |
| 131.18 | 4 | `pex18` | Plansy | 2 | Partner feed adapter: a feed described by a settings file (JSON, CSV or iCal), trust 1.0, credit "via [partner]" | `services/discovery/src/discovery/adapters/partner.py`, `adapters/__init__.py`, sample feeds, tests | pex17 | build | cloud, server | Three made-up partner feeds load with the right fields and credit; a broken row is reported and skipped | 0.3 | queued |
| 131.19 | 4 | `pex19` | Plansy | 2 | Per-site readers, batch 1: up to 4 community or culture sites that `pex01` cleared and that have no feed. Each has its own switch, off until its row in the facts note says yes | `services/discovery/src/discovery/adapters/community.py`, `sites.py`, fixtures, tests | pex01, pex18 | build | cloud, server | Each reader parses its saved pages; a site not cleared in the facts note cannot be switched on (test) | 0.5 | queued |
| 131.20 | 4 | `pex20` | Plansy | 2 | Things-to-do schema: the `activities` table, sources per field, row-level rules, purge and takedown hooks, search documents. High risk (migration), cap 4 | `supabase/migrations/20261206120000_pex_01_activities.sql`, `supabase/tests/pex_activities_test.sql` | pex03 | build-plus | server | pgTAP: signed-out and signed-in reads see only live rows; a purge of a source removes its values; the coverage check lists the new tables; all older pgTAP files pass | 0.6 | queued |
| 131.21 | 4 | `pex21` | Plansy | 2 | Activity loader from open map data: tags to kinds and day parts; matched to places; credit kept | `services/ingest/tonightly_ingest/activities.py`, `categories.py`, one command in `cli.py`, tests | pex20 | build | server | The saved Nairobi extract gives activities in at least 12 kinds with credits; a second run changes nothing; ingest tests pass | 0.4 | queued |
| 131.22 | 4 | `pex22` | Plansy | 2 | Load our own things-to-do list, matched to places; our rows win over map guesses, field by field | `services/ingest/tonightly_ingest/activities_list.py`, tests | pex05, pex21 | build | server | 120 rows load; 110 or more match a place; the rest are queued for a person; a second run changes nothing | 0.3 | queued |
| 131.23 | 4 | `pex23` | Plansy | 2 | Wiki collector: sights inside the city box from Wikidata; Wikivoyage "see" and "do" entries as facts and links only | `services/ingest/tonightly_ingest/wiki.py`, fixtures, tests | pex01, pex22 | build | cloud, server | Saved replies load with IDs and credit; matched to places by name and distance; no description text is copied (test) | 0.4 | queued |
| 131.24 | 4 | `pex24` | Plansy | 2 | Day parts: work them out for places (hours and type), events (start and end) and activities; read map opening hours where a place has none | `supabase/migrations/20261206121000_pex_02_dayparts.sql`, `services/ingest/tonightly_ingest/hours.py`, tests | pex23 | build | server | pgTAP on fixtures: a club is late, a museum is morning and afternoon, a 15:00 to 18:00 event is afternoon and sundowner; hours read from map data carry the credit | 0.4 | queued |
| 131.25 | 4 | `pex25` | Plansy | 2 | City pack: one command loads any city (places, things to do, areas, time zone, currency) and writes an empty discovery config for it | `services/ingest/tonightly_ingest/city.py`, `run-city.sh`, `supabase/migrations/20261206122000_pex_03_city_settings.sql`, tests | pex24 | build | server | A dry run for a second city (D8) from saved extracts prints counts and a config; Nairobi's output is unchanged against a saved copy | 0.5 | queued |

### Wave 3: ranking, personalisation and the Explore route (lane R)

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 131.30 | 4 | `pex30` | Plansy | 3 | `ranking.explore()`: the one request (when, where, kinds, for me or a Plan) with the shared windows, city time, the holiday rule, the mix rule and every hard limit. The feeds read the same windows. High risk (ranking SQL), cap 4 | `supabase/migrations/20261207120000_pex_04_explore.sql`, `packages/ranking/src/explore.ts`, `sql-tests/pex_001_explore_test.sql`, `test/db/explore.test.ts` | pex20, pex24, pex14 | build-plus | server | Fixed-clock cases (Tuesday 10:00, Friday 16:30, Saturday 23:30, Sunday 08:00 before a Monday holiday) return the right kinds; cancelled and ended never; no tonight event is dropped for its score; every older ranking test passes | 0.6 | queued |
| 131.31 | 4 | `pex31` | Plansy | 3 | Consent is the switch: the personalisation consent drives the ranking switch; location consent gates distance from me; the missing route to save onboarding taste | `apps/api/src/modules/consents/`, `apps/api/src/modules/users/` (taste route), `packages/contracts/src/people.ts`, tests | pex30 | build | server | Withdrawing consent gives the non-personal order in the next request (test); no location, no distance reasons; the taste route saves and reads back | 0.4 | queued |
| 131.32 | 4 | `pex32` | Plansy | 3 | Personalised events: learn from saves, Takes, plan wins, RSVPs, follows, hides and parsed Asks into an affinity per person; used in every window | `supabase/migrations/20261207121000_pex_05_affinity.sql`, `packages/ranking/src/affinity.ts`, tests | pex31 | build-plus | server | A person with 3 saved live-music items sees live music higher tonight; with consent off the order equals the non-personal order exactly; deleting the account deletes the rows; fixtures hold no real people | 0.6 | queued |
| 131.33 | 4 | `pex33` | Plansy | 3 | Weather and daylight: one worker job per city per hour at most, off by default; credit on the credits page; outdoor items rise when dry and fall in rain | `supabase/migrations/20261207122000_pex_06_city_context.sql`, `apps/api/src/worker/weather.ts`, `packages/ranking/src/context.ts`, tests | pex01, pex32 | build | server | Against saved forecasts: rain at 15:00 lowers an outdoor item; the job obeys the Expires header and names itself; with the switch off no call is made | 0.4 | queued |
| 131.34 | 4 | `pex34` | Plansy | 3 | "Why this": reason codes and sentences from facts, at most 2 on a card, the full list for the sheet, the privacy rules in section 3i | `packages/ranking/src/why.ts`, `test/why.test.ts` | pex33 | build | cloud, server | 40 table cases pass; a check proves each sentence's facts are in the row; no personal reason with consent off; no sensitive word in any sentence | 0.4 | queued |
| 131.35 | 4 | `pex35` | Plansy | 3 | `GET /explore`: contract, route, limits; each item has kind, sources, check time, trust label, why and buzz | `packages/contracts/src/explore.ts`, `apps/api/src/modules/explore/`, the route table line in `apps/api/src/app.ts`, tests | pex34 | build | server | Contract tests pass; the route-table test passes; a signed-out call gets the non-personal order; an item with no source is never returned | 0.4 | queued |
| 131.36 | 4 | `pex36` | Plansy | 3 | Better meaning search on the free route: the API reads its embedder from settings (today it is fixed to the simple one), so a small open model on our server can be switched on later | `apps/api/src/modules/places/discovery.ts`, `packages/ranking/src/embeddings/`, tests | pex35 | build | cloud, server | With no setting, results are unchanged; with a fake embedder endpoint, "somewhere chill" finds items tagged relaxed in the test world | 0.3 | queued |
| 131.37 | 4 | `pex37` | Plansy | 3 | Review waves 2 and 3 for correctness: matching, series, ended, explore, why | `.review/pex-w23-r1.md` | pex25, pex36 | review | cloud, server | No blocker or major left open | 0.3 | queued |
| 131.38 | 4 | `pex38` | Plansy | 3 | Privacy review: consent, affinity, reasons, deletion, fixtures, against the Kenya Data Protection Act notes in `docs/legal/` | `.review/pex-privacy-r1.md` | pex34 | review | cloud, server | No blocker or major left open; questions for the advocate listed | 0.2 | queued |
| 131.39 | 4 | `pex39` | Plansy | 3 | Data-rules review of every collector, old and new: robots.txt, no login, stop on a block, refused hosts, credit, takedown and purge on the new tables. Adds one test that tries to fetch each refused host | `.review/pex-data-rules-r1.md`, `services/discovery/tests/test_refused_hosts.py` | pex19, pex25 | security-review | server | The test passes; the takedown drill removes an item from Explore, search and Ask; no blocker or major left open | 0.3 | queued |

### Wave 4: Tilly (lane T) and screens (lane U)

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 131.40 | 4 | `pex40` | Plansy | 4 | Kit parts for both kits: the time switch, the kind chips, the why line, the why sheet, the source line | `packages/ui-native/src/explore/`, `packages/ui-web/src/explore/`, stories, tests | pex02 | build | cloud, server | A story and a test per state, light and dark; taps are at least the kit's minimum size | 0.4 | queued |
| 131.41 | 4 | `pex41` | Plansy | 4 | Explore on the phone: the Ask Tilly bar on top, the time switch, kinds, list or map on `GET /explore`, why line and sheet, honest empty states | `apps/mobile/src/features/explore/` | pex35, pex40, `pltrend` | build-plus | cloud, server | Screen tests: each window loads; an empty window says so and offers Ask; the why sheet shows sources; checked at phone size, light and dark | 0.6 | queued |
| 131.42 | 4 | `pex42` | Plansy | 4 | Explore on the web: the same, and the events page reads the shared windows | `apps/web/app/(consumer)/explore/`, `apps/web/app/(consumer)/events/`, `apps/web/src/consumer/lib/time.ts` | pex35, pex40, `pltrend` | build-plus | cloud, server | Page tests as `pex41`; the web's own "tonight" range is gone | 0.6 | queued |
| 131.43 | 4 | `pex43` | Plansy | 4 | Ask on the web calls Tilly: the streamed route, sources, trust labels, the "looking live" row; the page's own search is removed | `apps/web/app/(consumer)/ask/`, `apps/web/src/consumer/lib/ask.ts` | pex42 | build | cloud, server | The page shows Tilly's cards from the fixture stream with sources; quota is shown; tests pass | 0.4 | queued |
| 131.44 | 4 | `pex44` | Plansy | 4 | Tilly on the Explore request: `find_things` over places, events and things to do; the rules reader learns day, night, afternoon, "with kids", outdoors, date idea, free; city time replaces the fixed clock; a card with no source is dropped | `services/agents/src/finder/` (`rules.ts`, `query.ts`, `router.ts`), `src/tools/interfaces.ts`, `src/util/clock.ts`, `apps/api/src/modules/ask/catalog.ts`, a new eval suite | pex35 | build-plus | server | 80 new Asks (English, Swahili, Sheng) get the right window and kind 9 times in 10 by rules alone; the 1,060 older eval cases pass; Ask's "tonight" equals Explore's | 0.6 | queued |
| 131.45 | 4 | `pex45` | Plansy | 4 | Fresh pull: re-read the stored source pages of up to 4 results with our polite reader; drop or relabel what changed; send the change to the queue. No key, no model | `services/agents/src/live/fresh-pull.ts`, `apps/api/src/modules/ask/level1.ts`, tests | pex44 | build | cloud, server | A stored event whose page now says cancelled leaves the answer and is queued; social hosts are never called (a fetch spy proves it); at most 4 fetches and 4 seconds added | 0.4 | queued |
| 131.46 | 4 | `pex46` | Plansy | 4 | Open knowledge look-up for thin answers and for cities we have not loaded; cached a day; finds are "Found" and go to the queue | `services/agents/src/live/open-knowledge.ts`, tests with saved replies | pex01, pex45 | build | cloud, server | "Museums in [second city]" answers from saved replies with credit and links; at most 1 request a second per service; nothing is marked Verified | 0.4 | queued |
| 131.47 | 4 | `pex47` | Plansy | 4 | Your link, screenshot or poster in Ask: a normal page is read politely; a social link is shown, never fetched, and Tilly asks for a screenshot, which joins the poster queue | `services/agents/src/live/shared-link.ts`, `apps/api/src/modules/ask/reader.ts`, tests | pex46 | build | cloud, server | A social link causes no call to that site (fetch spy); a venue page with markup gives a card with its source; private addresses and login redirects are refused | 0.4 | queued |
| 131.48 | 4 | `pex48` | Plansy | 4 | Share to Plansy on the phone: the share sheet opens Ask with the link or image | `apps/mobile/src/features/ask/`, `apps/mobile/app.json` (share target only) | pex47 | build | cloud, server | A shared link lands in Ask in the test app; an image goes to the upload path; tests pass | 0.4 | queued |
| 131.49 | 4 | `pex49` | Plansy | 4 | Gap loop: Asks we could not answer (parsed request only) become a nightly gap list for the curator and the seed finder | `apps/api/src/modules/ask/` (gap export), `apps/admin/app/(console)/queue/` (a Gaps tab), tests | pex47 | build | server | 10 unanswered fixture Asks appear grouped by need and area; no words a person typed are shown | 0.4 | queued |
| 131.50 | 4 | `pex50` | Plansy | 4 | Official social for Tilly, on fixtures: `social_recent` reads posts already stored from named business accounts; a refresh of up to 3 accounts inside the rate budget. Off until Meta approves | `services/agents/src/live/social-recent.ts`, tests | `plsocial-fix1`, pex44 | build | cloud, server | On fixtures a venue's stored post about tonight appears as "Found on Instagram" with its link; with the switch off no call is made | 0.4 | queued |
| 131.51 | 4 | `pex51` | Plansy | 4 | Security review of Tilly's live paths: planted instructions in pages, links to private addresses, source integrity on cards, caps and breakers | `.review/pex-tilly-sec-r1.md` | pex47 | security-review | cloud, server | No blocker or major left open; each finding has a test | 0.3 | queued |
| 131.52 | 4 | `pex52` | Plansy | 4 | Review the screens against prototype v2 and the kit, at phone size, light and dark | `.review/pex-ui-r1.md` | pex41, pex42, pex43 | review | cloud, server | 9 out of 10 on the kit's bar; no blocker or major left open | 0.2 | queued |

### Wave 5: proof and paperwork

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 131.60 | 4 | `pex60` | Plansy | 5 | Admin: the "Same event?" view and the source health board | `apps/admin/app/(console)/queue/` (match view), `apps/admin/app/(console)/sources/` | pex12, pex17, pex49 | build | server | A queued pair shows both sources side by side with merge, keep apart, undo; the board shows each source's yield and last success | 0.4 | queued |
| 131.61 | 4 | `pex61` | Plansy | 5 | The coverage test: a tool compares a hand-made list of one Nairobi weekend with the hub and prints the scorecard | `ops/coverage/README.md`, `ops/tools/coverage.py`, a made-up sample list, tests | pex14 | build | cloud, server | On the sample it prints share covered, hours to live and wrong items per 100; the README tells a person how to make the real list | 0.3 | queued |
| 131.62 | 4 | `pex62` | Plansy | 5 | Second-city dry run on the server, data only: city pack, seed finder on 200 venue sites, an Explore request for Saturday | hand-over only; no code | pex25, pex30, pex10 | build | server | The hand-over gives counts of places, things to do, feeds found and a sample of 10 results; nothing is published | 0.3 | queued |
| 131.63 | 4 | `pex63` | Plansy | 5 | Bring the docs in line: feeds and ranking, discovery, the finder, screens, the source list; tracker and status | `docs/product/05`, `16`, `17`, `11`; `ops/sources/sources.csv`; `STATUS.md`, `TRACKER.md` | pex52 | scribe | cloud, server | Each doc matches what was built; the source list check passes | 0.2 | queued |

### Wave 6: held (each waits for Nilay or for Meta)

| Pri | Tier | ID | Project | Wave | What | Owns | After | Kind | Can run on | Done when | % | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 131.80 | 4 | `pex80` | Plansy | 6 | Switch on the ticketing readers Nilay allows; first-night check | `services/discovery/config/cities/nairobi.toml`, `ops/sources/sources.csv` | pex12 | build | server | One night run: events from each allowed site are live or queued with ticket links and credit; no blocked host | 0.2 | held: D1 |
| 131.81 | 4 | `pex81` | Plansy | 6 | Instagram Business Discovery live: load the account list, first week inside the real limits, hashtag leads | `services/discovery/config/`, `ops/accounts/` | `plsocial-fix1`, pex17 | build | server | A week of runs stays under the limits shown in the usage headers; posts become items or leads; personal accounts are never read | 0.4 | held: Meta App Review and business verification (decision 22) |
| 131.82 | 4 | `pex82` | Plansy | 6 | Live web search inside the free credit: gap searches at night; level 2 smoke test | settings only; a short runbook in `services/agents/` | pex49 | build | server | 20 live Asks answer with sources; spend is $0; the breaker trips at the set cap in a test | 0.3 | held: D4 |
| 131.83 | 4 | `pex83` | Plansy | 6 | A model for reading pages and for Tilly: install the local one, or point at the host Nilay picks; run the bake-off on the hard rules | settings; `services/agents` bake-off report | pex16, pex44 | build | server | The bake-off report names a pick per job; hard-rule cases pass; spend matches the decision | 0.5 | held: D3 |
| 131.84 | 4 | `pex84` | Plansy | 6 | First partner feed live | a settings file per partner | pex18 | build | server | The partner's events show with "via [partner]" and tracked links | 0.2 | held: a partner's yes (emails in `pex06`) |
| 131.85 | 4 | `pex85` | Plansy | 6 | Newsletter intake: parse event emails from a team inbox into the queue | `services/discovery/src/discovery/adapters/inbox.py`, tests | pex18 | build | cloud, server | Saved emails become queued events with the sender as source; no personal addresses are stored | 0.4 | held: D10 |
| 131.86 | 4 | `pex86` | Plansy | 6 | Official ticketing API adapters for the first city outside Kenya | `services/discovery/src/discovery/adapters/ticket_api.py`, tests | pex25 | build | cloud, server | Saved API replies load as events with credit; limits are obeyed | 0.4 | held: D8, D11 |
| 131.87 | 4 | `pex87` | Plansy | 6 | "Connect your Instagram, Facebook Page or TikTok" in the venue claim flow | `apps/web/app/(venue)/` (connect step), `apps/api/src/modules/` venue routes | `b44v`, `plsocial-fix1` | build-plus | server | On Meta's test accounts a venue connects and its posts arrive as trust-1.0 items; disconnect removes them | 0.6 | held: Meta App Review; `b44v` merged |

**Size.** Waves 1 to 5: 49 rows, about 19% of a week's usage in total [E]. Wave 6: 8 rows, about 3%.

**Order that gives a visible result soonest:** `pex04` and `pex10` to `pex11` (events start flowing), `pex05` with `pex20` to `pex22` (things to do), `pex30` to `pex35` (the Explore request), then `pex41`, `pex44` and `pex45` (the screen and Tilly).

## 6. Open decisions for Nilay

| # | Decision | Options | Recommended | What waits for it |
| --- | --- | --- | --- | --- |
| D1 | The ticketing sites. The readers are built and off. robots.txt allows all three. Mookh's terms bar copying without written consent. Ticketsasa's and Quicket's terms could not be read by a session | (a) Send the partner emails now; switch on Ticketsasa and Quicket once you have read their terms yourself in a browser; Mookh only with written consent. (b) All off until a partner says yes. (c) All on at your own risk (`plan/10` option F) | **(a)** | `pex80`. This is the biggest single source of paid Nairobi events |
| D2 | Meta business verification and App Review (decision 22 said start under Jenga Labs). Where does it stand? | Start now / later | **Start now.** It is free and slow, and all lawful social waits on it | `pex81`, `pex87`, live `pex50` |
| D3 | A model for reading pages while nothing is paid | (a) Rules only, as now. (b) A small open model on our own server at night: free, slow, about 60 pages a night [E]. (c) A free tier at a model host: free, but you must create the account, and only public page text is sent [U]. (d) Wait for launch | **(b) now**, (c) if you are happy to create a free account. Tilly stays on rules until the beta budget | `pex83`; pages without markup; poster reading |
| D4 | The Brave search key. Free credit of $5 a month [V], but Brave asks for a card [V]. Sprint item N-18 said create it on 3 Jan | (a) 3 Jan as planned. (b) Now, with a $0 top-up. (c) Never; rely on the hub and the key-free look-ups | **(a)**. The key-free look-ups come first anyway | `pex82` |
| D5 | Where the new parts sit. Decision 42 put the feed on Today | (a) Explore gets the Ask Tilly bar, the time switch (Now, Today, Tonight, Weekend, pick a day) and kinds; Today keeps the feed. (b) Put the time switch on Today instead. (c) Both | **(a)** | `pex40` to `pex42` (the spec row can assume (a)) |
| D6 | "Things to do" as a new kind of item beside places and events. Family, Culture and Wellness were planned for V1; day activities need part of them at the beta | (a) Yes, now, for Nairobi: about 120 by hand plus open map data. (b) Places only, with day-part tags. (c) Later | **(a)** | `pex05`, `pex20` to `pex24`; "things to do in the day" |
| D7 | Personalisation consent wording. One switch exists. New signals join it: saves, plans, RSVPs, friends going, what you asked Tilly | (a) One switch, clearer words, advocate checks the words (decisions 12, 21). (b) A switch per signal | **(a)** | `pex32` goes live only after the words are approved; it can be built and tested before |
| D8 | The second city for the "any city" dry run (data only, no launch) | Mombasa / Kampala / a city outside Africa | **Mombasa**: same country, calendar and currency | `pex25` test, `pex62`, `pex86` |
| D9 | Foursquare's open place list needs a free sign-up | Sign up / skip | **Skip** unless the 10 Jan coverage test shows a gap | Nothing now |
| D10 | A team inbox that subscribes to newsletters | An alias on the Plansy domain when it exists / a free mailbox now / skip | **When the domain exists** (decision 25) | `pex85` |
| D11 | Free keys for other cities and signals (Ticketmaster; later a video platform's official API) | Create when the first city outside Kenya is picked / now | **When the city is picked** | `pex86` |

**Also confirm:** every founder's-risk option in `plan/10` section 11 (A to H) stays off. This plan switches none of them on.

## 7. Risks and how each is reduced

| Risk | How it is reduced |
| --- | --- |
| The hub stays thin because feeds and markup are rare on Nairobi sites | The seed finder measures it in week one. The backstops are the partner emails, weekly programmes, our own things-to-do list, posters and Tilly's key-free look-ups. The coverage test (`pex61`) shows the real number |
| Social expectations are higher than the lawful routes can meet | Said plainly in the summary. Posters and shared screenshots cover part of the gap. Venue connections cover more over time |
| Meta's review is slow or refused | Nothing in waves 1 to 5 depends on it |
| A site objects to being read | Facts and links only, credit, the 24-hour takedown, a per-domain stop that exists, and an offer of a partner feed |
| Wrong times or dead events hurt trust | Never publish on disagreement, re-checks, ended sweep, fresh pull at question time, report button |
| Personalisation breaks the privacy law or feels creepy | Consent is the switch; reasons are plain and can be turned off; no sensitive inference; privacy review; advocate checks the words |
| Page text steers Tilly | The reader has no tools; shape checks; a security review with planted pages |
| Free services change their limits or terms | Each is behind a switch; `pex01` records what we relied on and when; the store works without any of them |
| A local model slows the server that also runs build sessions | Night window only, a page cap, off by default; hosted model at launch |
| Two rows edit the same file | Lanes run in order; each row names its files; migrations have fixed timestamps |
| The new schema or ranking SQL breaks older tests | Those rows are high risk with a higher review cap; every older test must pass in "Done when" |
| Cost creeps in | No queued row needs a key; paid switches are separate held rows; the daily budget breakers stay |
| Scope: 57 rows on top of the beta work | The order in section 5 gives a visible result after about 12 rows; waves 4 and 5 can slip without blocking the beta |

## Sources checked for this plan (3 Dec 2026, logged out, no sign-up)

- Ticketmaster developer portal, getting started: 5,000 calls a day and 5 a second per key.
- MET Norway API terms of service: CC BY 4.0, identify the client, under 20 requests a second, obey Expires.
- Brave Search API page: $5 per 1,000 searches, $5 free credit a month, a card is asked for, storage only on a custom plan.
- Eventbrite platform API reference: public event search closed on 12 Dec 2019; events by organisation or venue remain.
- OpenStreetMap Foundation, Nominatim usage policy: 1 request a second at most, no autocomplete, cache results.
- Everything marked [P10] is from `plan/10-cheap-discovery-plan.md` (30 Nov). Everything marked [U] is for `pex01`.
