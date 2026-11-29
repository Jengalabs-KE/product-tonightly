# Google Maps places and reviews data vendors (Nairobi first)

Date of research: 29 Nov 2026. Prices were read from public pricing pages on this date. Page dates were not shown, so treat them as "as seen 29 Nov 2026". Nothing was signed up for or bought.

Goal: fill a fun consumer app with about 5,000 to 20,000 Nairobi venues (restaurants, bars, cafes, clubs), then other cities. Scenario used below: 10,000 venues.

## 1. Vendor comparison

| Vendor | Places price | Reviews price | Free tier / trial | Fields (as stated) | Freshness | Output | Limits |
|---|---|---|---|---|---|---|---|
| **Apify: Google Maps Scraper** (`compass/crawler-google-places`) | from $1.50 per 1,000 places | Reviews add-on $5.00 per 10,000 (about $0.50 per 1,000) | $5 free platform credit per month (Apify Free plan) | Title, category, placeId, URL, address, coordinates, phone, website, totalScore (rating), reviewsCount, reviewsDistribution, opening hours, price, closed flags, popular times, images, reviews, people also search | Per run (`scrapedAt`); no freshness guarantee | JSON, CSV, Excel, XML, HTML; API access | Max 120 results per search without location; 300 per start URL; up to 5,000 reviews per place; 8 GB run memory |
| **Apify: Google Maps Reviews Scraper** (`compass/google-maps-reviews-scraper`) | from $0.30 per 1,000 reviews | (same actor) | $5 monthly platform credit | Review text, stars, date, review ID/URL, owner response, review images, reviewer name, review count, Local Guide flag, opt-in reviewer ID/URL/photo | Per run | JSON, XML, CSV, Excel, HTML | Recommend `maxReviews` of 1,000 or fewer per place; date filter works reliably only with "Newest" sort; keyword filter temporarily ignored; Starter plan ($19/month) covers about 42,000 reviews |
| **Outscraper: Google Maps Data** | Free first 500 places; $3 per 1,000 for 501 to 100,000; $1 per 1,000 above 100,000 | Free first 500 reviews; $3 per 1,000 for 501 to 100,000; $1 per 1,000 above | Free tier resets every 30 days; 3-day refund if tool fails | About 24 default review columns (review_text, rating, review_timestamp, owner_answer, author_reviews_count, etc.). Places: name, rating, reviews count, hours, phone, site, etc. | Real-time scrape run on Outscraper servers | CSV, Excel, JSON; API on Medium and Business tiers | No fixed row cap stated for places; 500 free per month |
| **Mindcase: Google Maps Reviews API** | $4 per 1,000 places (places endpoint, from the same page) | $0.25 per 1,000 reviews | Not stated | Per review: place URL/ID, business name, category, rating, review count, lat/long, closed flags, review URL, text, stars, posted date, language, reviewer name/URL/photo, reviewer total reviews, Local Guide, likes. Owner responses described but not in sample table | "Real-time" claimed; sample data June to August 2026 | Playground table and cURL; API. Zapier, n8n, Sheets, Airtable mentioned | No row cap stated; no rate limit stated |
| **SerpApi: Google Maps API / Reviews API** | Priced per search, not per place. Production plan $150/month for 15,000 searches (about $10 per 1,000) | Same, per search. Page size for reviews not confirmed | Free plan: $0 for 250 searches/month, 50 per hour | Search results (not confirmed in this pass) | Real-time | JSON | Cached searches free; only successful searches counted. Ludicrous Speed doubles cost |
| **Bright Data: Google Maps datasets** | "Starts at $2.50 per 1,000" (about $0.0025 per record); $250 minimum order | Reviews dataset priced the same way (page gives no separate figure) | Free sample of any dataset; no free trial | Full Google Maps information (272M records) and reviews (41.6M records) in the catalogue. Field list in dictionary sample | Pre-collected or fresh; one-time, bi-annual (-25%), quarterly (-50%), monthly (-80%) | JSON, CSV, Parquet, NDJSON, XLSX; Snowflake, S3, webhook, etc. | $250 minimum; monthly minimum commitment billed up front; USD binding |
| **DataForSEO: Google Reviews API** (`business_data/google/reviews`) | Not in scope on the page (Maps listing search is a separate page, not read) | Standard queue $0.00075 per task of 10 reviews ($0.075 per 1,000). Priority queue $0.0015 per 10 ($0.15 per 1,000). Extended Google Reviews higher | Sandbox free for testing; no free tier stated | Reviews API fields (rating, reviews, place identifiers) per docs; not verified on the page | Standard up to 45 min; priority up to 1 min | JSON via REST API | Depth billed in blocks of 10; search operators multiply cost by 5 |
| **Google Places API (official, reference)** | Place Details Enterprise + Atmosphere $25 per 1,000 (first 100k); Enterprise without Atmosphere $20 per 1,000. Pro and Essentials tiers not read | Reviews only returned by Place Details; which SKU includes them not confirmed (Atmosphere assumed) | 1,000 free calls per SKU per month (Enterprise) | Google's own schema | Live | JSON | Google policies limit caching and redistribution; the reviews-per-response cap was not confirmed in this pass |

