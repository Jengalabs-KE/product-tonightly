# 08. Places data plan

Goal: every place in the world is in Plansy, with fresh ratings and reviews, at a cost a free consumer app can carry. Nairobi first.

Inputs: `knowledge/research/2026-11-29-market-data-booking-research.md` (section 2) and `knowledge/research/2026-11-29-review-data-vendors.md` (vendor prices as seen 29 Nov 2026). Prices below are list prices from those notes, not quotes. Nothing has been bought or signed up for.

## Founder decision (29 Nov 2026)

The founder has decided to **bulk-fill places and Google reviews from a paid third-party Google Maps data vendor, at his own risk** (option B below). The lawful base (option A) runs alongside it. Licensed partners (option C) come later when we can pay.

Our own line, which does not change: **we never build our own scraper that gets around Google's (or anyone's) bot protection**, and we never collect from logged-in or private pages.

The whole data decision has three parts: (1) the paid vendor for Google Maps places and reviews (this file); (2) logged-out discovery of public pages, such as Instagram and Facebook business pages, event and ticket pages and venue websites (`16`); (3) lawful sources: Overture, OpenStreetMap, the Google Places API where used, venue claims, partner feeds and our own reviews. This is hard rule 1 in the repo's `CLAUDE.md`.

## The options side by side

