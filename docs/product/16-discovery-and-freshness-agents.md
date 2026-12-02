# 16. Discovery and freshness agents (the always-fresh hub)

This is the first core promise: **everything on tonight, in one place, always fresh** (`01`). AI agents keep finding venues and events, an AI check and a small human team verify them, and the app shows the facts with credit and a link to the original ticket or venue page.

Inputs: `knowledge/research/2026-11-29-always-fresh-hub-research.md`, `knowledge/research/2026-11-29-ask-anything-finder-research.md` (sections 3 and 5), `knowledge/research/2026-11-29-review-data-vendors.md`, and `knowledge/research/2026-11-29-venues-hospitality-business-discovery.md` (new venues, hospitality, business events).

## Founder decision and our line

- The founder has decided that discovery agents will use Google Maps data bought from a paid third-party vendor (`08`) and read public pages logged out: Instagram and Facebook business pages and events (through a vendor), venue websites, event pages and ticketing sites, alongside lawful sources (submissions, official APIs, open data). **He accepts the risk of the vendor data and of logged-out collection himself.** The risks are listed plainly below and in `12`.
- Our line, which does not move:
  - We never log in (with a real, fake or "burner" account) to collect data.
  - We never get around captchas, login walls, rate limits or IP blocks, and never buy "unblocker" proxy services.
  - We honour robots.txt and "no bots" notices on venue and ticketing sites.
  - We never read private WhatsApp groups, Communities or Status, and never read WhatsApp Channels without an official route. The only exceptions are for plans, never for discovery (decision 36, `07` rule 9): a Plansy-made Plan group that each member joins by their own yes (V1 at the earliest), and the hand-run desk test (WG-T), run by a person. Nothing from either is used to find places or events.
  - We store facts, not copies: no re-hosted posters, photos of people, captions or comments without permission.
  - Scraping infrastructure is kept separate from the official Meta developer app and the Plansy WhatsApp number.

## What the hub covers (category taxonomy)

The whole app uses one taxonomy (also in `03`, section P). Discovery agents tag every item with a category and sub-categories.

| # | Category | Examples | Launch |
| --- | --- | --- | --- |
| 1 | Food | Restaurants, cafés, street food, new openings, pop-ups, new menus, chef moves | MVP |
| 2 | Drinks | Bars, wine, craft beer, cocktail bars, rooftops, happy hours | MVP |
| 3 | Nightlife | Clubs, parties, DJ nights, live music, karaoke, comedy | MVP |
| 4 | Events | Concerts, shows, sports screenings, open mics, big festivals | MVP |
| 5 | Hospitality | Hotel brunches, day passes, pool days, staycations, hotel lounges | MVP (20–30 partner hotels) |
| 6 | Business | Expos, trade fairs, conferences, networking, tech meetups | MVP (curated feed) |
| 7 | Family | Kid-friendly places, markets, parks, family days | V1 |
| 8 | Culture | Art, galleries, theatre, cinema, cultural and food festivals | V1 (big festivals MVP under Events) |
| 9 | Wellness | Spas, gyms, yoga, run clubs, retreats | V1 (spas via partner hotels at MVP) |
| 10 | Getaways | Naivasha, Nanyuki, Diani, Maasai Mara; drive time and weekend length | V1 (months 3–6) |

Each item has one primary category plus cross-cutting tags: new, free, outdoor, budget band, group size, dress code, alcohol, accessibility, time (tonight, weekend, this month).

**Phasing (from the venues, hospitality and business research):** launch Nairobi with Food, Drinks, Nightlife and Events, plus food openings, 20–30 partner hotels (brunch, day passes, staycations) and a curated business feed. Getaways and venue self-serve submission come at months 3–6. Mombasa and Kisumu, direct hotel deals and organiser dashboards at months 6–12.

**Venue changes are first-class items**, not just events: new opening, opening soon, pop-up, new menu, new chef, renovation, temporary closure, permanent closure, moved.

## Sources

Ordered by risk, lowest first. Each source has a risk tier, a schedule and an owner on the ops team.