Not included: Google's own terms could not be fetched (the page returned only a title). See section 4.

## 2. Cost estimates (10,000 Nairobi venues)

Assumptions:
- (a) One pull: one place-level record per venue, basic details.
- (b) Latest 20 reviews for each venue = 200,000 reviews.
- (c) Monthly refresh: rating and review count only, one call per venue = 10,000 calls per month.
- Prices as seen 29 Nov 2026. Tier arithmetic shown where tiers apply.

### (a) One pull, 10,000 places with basic details

| Vendor | Estimated cost | Working |
|---|---|---|
| Apify Google Maps Scraper | **about $15** | 10 x $1.50 (base; "from" price) |
| Outscraper | **about $28.50** | 500 free + 9,500 x $3 per 1,000 |
| Mindcase | about $40 | 10 x $4 per 1,000 |
| Google Places Enterprise + Atmosphere (detail lookups, IDs assumed already held) | about $225 | (10,000 - 1,000 free) x $25 per 1,000 |
| Bright Data | $250 (minimum order) | $2.50 per 1,000 is $25, but $250 minimum applies |
| SerpApi | about $150 if one search per venue | $150 Production plan covers 15,000 searches; cost is per search, not per place |
| DataForSEO | not priced for listings on the page | N/A |

### (b) Latest 20 reviews for each of the 10,000 venues (200,000 reviews)

| Vendor | Estimated cost | Working |
|---|---|---|
| DataForSEO (standard queue) | **about $15** | 200,000 x $0.075 per 1,000 |
| Mindcase | about $50 | 200 x $0.25 |
| Apify Reviews Scraper | about $60 | 200 x $0.30 ("from" price) |
| Outscraper | about $398.50 | 500 free; 99,500 x $3 per 1,000 + 100,000 x $1 per 1,000 |
| DataForSEO (priority queue) | about $30 | 200,000 x $0.15 per 1,000 |
| Bright Data | about $500 | 200 x $2.50; $250 minimum |
| SerpApi | about $150 to $275 | Depends on reviews per page (not confirmed) |

### (c) Monthly refresh of ratings and counts only (10,000 calls per month)

| Vendor | Estimated cost per month | Working |
|---|---|---|
| Apify Google Maps Scraper | **about $15** | 10 x $1.50 |
| Outscraper | about $28.50 | 9,500 x $3 per 1,000 (500 free) |
| Mindcase | about $40 | 10 x $4 |
| DataForSEO | about $7.50 if the reviews task returns rating and count at depth 10 | 10,000 x $0.00075; fields not confirmed |
| Google Places Enterprise (no Atmosphere) | about $180 | (10,000 - 1,000) x $20 per 1,000 |
| Google Places Enterprise + Atmosphere | about $225 | (10,000 - 1,000) x $25 per 1,000 |
| SerpApi | about $150 | Production plan |
| Bright Data | $250 minimum monthly commitment | Not priced per record on the page |