| | A. Lawful base | B. Vendor bulk fill (founder's choice) | C. Licensed partners |
| --- | --- | --- | --- |
| What | Overture Maps + OpenStreetMap stored as our index; Google Places API called live by place ID for display with attribution (including Google's review summaries where offered); AI extraction from venues' own websites, menus and connected Instagram accounts (respecting robots.txt); venue-claimed listings; our own reviews (voice-note to text). | Buy a one-off pull of Google Maps places and reviews from a vendor (Apify first; DataForSEO for reviews; Outscraper's free tier for tests), then a monthly refresh of ratings and counts. | TripAdvisor Content API, Foursquare Places API, Yelp Places API under licence, with their attribution rules. |
| Coverage in Nairobi | Good for existence and location (to be measured); thin on ratings until our reviews grow; Google live fills the gap on screen. | High: what Google Maps shows. | TripAdvisor decent for restaurants and hotels; Yelp and Foursquare weak in Kenya. |
| Reviews | Our own; Google's shown live only. | Google review text and ratings stored (if text is switched on). | Licensed excerpts with attribution. |
| One-off cost (10,000 Nairobi venues) | Overture and OSM free. Mapping to Google place IDs: small (see costs). AI enrichment about $200. | About $75 with Apify ($15 places + $60 for 20 reviews each); reviews alone about $15 with DataForSEO. | Not priced; TripAdvisor has a free monthly call allowance on its self-serve plan (check). |
| Monthly cost | Google live calls depend on use (see costs). | About $15 a month to refresh ratings and counts (Apify). | Per call or per month, by contract. |
| Legal and platform risk | Low, if Google's display and caching rules are followed. | **High** (see below). | Low, inside the licence. |
| Can we keep the data? | Yes for Overture, OSM (with licence duties), our own and venue data. Google: only place IDs. | Contractually unclear; Google and reviewers can demand removal. | Only as the licence allows, usually not. |

**Recommendation from the product team:** build A first in every case, because it is the base we keep forever. B is the founder's call and is now decided; we design it so it can be switched off per field, per source and per market in one step. C when revenue allows.

## Risks of option B, stated plainly

1. **Google's terms.** Vendors collect this data by scraping Google Maps, which Google's terms forbid. Google sued SerpApi over scraping in Dec 2025 (parts of the claim were dismissed in 2026; the case status is unclear). Buying from a vendor does not make the data licensed. If Plansy also holds a Google Maps Platform account (option A), Google's platform terms forbid using Google Maps content obtained outside its services, so Google could **suspend our API key** and our maps.
2. **Review text copyright.** Each review's text belongs to its author (licensed to Google). Copying and showing review text without permission is a copyright risk, separate from Google's terms. Ratings, review counts, hours and other facts carry much less risk than text.
3. **Personal data.** Reviewer names and photos are personal data under the Kenya Data Protection Act 2019 and GDPR. Those people never agreed to be in Plansy. **We do not store reviewer names, photos or profile links from vendors.** Reviews are shown as "A Google Maps reviewer".
4. **Takedown risk.** Google, a reviewer or a venue can send a legal notice. Apple and Google Play can remove an app for using content without rights; Google runs Play. A forced removal of all vendor data must not break the app.
5. **Vendor risk.** Vendors change prices, break, or are shut down by lawsuits. Data quality is not guaranteed.
6. **Trust.** Our promise is honest data. Showing copied reviews as if they were ours would break that.

## How we use vendor data (rules that make B safer and swappable)

| Rule | Detail |
| --- | --- |
| Vendor adapter | One import interface; each vendor is a plug-in that maps its fields to ours. Swap Apify for DataForSEO, Outscraper or Mindcase by config. |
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

One `place` record with many `sources`. Our own ID is permanent; others are cross-references.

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
| Google rating, count | Google live (A) | Vendor (B) | Vendor copy only under B rules | Label the source |
| Google reviews and review summary | Google live (A) | Vendor text (B, per-market switch) | A: never; B: excerpts only | Attribution required for live |
| TripAdvisor rating | Partner API (C) | | As licence allows | |
| booking method | Venue claim | AI from site, ops | Yes | |
| events link | Discovery agents (`16`) | | Yes | |
| safety and comfort tags | Our reviews, venue checklist | | Yes | |
| last_verified per field | Ours | | Yes | Drives the freshness line (C10) |
| confidence | Ours | | Yes | From the verifier (`16`) |

## Loading the base (A)

1. Pull Overture Places for Kenya (and later each city) and OSM for Nairobi. Keep each record's source licence.
2. De-duplicate (below) into our place records.
3. Match each record to a Google place ID. Use the vendor pull (B) or a Google ID lookup; Google's ID-only lookups are cheap or free (check the current price before relying on it).
4. Hand-verify the top 500 Nairobi venues (restaurants, bars, clubs, event venues) in the first month, as the research advised.
5. Invite those venues to claim (`10`).

## Freshness: how places stay current

| What | How often | How |
| --- | --- | --- |
| Overture | Each monthly release | Diff by ID; new, changed, removed go to the verifier. |
| OSM (Kenya) | Daily | Replication diffs for our area. |
| Vendor ratings and counts | Monthly (about $15 for 10,000 venues) | Refresh job; big jumps flagged (possible fraud or change of owner). |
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
| Vendor one-off fill (B) | about $75 once (10,000 venues, 20 reviews each) | about $375 once (50,000 venues) | Apify prices, 29 Nov 2026 |
| Vendor monthly refresh (ratings, counts) | about $15 | about $75 | |
| Google live on tap (A) | about $275 (12,000 calls; 1,000 free) | about $3,000 (120,000 calls; volume discount may lower it) | Place Details Enterprise + Atmosphere, $25 per 1,000 |
| Google live on every page view | about $2,000+ | about $20,000 | Not recommended |
| AI enrichment and menu extraction | about $200 once, then about $50 | about $1,000 once, then about $250 | Estimate: a few US cents per venue |
| Routes API for plan shortlists | about $50 | about $500 | Estimate; check current price |
| Discovery agents (`16`) | see `16` | see `16` | |
| **Total, recommended setup** | **about $400 a month + $275 once** | **about $4,000 a month + $1,400 once** | Excludes discovery, messaging and AI chat |

The business model (`docs/business/02`) uses different usage drivers (20 page opens per user, 2% of them tapping Google reviews, a $50 monthly cap at first), which gives about $100 a month at 10,000 users. Use the business figures for budgets; re-measure both drivers in the beta.

If vendor data is used and Google live is turned off (linking to Google Maps instead, which is free), the 10,000-user cost falls to about $150 a month. That is cheaper but loses live, attributed Google data and does not reduce the B risks. It is option (b) in `15`, Q2, the MVP recommendation.

## Open points for the founder

- Whether to run Google Places API (A) and vendor Google data (B) together, given the key-suspension risk (`15`, Q2).
- Review text on or off in Kenya at public launch (`15`, Q3).
- Lawyer review of Google terms, copyright in review text, ODbL mixing and the Kenya DPA before public launch.
- Done: hard rule 1 in the repo rules file now records this decision (vendor at the founder's risk, logged-out public pages, lawful sources, no bypass scrapers, 24-hour takedowns).
