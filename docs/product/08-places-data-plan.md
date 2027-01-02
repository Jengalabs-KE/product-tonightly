# 08. Places data plan

Goal: every place in the world is in Plansy, with fresh ratings and reviews, at a cost a free consumer app can carry. Nairobi first.

Inputs: `knowledge/research/2026-11-29-market-data-booking-research.md` (section 2) and `knowledge/research/2026-11-29-review-data-vendors.md` (vendor prices as seen 29 Nov 2026). Prices below are list prices from those notes, not quotes. Nothing has been bought or signed up for.

## Founder decision (8 Dec 2026): free first

`DECISIONS.md` #46 (8 Dec 2026) sets the current plan. It follows Nilay's feedback of 8 Dec (F8): the app stays free, so the data must be nearly free. Nilay, 8 Dec: "Data: free sources plus Crawlee, Crawl4AI, Google Maps public pages, TikTok Creative Center, and Instaloader with my own account, which I'll log in myself on the server. I take the terms-of-service risk. And make sure our scraping and data pipeline of built and always refreshing"

Repo rule 1 in `CLAUDE.md` on `main` was changed on 8 Dec to match #46. This file follows it.

### Sources

- **Free sources first:** Overture Maps, OpenStreetMap, Foursquare open places data, venue claims, partner feeds and our own Takes.
- **Open-source scrapers, at Nilay's own risk:**
  - Crawlee and Crawl4AI for venue and event sites.
  - Google Maps public pages (places, hours, ratings).
  - TikTok Creative Center public trend pages.
  - Instaloader on **Nilay's own Instagram account**, which he logs in himself on the server. Agents never see or type his password. The job reads the saved session only.
- Nilay accepts the terms-of-service risk.
- The paid vendor bulk fill (option B below) is replaced by this decision. The B27 vendor import is built and **stays off**. Nothing paid is bought without Nilay (decision 40).
- Data Nilay collects with other tools of his own comes in through an import route. It gets a source tag, provenance, a kill switch, takedown and the review-text switch, like any source. The route is **planned, not built**; other parts of the build design and build it.
- Reviews: our own Takes, plus short credited reviews from a free API where its terms allow.
- The Google Places free allowance is used only if its terms clear it. The check is in `plan/18`, which is not on `main` yet.

### Guardrails (every source, every job)

1. Public pages only. The one exception is Instaloader on Nilay's own account.
2. No fake or bought accounts.
3. No CAPTCHA solving.
4. No paid unblocking and no proxies.
5. Slow request rates, with back-off.
6. A scraper stops on a CAPTCHA, a block or a login challenge. It does not try to get round it.
7. Store venue facts and trend counts only. Never store reviewers' or posters' names, handles or photos of people.
8. Every source has a source tag, provenance and a kill switch.
9. Credit sources.
10. Takedowns are honoured within 24 hours, from every source and cache.
11. Check each tool's LICENSE. Run AGPL tools as separate jobs.
12. The pipeline refreshes on its own schedule. A freshness check alerts when a source goes stale.

### For Nilay: the Google key risk

Scraping Google Maps pages breaks Google's terms. If Plansy also holds a Google Maps Platform key (option A), Google can **suspend that key**, and the maps and live Google data that use it. This is risk 1 below. You have accepted the terms risk. The key is a separate cost of that choice, so decide whether to hold both. See "Open points".

### What is built and what is not

Only what is on `main` counts as built. On `main` today: the discovery service (`services/discovery`, B26), which reads public event and venue pages and has a per-source purge (the kill switch), alerts and a cron-driven schedule that is switched on per environment; and the B27 vendor import, which is off. **Not on `main`:** the Google Maps, TikTok Creative Center and Instaloader jobs, the Crawlee and Crawl4AI jobs, the import route, and the weekly places jobs. They are planned in `plan/19` (2.5, 2.6, 2.9, 2.12 to 2.14). The job table below says which is which.

Open point (not decided here): `DECISIONS.md` #24 and #35 said the paid vendor is bought only if the 10 Jan coverage test shows the free path falls short. #46 does not say whether that fallback still stands. See "Open points" below.

## Rule T32: review integrity and photo consent