## 3. Cheapest good option

- **Apify** is the best single vendor. For (a) plus (b) the first pull costs about $75 ($15 places and $60 reviews), and the monthly refresh is about $15. It returns the richest set of fields, has JSON and CSV output, and offers API access, with no need to register for an account until chosen.
- **DataForSEO** is the cheapest source of reviews at about $15 for 200,000 reviews, but it needs place IDs and does not price listing search on the page read. It is a good complement to Apify for reviews, not a full replacement for the venue list.
- **Outscraper** is the easiest to start with and offers free 500-record tiers each month, but its per-review cost at 200,000 reviews is about 5x Apify's.
- **Google's official API** is the most stable and compliant route, but about 15x dearer than Apify for the venue pull, and reviews come with a cap that is not yet confirmed.

## 4. Terms of use (as stated by each vendor)

| Vendor | What the page says |
|---|---|
| Mindcase | No usage restrictions on the pricing page. Lists intended uses: reputation monitoring, competitor sentiment, voice-of-customer research, response-rate audits. Links to ToS, Privacy, Data Processing, Refund; not read |
| Outscraper | "Public data is for everybody". No restrictions on the page. Links to ToS and DMCA policy; not read. Scraping runs on Outscraper servers |
| Apify | "Public data is for everybody". Platform not charged separately beyond events. Opt-in reviewer personal data requires a legal basis (page note). ToS not read |
| SerpApi | Cached searches are free; ZeroTrace Mode (no storage of search data) on Cloud plans; US Legal Shield on Production and up. ToS not read |
| Bright Data | USD pricing binding; minimum monthly commitment billed at start of month. ToS not read |
| DataForSEO | Not read (dataforseo.com pricing page only; no terms text retrieved) |
| Google (Maps Platform) | Terms page returned only a title; clauses not read. From general knowledge only (not verified here): Google restricts caching and storage of Places content and restricts scraping outside the official APIs. Read the current Service Specific Terms before choosing a scraper |

Note for the app: scraping Google Maps content often breaches Google's terms, even where the vendor says "public data is for everybody". Read the current Google Maps Platform terms and get legal advice before a commercial launch.

## 5. Gaps and what to check next

- Google Maps Platform terms clauses on caching and scraping: not yet read.
- DataForSEO listing (places) pricing, and fields returned for ratings and counts: not yet read.
- SerpApi reviews page size and cost per review page: not confirmed.
- Places API per-response review cap (commonly cited as 5): not confirmed in this pass.
- Apify actor price tiers: the "from" price is the lowest discount tier; check the store discount for actual cost.
- Prices may change; verify before any purchase.

## 6. Sources

- Mindcase Google Maps Reviews API: https://mindcase.co/api/google-maps/reviews
- Outscraper pricing: https://outscraper.com/pricing/
- Outscraper Google Maps Reviews scraper: https://outscraper.com/google-maps-reviews-scraper/
- Apify Google Maps Scraper: https://apify.com/compass/crawler-google-places
- Apify Google Maps Reviews Scraper: https://apify.com/compass/google-maps-reviews-scraper
- SerpApi pricing: https://serpapi.com/pricing
- SerpApi Google Maps Reviews API: https://serpapi.com/google-maps-reviews-api
- Bright Data datasets pricing: https://brightdata.com/pricing/datasets
- Bright Data Google Maps dataset: https://brightdata.com/products/datasets/google-maps
- DataForSEO Google Reviews pricing: https://dataforseo.com/pricing/business-data/google-reviews-api
- Google Places API usage and billing: https://developers.google.com/maps/documentation/places/web-service/usage-and-billing
- Google Maps Platform pricing list: https://developers.google.com/maps/billing-and-pricing/pricing
- Google Maps Platform legacy SKU pricing: https://developers.google.com/maps/billing-and-pricing/legacy-sku-pricing
- Google Maps Platform terms (not retrieved): https://cloud.google.com/maps-platform/terms/maps-service-terms