| # | Source | What we get | How | Risk tier |
| --- | --- | --- | --- | --- |
| S1 | Promoter, venue and creator submissions | Events, openings, deals | "Submit" form (J2), email intake, posters forwarded to the Plansy WhatsApp number | Low (consented) |
| S2 | Claimed venues and connected Instagram accounts | Posts, events, hours, menus | Venue portal (K0); Instagram Graph API with the account's permission | Low |
| S3 | Instagram Business Discovery (official API) | Public posts and captions of known business and creator accounts | From our connected business account; rate limited | Low |
| S4 | Structured event markup on venue and ticketing pages | Title, date, venue, price, ticket URL | Read schema.org Event JSON-LD; robots.txt respected | Low to medium |
| S5 | Ticketing and listing platforms (Quicket, Mookh, Ticketsasa, Hustlesasa, Luma Nairobi, Eventbrite public pages, Myjiji) | Events with ticket links | Partner feeds where agreed; otherwise listing pages read politely, robots.txt respected | Medium |
| S6 | Venue websites and menus | Hours, menus, events pages, openings | Page fetch, change detection, extraction | Medium |
| S7 | Google Maps data via a vendor (`08`) | New venues, closures, ratings, hours | Vendor bulk pull and monthly refresh | Medium to high (founder's risk) |
| S8 | Instagram and Facebook public pages via a vendor | Posts and events from a curated list of 300–500 Nairobi venue, promoter and media accounts | Scheduled logged-out collection by a vendor (Apify-type), daily | High (founder's risk) |
| S9 | News, city guides, tourism board, EatOut, media listings | Openings, festivals, big events | Search and fetch; facts only | Low to medium |
| S10 | Web search for gaps | Anything new, hospitality and business events | Search API (Brave; Serper behind a switch) plus page reading | Low to medium |
| S11 | User signals | New places users mention, ask for or check in at | Finder write-back (`17`), reviews, "add a missing place" | Low |
| S12 | TikTok and X | Trend signals; event mentions | Signals only, embeds of specific links; no bulk collection at MVP | Medium |
| S13 | Business and conference venues | Expos, conferences, meetups | Luma, meetup pages, venue (KICC, Sarit Expo Centre) calendars, chambers of commerce | Low to medium |
| S14 | Partner hotels (MVP) | Brunches, day passes, staycation deals, spa offers | 20–30 partner hotels' own pages and offers sent to us; Booking.com affiliate links for stays (apply early) | Low |
| S15 | Luma city iCal feeds and organiser sites | Tech and community events | iCal feeds (official, cheapest legitimate source); schema.org markup on organiser pages | Low |
| S16 | Chambers, embassies, associations (KNCCI, KAM, KEPSA, AmCham, EU) | Networking, trade missions, summits | A team inbox subscribed to their newsletters; emails parsed | Low |
| S17 | Event aggregators (10times and similar) | The long tail of conferences | Leads only, then confirm and cite the organiser's own page | Medium |
| S18 | Press, mall, hotel and chain pages | New openings, "coming soon" | Page diffs; press search | Low |
| S19 | Google Places grid scan | New place IDs and status flips (opened, closed) | Weekly scan per neighbourhood (4–6 at launch) via the vendor or Places API | Low (API) to medium (vendor) |

Fieldwork before launch: a list of the top 150 Nairobi venues and 50 promoters with the channel each uses for announcements and how far ahead. This list sets the S8 collection budget.

## Recurring events table

Many big events repeat at near-fixed dates (Nairobi International Trade Fair, Africa Tech Summit, AmCham Business Summit, Nairobi Restaurant Week, annual festivals). A **recurring-events table** holds each series with its usual month, venue and organiser, so the app can show "Expected in February, date not confirmed" months before the new edition is announced, and the agents know when to look for the announcement. Business events are re-checked 14 days and 3 days before, because dates move.

## New-venue detection

1. **Candidates** from: the weekly Places grid scan (new place IDs, status flips), social and press "opening", "soft launch", "pop-up" posts with a venue name and date, and diffs on mall, hotel and chain pages.
2. **Match** each candidate to a known venue (name, coordinates, phone) so a renamed or re-owned place is not called "new".
3. **Score**: the confidence formula below, with **two or more independent signals** needed before a venue is shown as new.
4. **Human check always** for "opening soon" items, closures (they hurt the venue; two signals needed), pop-ups and chef moves. A call or WhatsApp to the venue is the strongest check.
5. **Dated claims** ("opens 5 Dec") show the source and are re-checked 48 hours before the date.
6. **Closures:** status flip to permanently closed plus a "closed" post, or no activity for 60 days; human confirms; the page stays and says "Closed".

## Schedule

| What | How often |
| --- | --- |
| S1, S2 submissions and connected accounts | Real time (webhooks or every 15 minutes) |
| S3, S8 curated social accounts | Every 6 hours Thursday to Saturday; every 12 hours other days |
| S4, S5 ticketing and event pages | Every 6–12 hours; extra hourly pass for events in the next 36 hours |
| S6 venue websites | Weekly for the top 2,000 venues; monthly for the rest; on change |
| S7 vendor venue refresh | Monthly (ratings, counts, status); new-venue sweep monthly by area |
| S9, S10 news and web search gaps | Daily, driven by the demand log (unanswered finder requests) |
| Freshness re-checks | See "Cancelled, moved and sold out" |
| Thursday and Friday afternoon | Pre-warm "this weekend" by re-checking every weekend event once |
| Places grid scan | Weekly per neighbourhood |
| Partner hotel offers | Weekly, and on expiry dates |
| Luma iCal, newsletters | Daily |
| Buzz label (`19`) | Hourly SQL pass over what the adapters above already wrote; no extra fetches. Run by the warehouse worker (`buzz-hourly`) |

## Extraction

One schema for events and one for venue changes. A cheap model does the first pass; a stronger model is used when confidence is low or a poster is hard to read. JSON-LD is parsed by code without a model.

### Event fields
| Field | Notes |
| --- | --- |
| title | Our own short title if the original is long |
| category, sub-categories | From the taxonomy |
| start and end date and time, time zone | Resolve "this Friday" against the post date |
| venue | Matched to a place in our database; new venue goes to the queue |
| area | From the venue |
| price | Tiers in local currency; "free entry"; "free before 10pm" |
| ticket URL | The original ticket or booking page |
| organiser or promoter | Business name only |
| performers | Artists or speakers, by stage name |
| age limit | 18+, all ages, family |
| dress code, door policy | Where stated |
| status | Scheduled, sold out, cancelled, postponed, moved |
| source URL(s) | Every place we saw it |
| poster | Stored as a link to the source only, unless the promoter supplied it |
| short description | Written by us (one or two lines), never copied |
| evidence | A short quote or the field's location in the source, per field, for the human check |
| confidence | Per field and overall |

### Venue change fields
Type of change (opening, opening soon with date, pop-up with dates, new menu, temporary or permanent closure, moved), place, date, source URL, evidence, confidence.

## De-duplication

1. Same venue (place ID) and start time within 3 hours, and title similarity above 0.7, or embedding similarity above 0.85: same event.
2. Same ticket URL: same event.
3. Events spanning days (festivals) are one event with sessions.
4. Recurring events (every Tuesday jazz) are one series with dated instances.
5. The merged event keeps every source as "Also seen on ...". The most reliable source wins each field (claimed venue > ticketing page > structured markup > social post > web page).
6. Venue de-duplication follows `08`.

## Confidence score

Each candidate gets a score from 0 to 1:

```
confidence = 0.30 × source_reliability
           + 0.20 × field_completeness
           + 0.20 × cross_source_agreement
           + 0.15 × ticket_or_venue_link_check
           + 0.15 × venue_known_and_verified
           − penalties
```

| Part | Meaning |
| --- | --- |
| source_reliability | Claimed venue or partner feed 1.0; ticketing page 0.9; structured markup 0.9; curated social account 0.75; venue website 0.75; news 0.7; web search result 0.5; user mention 0.4. Adjusted by each source's history of corrections. |
| field_completeness | Share of required fields present (title, date, time, venue, category). |
| cross_source_agreement | 1 if two independent sources agree on date, time and venue; 0.5 for one source; 0 if sources conflict. |
| link check | Ticket URL loads and mentions the event, or the venue page loads. |
| venue known | The venue exists in our database and is verified. |
| penalties | Date ambiguity 0.2; date more than 6 months out 0.1; price looks wrong 0.1; extraction model disagreed with the second pass 0.2. |

## Verification queue

| Confidence | What happens |
| --- | --- |
| 0.90 and above | **Auto-publish**, marked with its source. Spot-checked: humans review a random 5% sample daily. |
| 0.60 to 0.90 | **Human check** in the queue (O15). Target time: within 2 hours during verifier shifts (a daily day shift plus Thu–Sat evenings, `docs/business/01`, section 9) for events in the next 48 hours; same day otherwise. Wider cover is open decision OD-3. |
| Below 0.60 | Held; dropped after 7 days unless a second source raises it. |

Always human, whatever the score:
- "Opening soon" items, closures, pop-ups and chef moves.
- Business events with paid registration above a threshold, no named organiser or a brand-new domain (fake "summits" are a known pattern).
- A new source the first 20 times.
- A new venue.
- Anything 18+ with explicit imagery, anything that looks like a private party, and anything aimed at children.
- Free events at new venues (a common scam pattern).
- Events asking for payment to a personal M-Pesa number.
- Business events claiming partnerships with government bodies or big brands.

### The human team
- Tools: side-by-side view of the source and the extracted fields, one-tap approve, edit, merge or reject, and "message the organiser" to confirm.
- Workload estimate (research): about **31 hours a week at launch**, rising to about **47 by month 6**, for new venues and closures, partner hotel offers, business events, source upkeep, partner outreach (8–15 of those hours) and quality sweeps (venues research); plus about **15–20 hours** for the events queue, takedowns and reports (hub research). With overlap, plan for about **45 hours a week at launch and 60 by month 6**: two verifiers (steady case) or one verifier plus the founder (fun-project case).
- Each reviewer's decisions train the source reliability numbers.

## Cancelled, moved and sold out

| Check | When |
| --- | --- |
| Re-fetch the ticket page and the source post | Daily for events in the next 7 days; every 3 hours on the day; hourly in the 6 hours before start |
| Look for "sold out", "cancelled", "postponed", "moved to", "new date", a 404, or a removed post | Each re-fetch |
| Venue or promoter edits | Real time |
| User reports ("it was cancelled", "it's packed") | Real time; two trusted reports mark it "reported cancelled, checking" |
| Plan link | If an event in a group plan changes, the plan manager agent (`07`) tells the group at once and offers re-plan |

On cancel: hide from feeds, keep the page with "Cancelled" for 7 days, tell people who saved it. On sold out: show "Sold out (checked 2h ago)" and any official resale link. Stale rule: an event in the next 3 days whose sources have not been re-checked for 48 hours shows "Not re-checked yet" and drops in ranking.

## Popularity signals for the buzz label (B46)

The same fetchers that find events also bring the outside signals behind the buzz label (H15, spec in `19`). No new collection is built for buzz: each adapter writes what it already sees, as counts, through `ranking.record_buzz()` (service key only).

| Adapter | What it writes | Source family |
| --- | --- | --- |
| Instagram Business Discovery (curated list, after App Review) | Posts by **other** accounts that tag or name a venue or event (a mention); likes and comments on the venue's own posts (engagement); posts marked as paid partnerships flagged paid | Instagram |
| Connected Instagram, Facebook Page, TikTok (with the venue's consent) | The venue's own posts and their engagement, flagged as self | That platform |
| Instagram hashtag search (30 a week) | Post counts for an event's hashtag | Instagram |
| Ticket pages and partner feeds (re-checks above) | "Few left", a tier sold out, an extra date added | Ticketing |
| News, blogs, city guides | One mention per outlet per day | Press |
| Poster queue (WhatsApp) | How many different people forwarded a poster for the event that day (a count, never a number) | WhatsApp |

Rules for adapters:
- An outside account is stored as a keyed fingerprint, never a handle. The post or page link is kept for credit and shown on the buzz sheet.
- The adapter marks an observation **suspect** when likes run far above the account's normal for its follower count, followers jump overnight, or many new accounts engage. Suspect rows never count.
- Self-posts (the venue or promoter about itself) and paid partnerships are flagged; they count at a low weight and never as mentions.
- Nothing logged in, no personal accounts, no Stories, no private groups (our line above). Google counts are never used.
- A source opt-out, pause or purge removes its buzz observations with everything else.

**The writer (built).** Ticket, press and poster signals go through `writeDiscoverySignals()` in `packages/ranking` (`19`, step 3). It shapes each row and keeps its source. It fingerprints the press outlet, keeps posters as counts, strips query strings from credit links, and refuses Instagram, Facebook and TikTok. Discovery calls it with what it already fetched; the writer fetches nothing.

## Credit, link back and what we store

- Every card and page shows "Found on [source]" or "From [venue]", the time we last checked, and a button to the original ticket or venue page. No ticket selling at first.
- Affiliate or referral tags on outbound links where a programme exists (O14), disclosed in the app. The research found affiliate income in Kenya will be thin at first; deals with local ticketers and ride apps matter more.
- Stored: facts (fields above), source URLs, fetch times, our own short description. Not stored without permission: posters, photos, captions, comments, faces, personal phone numbers.

## Takedown and opt-out (24 hours)

- Every listing has "Remove or correct this" for organisers, venues and creators. A public email address and a WhatsApp option for notices.
- Removal or correction within 24 hours, logged. Source-level opt-out ("never read my page") is honoured for all future runs.
- The reply to every takedown also offers a free claimed page; many organisers will prefer to be listed correctly.
- Legal notices go to the founder the same day.

## Cost estimate (Nairobi)

| Item | Monthly cost estimate | Notes |
| --- | --- | --- |
| Model extraction | $5–20 | About $1–4 per 1,000 events (research), plus posters and venue pages |
| Social collection of curated accounts (S8) | $15–30 | Vendor, about 300 accounts daily |
| Google Maps venue refresh (S7) | about $15 | See `08` |
| Page fetching and search | $20–50 | Firecrawl or Jina plus a search API |
| Hosting, queues, storage | $20–50 | |
| Human verification and outreach | about 45 hours a week at launch, 60 by month 6 (see above) | The largest cost; set in the business plan |

## Risks, stated plainly

| Risk | Likelihood | Impact | What we do |
| --- | --- | --- | --- |
| Instagram, Facebook or a site blocks our vendor or IPs | High | Low to medium (lose a source for a while) | Two vendors, many sources, yield monitoring, consented access as the long-term route |
| Cease-and-desist from a ticketer, venue or platform | Low to medium; rises with size | Medium | Facts only, credit and link back, 24-hour takedown, offer a partnership |
| Meta suspends our official developer app or WhatsApp number because of scraping | Low to medium | High | Strict separation of infrastructure; official app used only for consented access |
| Google acts on vendor-sourced Maps data | Low to medium | Medium to high | See `08` |
| Copyright complaint over a poster or photo | Medium | Low to medium | No re-hosted posters without consent |
| App store removal after a complaint | Low | High | Clean takedown process; listed contact; no copied images or review text in markets where it is switched off |
| Kenya Data Protection Act (people in photos, promoters' personal numbers) | Medium | Medium to high | Business data only, no faces, no personal numbers, ODPC registration, legal review |
| Computer Misuse and Cybercrimes Act 2018 (unauthorised access) | Low if we never log in or bypass blocks | High | Never log in or bypass; legal review of S5, S6, S8 |
| EU database right and contract law (later markets) | Higher in Europe | Medium | Partner feeds only in Europe |
| Wrong listings ("the event wasn't on") | High without checks | Severe for trust | Confidence thresholds, human queue, freshness stamps, re-checks, report button |
| Prompt injection from scraped pages | Medium | Medium | Page text treated as data; extraction step has no tools; output schema checked |

The founder's risk acceptance should be written down and dated in the company files, and a Kenyan lawyer should review the final design before public launch.

## Metrics

Events live tonight, share of the hand-sampled "true list" we cover (target 90% in central Nairobi), time from first announcement to live in the app (target under 6 hours), correction rate per 100 listings (target under 3), share auto-published, takedowns per week, claimed venues and promoters, click-outs per active user.