- **Paid placement never changes which Takes or reviews show.** A promoted place shows the same Takes and reviews as any other place. Promoted placements start in V2 (decision 20).
- **Photos:** venue-owned photos are credited to the venue and removed on request. No identifiable people appear in photos without their consent. Takes photos carry a consent field.

## Founder decision (29 Nov 2026): replaced in part by 8 Dec 2026

Status: **replaced in part** by the 8 Dec 2026 decision above (`DECISIONS.md` #46). It is kept as history. The paid bulk fill it describes is not the current plan, and B27 stays off. The option B safety rules below still apply to any imported source.

At the time, the founder decided to **bulk-fill places and Google reviews from a paid third-party Google Maps data vendor, at his own risk** (option B below). The lawful base (option A) runs alongside it. Licensed partners (option C) come later when we can pay.

History: on 29 Nov the line was that we never build our own scraper that gets around bot protection and never collect from logged-in pages. #46 replaced that on 8 Dec with the guardrails above.

The 29 Nov decision had three parts: (1) the paid vendor for Google Maps places and reviews (replaced on 8 Dec, B27 off); (2) logged-out discovery of public pages, such as Instagram and Facebook business pages, event and ticket pages and venue websites (`16`), which carries on; (3) lawful sources: Overture, OpenStreetMap, the Google Places API where used, venue claims, partner feeds and our own reviews, which carry on.

## The options side by side

| | A. Lawful base | B. Vendor bulk fill (replaced on 8 Dec; B27 off) | C. Licensed partners |
| --- | --- | --- | --- |
| What | Overture Maps + OpenStreetMap stored as our index; Google Places API called live by place ID for display with attribution (including Google's review summaries where offered); AI extraction from venues' own websites, menus and connected Instagram accounts (respecting robots.txt); venue-claimed listings; our own reviews (voice-note to text). | Buy a one-off pull of Google Maps places and reviews from a vendor (Apify first; DataForSEO for reviews; Outscraper's free tier for tests), then a monthly refresh of ratings and counts. | TripAdvisor Content API, Foursquare Places API, Yelp Places API under licence, with their attribution rules. |
| Coverage in Nairobi | Good for existence and location (to be measured); thin on ratings until our reviews grow; Google live fills the gap on screen. | High: what Google Maps shows. | TripAdvisor decent for restaurants and hotels; Yelp and Foursquare weak in Kenya. |
| Reviews | Our own; Google's shown live only. | Google review text and ratings stored (if text is switched on). | Licensed excerpts with attribution. |
| One-off cost (10,000 Nairobi venues) | Overture and OSM free. Mapping to Google place IDs: small (see costs). AI enrichment about $200. | About $75 with Apify ($15 places + $60 for 20 reviews each); reviews alone about $15 with DataForSEO. | Not priced; TripAdvisor has a free monthly call allowance on its self-serve plan (check). |
| Monthly cost | Google live calls depend on use (see costs). | About $15 a month to refresh ratings and counts (Apify). | Per call or per month, by contract. |
| Legal and platform risk | Low, if Google's display and caching rules are followed. | **High** (see below). | Low, inside the licence. |
| Can we keep the data? | Yes for Overture, OSM (with licence duties), our own and venue data. Google: only place IDs. | Contractually unclear; Google and reviewers can demand removal. | Only as the licence allows, usually not. |

**Recommendation from the product team (as of 8 Dec 2026):** build A first, because it is the base we keep forever. Google live calls only within the free allowance, and only if `plan/18` clears Google's terms. B was the founder's 29 Nov call; the 8 Dec free-first decision (#46) replaces it, and the B27 vendor import stays off. Any vendor data, if ever used, is switched on per field, per source and per market in one step. C when revenue allows.

## Risks of option B, stated plainly (they also apply to any scraped or bought import)

1. **Google's terms.** Vendors collect this data by scraping Google Maps, which Google's terms forbid. Google sued SerpApi over scraping in Dec 2025 (parts of the claim were dismissed in 2026; the case status is unclear). Buying from a vendor does not make the data licensed. If Plansy also holds a Google Maps Platform account (option A), Google's platform terms forbid using Google Maps content obtained outside its services, so Google could **suspend our API key** and our maps.
2. **Review text copyright.** Each review's text belongs to its author (licensed to Google). Copying and showing review text without permission is a copyright risk, separate from Google's terms. Ratings, review counts, hours and other facts carry much less risk than text.
3. **Personal data.** Reviewer names and photos are personal data under the Kenya Data Protection Act 2019 and GDPR. Those people never agreed to be in Plansy. **We do not store reviewer names, photos or profile links from vendors.** Reviews are shown as "A Google Maps reviewer".
4. **Takedown risk.** Google, a reviewer or a venue can send a legal notice. Apple and Google Play can remove an app for using content without rights; Google runs Play. A forced removal of all vendor data must not break the app.
5. **Vendor risk.** Vendors change prices, break, or are shut down by lawsuits. Data quality is not guaranteed.
6. **Trust.** Our promise is honest data. Showing copied reviews as if they were ours would break that.

## How we use vendor and other imported data (these rules apply to any imported source)

| Rule | Detail |
| --- | --- |
| Vendor adapter | One import interface; each vendor is a plug-in that maps its fields to ours. Swap Apify for DataForSEO, Outscraper or Mindcase by config. B27 is built and off. No vendor is bought (decision 40). |
| Provenance on every field | Each stored value carries source, vendor, fetch date and licence class. Any source can be purged in one job (kill switch) without breaking places that have other sources. |
| Review text switch per market | `vendor_review_text` = on or off per country. Default **off** for EU, UK and US; Kenya is the founder's call (recommended: off at public launch, on in closed beta). When off, we keep only rating, count and date range. |
| Facts preferred | Always keep: Google place ID, rating, review count, rating spread, hours, price level, categories, "permanently closed" flag. Treat photos as links only, never re-host; recommended off (Google photo links expire and hotlinking is risky). |
| No reviewer identity | Strip names, photos, profile links and reviewer IDs on import. |
| Short excerpts only | If text is on: show at most 300 characters per review, at most 5 reviews per place, with "Read more on Google Maps" link. |
| Clear label | "Google rating 4.4 (1,210), via third-party data, checked 12 Nov". Never called a Plansy rating. |
| Never blended | Vendor ratings never enter our own Plansy score. In group scoring (`04`), Q may use the vendor rating only as a weak prior that fades as our own reviews grow (weight 1.0 at 0 Plansy reviews, 0 at 30). |
| Takedown in 24 hours | Any notice from Google, a reviewer or a venue: remove the item within 24 hours; whole-source purge ready within 24 hours. |
| Fade out | Plan to replace vendor review text with our own reviews and venue data within 12 months. |
| Record | Keep the purchase record, vendor terms and dates in the company files, not in git. |

## The place data model

One `place` record with many `sources`. Our own ID is permanent; others are cross-references. Vendor entries in this table apply only if B27 is switched on, and B27 is off.

| Field | Main source | Other sources | Stored? | Licence note |
| --- | --- | --- | --- | --- |
| tonightly_id | Ours | | Yes | Ours |
| google_place_id | Google API match or vendor | | Yes | Google allows storing place IDs indefinitely |
| overture_id, osm_id, fsq_id | Overture, OSM | | Yes | Keep attribution |
| name | Venue claim | Overture, OSM, vendor | Yes | Google-sourced names: keep the vendor copy only under option B rules |
| category and type | Overture | OSM, vendor, AI from site | Yes | |
| location (lat, lng), address | Venue claim, Overture, OSM | Vendor | Yes (ours/open) | Google-sourced coordinates may be cached only 30 days under platform terms; we rely on open coordinates |
| area / neighbourhood | Ours (from geometry) | | Yes | |
| phone, WhatsApp, website, Instagram | Venue claim | Overture, OSM, vendor, venue site | Yes | |
| opening hours | Venue claim | Venue site, OSM, vendor, Google live | Yes (ours/open/vendor) | Google live values shown, not stored |
| status (open, temporarily closed, closed) | Venue claim, user reports | Vendor, Google live, freshness agent | Yes | |
| price per head (KES band) | Our reviews, venue claim | Menu prices, vendor price level | Yes | |
| menu (dishes, prices) | Venue claim | AI extraction from venue's site and menu photos | Yes | Venue content with consent; public menus as facts |
| allergens and diet per dish | Venue claim only | | Yes | Never inferred as safe by AI; AI may only say "may contain" |
| tags | Our reviews | AI from venue's site | Yes | |
| photos | Venue uploads, our users | Venue site (with consent), Overture links | Yes (ours) | No re-hosting of Google photos |
| Plansy rating and criteria | Our reviews | | Yes | Ours |
| Google rating, count | Google live (A) | Vendor (B27, off) | Vendor copy only under these rules, and only if B27 is switched on | Label the source |
| Google reviews and review summary | Google live (A) | Vendor text (B27, off; per-market switch) | A: never; B: excerpts only, if B27 is switched on | Attribution required for live |
| TripAdvisor rating | Partner API (C) | | As licence allows | |
| booking method | Venue claim | AI from site, ops | Yes | |
| events link | Discovery agents (`16`) | | Yes | |
| safety and comfort tags | Our reviews, venue checklist | | Yes | |
| last_verified per field | Ours | | Yes | Drives the freshness line (C10) |
| confidence | Ours | | Yes | From the verifier (`16`) |

## Loading the base (A)

1. Pull Overture Places for Kenya (and later each city) and OSM for Nairobi. Keep each record's source licence.
2. De-duplicate (below) into our place records.
3. Match each record to a Google place ID. Use a Google ID lookup only if Google's terms clear it (`plan/18`, not on `main` yet). The vendor pull (B27) stays off.
4. Hand-verify the top 500 Nairobi venues (restaurants, bars, clubs, event venues) in the first month, as the research advised.
5. Invite those venues to claim (`10`).

## Freshness: how places stay current

| What | How often | How |
| --- | --- | --- |
| Overture | Weekly job (#46, `plan/19` 2.12); each monthly release brings new data | Diff by ID; new, changed, removed go to the verifier. |
| OSM (Kenya) | Weekly job (`plan/19` 2.12); daily replication diffs were the earlier plan | Replication diffs for our area. |
| Foursquare open places | Weekly job (`plan/19` 2.12) | Diff by ID. |
| Google Maps public pages | Schedule set in the build | Hours, status and ratings from public pages; stops on a block. |
| Events (venue and ticket sites) | Daily (`plan/19` 2.12) | Crawlee and Crawl4AI; see the job table. |
| Trends | Hourly (`plan/19` 2.12) | TikTok Creative Center and Instaloader; counts only. |
| Vendor ratings and counts (B27, off) | None while B27 is off | Not scheduled. |
| Hours and status | Weekly for top 2,000; monthly for the rest | Freshness agent checks venue site and connected Instagram; Google live on page open (shown, not stored). |
| Menus | Monthly, and when the venue's site changes | Page hash; when changed, re-extract and ask the venue to confirm. |
| Events at a venue | See `16` | Discovery agents. |
| User reports (C11) | Real time | "Closed", "moved", "wrong hours" from 2 different trusted users marks the field "disputed" and queues a check; 3 marks "probably closed" until checked. |
| Venue reports | Real time | Claimed venues' edits publish at once (logged). |
| Silence signals | Weekly | No check-ins, bookings or views for a normally busy venue for 60 days: queue a check. |

Every page shows "last checked" (C10). Fields older than their target (hours 30 days, menu 90 days, status 60 days) show "may be out of date".

## Photos

Most places have no photo yet. A place shows a photo only when we have the right to show it. Otherwise the "No photo yet" art stays. We never use a stock picture (plan/17 T2 and T32, plan/18).

Where a photo may come from, in the order the page shows them (at most six):

1. **The claimed venue.** An owner or manager of a place with a verified claim uploads it and ticks "This is our photo, we may share it, and anyone who can be recognised in it agreed." Credit: the venue's name.
2. **The venue's own website**, only with the venue's written yes, recorded with the date and the page it came from. Credit: "<venue> website". No downloader exists yet; nothing is copied or hot-linked until one is built and the venue has said yes.
3. **Takes**, only when the author ticked "I may share these photos, and the people who can be recognised in them agreed." Off by default. A photo added later is shared only if the author ticks again. Only public, live Takes from the last 90 days. Credit: "From a Take", never the author's name, handle or account.

The rules:

- **Consent.** No photo shows without a recorded consent: the venue's tick, the venue's written yes, or the author's tick.
- **No identifiable people without consent.** Whoever gives consent confirms that the people who can be recognised agreed.
- **Credit.** Every photo carries its credit line on the page.
- **Removal within 24 hours.** The venue can remove its photos at any time. A Take's author can untick or delete the Take; the photo leaves the place page at once. A takedown request is honoured within 24 hours; the file is deleted and the removal is recorded.
- **No Google photos.** No photo from Google is stored or shown, from any source.
- **Paid placement never changes which Takes, reviews or photos show, or their order.**

## Pipeline jobs: schedule, kill switch and freshness alert

One job per source (`plan/19` 2.12 to 2.14). Schedules come from `plan/19`. Where no switch name or threshold is decided or in the code, the table says "set in the build". Every freshness threshold below is **proposed**. Every scraped job also stops on a CAPTCHA, a block or a login challenge (guardrail 6). The server disk stays under 80%, and each job has retries and an alert on failure (`plan/19` 2.12).

| Job | What it takes | How often | Source tag | Kill switch | Freshness alert | Notes (built or not) |
| --- | --- | --- | --- | --- | --- | --- |
| Overture | Places for Kenya: IDs, names, categories, coordinates | Weekly | Set in the build | Per-source purge (`discovery purge-source` exists on `main` for the discovery sources); switch name set in the build | Proposed: stale after two missed runs | The weekly job is not built as such. Overture is the base index (option A). |
| OpenStreetMap | Places for Nairobi, with ODbL attribution | Weekly | Set in the build | As above; set in the build | Proposed: stale after two missed runs | Not built as a #46 job. |
| Foursquare open places | Places, open data only | Weekly | Set in the build | As above; set in the build | Proposed: stale after two missed runs | Not built as a #46 job. |
| Venue and event sites, with Crawlee and Crawl4AI | Event dates, prices, links, venue facts from public pages | Daily | Set in the build | Per-source purge; set in the build | Proposed: stale after two missed runs | The discovery service on `main` already reads public pages nightly. The Crawlee and Crawl4AI jobs themselves are not built. Robots.txt and terms are respected. |
| Google Maps public pages | Place facts, hours and ratings. No review text and no reviewer names. | Set in the build | Set in the build | Set in the build | Proposed: stale after two missed runs | Not built. Headless browser, no login. Key-suspension risk above. |
| TikTok Creative Center public trend pages | Trend counts only | Hourly | Set in the build | Set in the build | Proposed: stale after two missed hourly runs | Not built. The build must check that Kenya is listed on TikTok Creative Center. If it is not, the doc and the app say so. |
| Instaloader on Nilay's own account | Hashtag and trend counts. People's names, handles and photos are dropped before storage. | Hourly | Set in the build | Set in the build; Nilay can also log the session out | Proposed: stale after two missed hourly runs | Not built. Nilay logs in himself on the server. The job reads the saved session and never handles the password. A login challenge stops the job. |
| Venue claims | Facts the venue enters itself | Real time | Set in the build | Per-source purge | Not a scheduled source. Silence signals apply (see above). | Not scraped. Claim flow is in `10`. |
| Partner feeds | Feeds partners give us | Per feed, set in the build | Set in the build | Per-source purge | Proposed: stale after two missed deliveries | Not scraped. |
| Plansy Takes | Our own reviews | Real time | Ours | Not applicable (ours) | None | Not scraped. Never changed by paid placement (T32). |

A freshness check that alerts when any source goes stale is part of `plan/19` 2.14. The discovery service on `main` already raises alerts for blocked or empty sources and a stopped schedule. The check across all #46 jobs is not built.

## De-duplication

1. Candidate pairs: within 100 m (300 m for large venues like malls), or same phone, website, Instagram handle or Google place ID.
2. Score: name similarity (after removing words like "restaurant", "bar", "Nairobi"), distance, phone match, website match, category match.
3. Above 0.9: merge automatically. 0.6–0.9: human queue (O15). Below 0.6: keep separate.
4. A merge keeps all source IDs and can be undone.
5. Special cases: venues inside hotels and malls (several places at one address); chains (same name, different branches); a venue that changed name (same phone, same place).

## Costs at 10,000 and 100,000 monthly users

Assumptions: Nairobi has about 10,000 relevant venues (to be measured); 100,000 users means several cities with about 50,000 venues. Each monthly user opens about 8 place pages a month. Google live data loads only when the user taps "Google reviews" (about 15% of page views). Maps in the app use free native map SDKs or open map tiles. Travel times use a self-hosted open routing engine with time-of-day traffic factors, and a paid routes API only for the final shortlist of a plan.

| Item | 10,000 users / month | 100,000 users / month | Notes |
| --- | --- | --- | --- |
| Overture + OSM | $0 data; about $20 hosting | about $100 hosting | |
| Vendor one-off fill (B) | about $75 once (10,000 venues, 20 reviews each) | about $375 once (50,000 venues) | Apify prices, 29 Nov 2026. Not spent while B27 is off. |
| Vendor monthly refresh (ratings, counts) | about $15 | about $75 | Not spent while B27 is off. |
| Google live on tap (A) | about $275 (12,000 calls; 1,000 free) | about $3,000 (120,000 calls; volume discount may lower it) | Place Details Enterprise + Atmosphere, $25 per 1,000 |
| Google live on every page view | about $2,000+ | about $20,000 | Not recommended |
| AI enrichment and menu extraction | about $200 once, then about $50 | about $1,000 once, then about $250 | Estimate: a few US cents per venue |
| Routes API for plan shortlists | about $50 | about $500 | Estimate; check current price |
| Discovery agents (`16`) | see `16` | see `16` | |
| **Total, recommended setup** | **about $400 a month + $275 once** | **about $4,000 a month + $1,400 once** | Excludes discovery, messaging and AI chat. Includes the vendor rows above, which are not spent while B27 is off. Not recalculated for the 8 Dec decision. |

The business model (`docs/business/02`) uses different usage drivers (20 page opens per user, 2% of them tapping Google reviews, a $50 monthly cap at first), which gives about $100 a month at 10,000 users. Use the business figures for budgets; re-measure both drivers in the beta.

If vendor data were switched on (B27, off now) and Google live is turned off (linking to Google Maps instead, which is free), the 10,000-user cost falls to about $150 a month. That is cheaper but loses live, attributed Google data and does not reduce the B risks. Before 8 Dec this was option (b) in `15`, Q2, the MVP recommendation. It now applies only if B27 is switched on.

Under #46 the new scraper jobs use open-source tools on our own server. They have no per-record fee and no proxy fee (proxies are not allowed). Their cost is server time and upkeep, which is not yet measured. The totals above were not recalculated.

## Open points for the founder

- Whether to hold a Google Maps Platform key (A) while also scraping Google Maps public pages, given the key-suspension risk (`15`, Q2; risk 1 below). Under #46 the scraping is accepted, so this is open now. Nilay to decide.
- **Fallback after the 10 Jan coverage test (not decided):** `DECISIONS.md` #24 and #35 said the paid vendor is bought only if the 10 Jan coverage test shows the free path falls short. #46 does not say whether that fallback still stands. Nilay to decide.
- Review text on or off in Kenya at public launch (`15`, Q3).
- Lawyer review of Google terms, copyright in review text, ODbL mixing and the Kenya DPA before public launch.
- Done: hard rule 1 in `CLAUDE.md` on `main` was changed on 8 Dec to record #46. It also says agents never see or type his Instagram password, and that sources are credited.
- Nilay's own step: log Instaloader in to his own Instagram account on the server. Agents do not do this (`plan/19`, 2.14 d).

## What we show of what the sources say (2 Jan 2027, pxl6r)

- **A web address is shown only when somebody opened it and found it to be the place's own**, or when the venue typed or confirmed it, or our staff typed it. Until then it is stored, is used to find doubles, and is shown nowhere. Today no address from a source is marked, so none of those is shown. Staff mark one on the place's page in admin; the venue ticks "This address is right" on its contact card. Saving another field of that card says nothing about the address.
- **An event's ticket link on that same site follows it.** The link of a ticket seller of its own, or one that staff, the venue or a partner gave, is shown.
- **A place that is no place to go out to is hidden, not deleted**: a historic site that one source alone names, and homes and schools by their name. One whose source gives a kind that is plainly a place to go (a restaurant, a theatre, a museum, a spa) is not hidden for its name; it is listed for a person. A second source, the open map or a person brings it back.
- The rule and its command: `services/ingest/README.md`, "What is no place to go out to is hidden".
