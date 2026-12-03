# 10. Cheap discovery plan: fresh places and events for under $50 a month

Written 30 Nov 2026. This is the newer plan for discovery and data. It replaces the money side and the source order of `plan/09-discovery-and-data-go-live.md`; plan/09's timeline for the curator, the admin queue and the beta still stands.

**What the founder asked for:** a solid, joined-up way to find venues and events (websites, social media, ticketing, venues themselves) that costs as little as possible and does not lean on paid data vendors.

**The answer in one paragraph:** we already own the expensive part (a server and a pipeline). Most Nairobi event and venue data can be read for free from open map data, public calendars, schema.org markup, ticketing pages and official social APIs. The money goes only on a small AI model, run in cheap batches, and only for the pages that changed and that rules could not read. Social comes in through Meta's official APIs (Instagram Business Discovery for about 1,000 public business accounts a day, free) and through venues that connect their own Instagram, Facebook and TikTok accounts. The hub then costs about **$10–30 a month** at launch instead of $220–400, plus the curator. The vendor import (B27) stays built, as an off-by-default switch.

How to read the marks: **[V]** checked on the provider's own page on 30 Nov 2026. **[3P]** third-party page, not the provider's. **[U]** not verified; check before relying on it. **[C]** calculated here. **[A]** assumption. KSh 129 = $1 [A].

## 1. The line we keep, and the add-on the founder may switch on

The main plan in sections 2 to 9 stays inside repo `CLAUDE.md` rule 1: logged-out public pages only, robots.txt respected, no logins, no fake accounts, no getting around bot checks, CAPTCHAs, blocks or rate limits, no proxy rotation; facts and links stored, sources credited, takedown in 24 hours.

The founder also asked to see options that carry legal or terms-of-service risk he takes on himself, but that still never get around a technical protection. They are in section 11, kept apart, each off by default and switchable per source. One business risk runs through all of them: **if Meta or Google catch us scraping them, they can take away the official API access and the WhatsApp booking number this plan depends on.**

## 2. Sources ranked by value per shilling

Value = how much of "what's on tonight in Nairobi" it covers, how fresh, how trusted. Cost = cash per month for Nairobi, plus set-up effort.

| Rank | Source | What it gives | Cash cost | Effort | Trust | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Venue and promoter submissions, claims, forwarded posters** (built: B05, B20, B22, B31) | Events, openings, hours, menus, deals | $0 (posters about $0.001 each to read) [C] | Outreach | Highest | Grows with the curator's outreach |
| 2 | **Overture Maps + OpenStreetMap Kenya** (Overture live, B01) | Every place: name, category, location, often phone and website | $0 | Done / small | Medium | OSM Kenya extract updates daily from Geofabrik [U]; ODbL attribution duties |
| 3 | **Foursquare OS Places** | A second open place list (100 million+ places worldwide, monthly) | $0, Apache 2.0 [3P] ([Foursquare](https://foursquare.com/resources/blog/data/evolving-fsq-open-source-places/)) | Small | Medium | Kenya coverage not measured [U]; download is gated behind a sign-up form on Hugging Face [3P] |
| 4 | **Luma Nairobi and other iCal/RSS feeds** (built: B02) | Tech, community, business, some parties | $0 | Done | High | Luma's Nairobi page also carries schema.org `Event` markup (8 events seen on 30 Nov) [V] |
| 5 | **Instagram Business Discovery** (official Meta API) | Latest posts of about 300–1,000 named public business and creator accounts: captions, post time, link, like and comment counts | **$0** | App Review (section 9) | High for "it was announced" | The single biggest win; section 4 |
| 6 | **Venue-connected accounts** (Instagram Login, Facebook Page, TikTok Display API) | That venue's own posts, Page events, videos, in near real time | $0 | App Review | Highest (consented) | Asked for in the claim flow; section 4 |
| 7 | **Ticketing listing pages** (Ticketsasa, Mookh, Quicket, Hustlesasa) | Paid events with prices and ticket links | $0 (rules parse, a model only on failure) | Per-site parser | High | robots.txt allows the public event pages (section 6); terms of use not yet read [U]; partner feeds better (section 8) |
| 8 | **schema.org markup on venue, hotel, mall and organiser sites** (built: B02 `jsonld`) | Events and business facts with no model | $0 | Seed list | High | |
| 9 | **Venue websites and menus** | Hours, menus, events pages, openings | Under $5 a month in model calls [C] | Seed list | Medium | Only changed pages are read (section 5) |
| 10 | **Google Places API (New), IDs and live-on-tap only** | Google place ID for each venue (free, unlimited); live Google rating, count, hours shown on tap | $0 up to 1,000 taps a month, then $20 per 1,000 [V] | Key with quota caps | High | Ratings cannot be stored (section 7). Do not run alongside vendor Google data (section 7) |
| 11 | **Web search for gaps** (Brave Search API) | Anything new; leads for the queue | $5 free credit a month (about 1,000 searches), then $5 per 1,000 [V] ([Brave](https://brave.com/search/api/)) | Done in B04 | Low until checked | Results may not be stored without a custom plan [V]; we store only facts from pages we read ourselves |
| 12 | **Instagram hashtag search** (official) | Recent public posts for up to 30 hashtags a week | $0 | App Review for Instagram Public Content Access | Low (leads only) | Leads for new promoters; a person checks |
| 13 | **Shared links** (Instagram, Facebook, TikTok oEmbed) | An embed of a post a user or venue shared with us | $0 | App Review for Meta oEmbed Read | Display only | Meta removed author and thumbnail from Instagram oEmbed in 2025 [3P] ([Meta blog](https://developers.facebook.com/blog/post/2025/04/08/oembed-updates/)) |
| 14 | **Partner feeds** (ticketers, malls, hotel groups) | Clean events and offers | $0, we give traffic back | Business development | Highest | Section 8 |
| — | Data vendor pull (B27) | Google ratings, counts, hours, review excerpts | $75 once + $15 a month [S] | Built | Medium | Optional switch, founder's risk (section 11) |
| — | X (Twitter) API | Little Nairobi going-out value | $0.005 per post read, pay as you go [3P] ([X docs](https://docs.x.com/x-api/getting-started/pricing.md)) | — | Low | Skip |
| — | TikTok Research API | — | — | — | — | Not open to commercial users [3P] ([TikTok FAQ](https://developers.tiktok.com/doc/research-api-faq)) |
| — | Eventbrite, Meetup search | — | — | — | — | Eventbrite public search closed since 2019; Meetup API needs a paid Meetup Pro plan (research notes, 29 Nov) |

## 3. One pipeline for everything

Every source, social included, goes through the same steps. Most of this already exists in `services/discovery` (B02) and the B26 branch; the new parts are marked **new**.

```
 fetchers ─► change check ─► rule / schema parse ─► small model (only if needed) ─► clean + match ─► de-dup
   │             │                    │                         │                                   │
 feeds, APIs,  ETag, Last-Modified, iCal, JSON-LD, per-site   batch, cheap tier,                     ▼
 pages,        sitemap lastmod,     rules, caption keyword    no tools, fixed shape          confidence score
 posters,      text hash: skip      and date rules                                                   │
 submissions   if unchanged                                                         ≥0.90 live │ 0.60–0.90 queue │ <0.60 hold
                                                                                                     │
                                                              nightly freshness: re-check live items, cancelled / sold out / moved
```

| Step | What it does | Cost lever |
| --- | --- | --- |
| 1. Fetchers | One adapter per kind: `ical`, `rss`, `luma`, `jsonld`, `submissions`, `poster` (built); **new:** `ig_business_discovery`, `ig_connected`, `fb_page_connected`, `tiktok_connected`, `ticketing_<site>`, `sitemap`, `osm_diff`, `fsq_os` | All on our server; APIs are free |
| 2. Change check (**new**) | Send `If-None-Match` and `If-Modified-Since`; read sitemaps and take only URLs whose `lastmod` moved; hash the main text after removing menus, footers and dates-of-today; for Instagram, keep the newest post ID per account and ask only for newer posts | Expect 80–90% of fetches to stop here [A]; nothing goes to a model |
| 3. Rule and schema parse | iCal, RSS, JSON-LD, Open Graph, per-site rules for the 4–6 big ticketing sites, caption rules (a date word plus a time or a price or "tickets"/"entry"/"link in bio") | Free; handles most events |
| 4. Small model (only if needed) | Page text cut to the main block (under 3,000 tokens); captions; posters (image). Tool-less, fixed output shape (plan/03 G1–G4) | Batch mode for the nightly run (50% off); prompt caching for the fixed instructions |
| 5. Clean, match, de-dup | As built (B02): venue match, event and place de-dup, provenance per field | Free |
| 6. Confidence and queue | As built: ≥0.90 live, 0.60–0.90 to the curator, below held 7 days | Curator time is the real cost |
| 7. Nightly freshness | Re-check items in the next 7 days; on the day every 3 hours; through the same change check, so an unchanged ticket page costs nothing | Free unless changed |

**Social is not a separate system.** An Instagram post from Business Discovery is just another raw item with a source of `instagram:<handle>`, reliability 0.75 (curated account) or 1.0 (connected venue), and goes through steps 2 to 7 like a web page.

## 4. Social, the lawful and free way

### Instagram

| Route | What we get | Needs | Limits | Cost |
| --- | --- | --- | --- | --- |
| **Business Discovery** (Instagram API with Facebook Login) | For any public business or creator account we name: profile counts and its media (fields per the IG Media reference: caption, time, link, type, counts; media URL sometimes left out) [V] ([Meta](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery)) | Our own Instagram professional account linked to a Facebook Page; a Meta app with `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement` at Advanced Access, which needs App Review and Business Verification [V] ([overview](https://developers.facebook.com/docs/instagram-platform/overview)) | Uses Meta's platform rate limit, reported by third parties as 200 calls an hour per app user [3P] ([Phyllo](https://www.getphyllo.com/post/instagram-api-rate-limits-explained-and-how-to-scale-beyond-them-2026)); about 4,800 calls a day for our one account [C]. **Personal accounts and age-gated accounts are not returned** [V]; no Stories | $0 |
| **Hashtag search** | Recent public posts for a hashtag | Instagram Public Content Access feature, App Review [V] | 30 unique hashtags per rolling 7 days (research note, 29 Nov) [U] | $0 |
| **Venue connects its account** (Instagram Login or Facebook Login) | That account's own posts, in real time; insights if they want a "your Plansy reach" report; with `instagram_business_content_publish` we could later post their Plansy events back for them | `instagram_business_basic` (Instagram Login) at Advanced Access [V] | Per-account limits are generous for one account's own media | $0 |
| **oEmbed** | An embed of a single post someone shared with us | Meta oEmbed Read, App Review, Business Verification [3P] | 1,000 requests an hour [V]; display only, no author or thumbnail since 2025 [3P] | $0 |

**Is Business Discovery enough for 300–1,000 accounts daily?** Yes on paper [C]: 1,000 accounts, twice a day, Thursday to Saturday four times, is about 2,600 calls a day, under the reported 4,800. One call returns an account's latest posts, and the "newest post ID" check means most calls bring back nothing new. Spread the calls through the day. Confirm the real limit from the `X-App-Usage` and `X-Business-Use-Case-Usage` headers in the first week [U].

**What it misses** (honestly): Stories (where many "tonight" announcements live), personal accounts (many DJs and small promoters), age-gated accounts (some clubs and drinks brands), and anything we do not already know the handle of. The curator's account list (B38) and hashtag leads fill part of the last gap; posters forwarded to the WhatsApp number fill part of the rest.

### Facebook

| Route | What we get | Needs | Status |
| --- | --- | --- | --- |
| Venue connects its Page (Facebook Login for Business) | Page posts and, we expect, the Page's own events | `pages_show_list`, `pages_read_engagement` [V] ([Pages API](https://developers.facebook.com/documentation/pages-api)) | Page events edge not re-checked: Meta's events reference page returned 404 on 30 Nov [U]. Test with a team Page before promising it |
| Page Public Content Access | Public posts of Pages we do not manage (`/page/feed`, posts, comments); events not listed [V] ([Meta](https://developers.facebook.com/docs/features-reference/page-public-content-access)) | Business Verification, App Review, maybe extra contracts [V] | Apply in V1 after Instagram is approved; approval is not certain |

### TikTok

| Route | What we get | Needs | Cost |
| --- | --- | --- | --- |
| Display API (venue or creator connects) | Their profile and their public videos' details (`video.list`) [V] ([TikTok](https://developers.tiktok.com/doc/display-api-overview)) | TikTok developer app, Login Kit, app review [U] | $0 |
| oEmbed for shared links | Embed of one video | None for the public oEmbed endpoint [U] | $0 |
| Research API | — | Non-commercial academic researchers only [3P] | Not for us |

TikTok in Nairobi is mostly a trend signal. We take what venues connect and what users share; no bulk route exists lawfully.

### X (Twitter)

Pay per use since 2026, about $0.005 per post read [3P]. Little going-out value in Nairobi. **Skip.**

## 5. What runs on our server (`jenga-cloud`, ARM64, 4 cores, 24 GB, no GPU)

| Part | Tool | Why | Load |
| --- | --- | --- | --- |
| Fetching feeds, APIs, plain pages | The B02 fetcher (Python, `httpx`), robots.txt and 5-second per-host gap already enforced | Built and tested | Tiny |
| Main-text extraction from HTML | An open-source readability library (for example `trafilatura`) inside B02 | Replaces paid page readers (Firecrawl, Jina) for discovery | Tiny |
| Pages that only render with JavaScript | Playwright with headless Chromium, one browser, two tabs at most, only for sites on an allow-list | ARM64 builds exist; heavy, so used sparingly | Moderate when used |
| Crawl framework | Not needed now. Crawl4AI (Apache 2.0, ARM64 images, v0.9.5 Oct 2026 [3P]) is a fallback if we outgrow B02 | Scrapy adds little over B02 for a few thousand pages | — |
| Self-hosted Firecrawl | **No.** Six containers, no anti-block layer in the open version [3P] ([Firecrawl docs](https://docs.firecrawl.dev/contributing/self-host)), AGPL; nothing B02 + a readability library cannot do | | |
| Local open model (llama.cpp) | **Fallback only.** A 3-billion-parameter model on 4 CPU cores does roughly 10–25 tokens a second [3P], about 1–2 minutes per page; it saves at most a few dollars a month and competes with the agent sessions on this server | Keep the provider interface able to point at it if the budget breaker trips | Heavy |
| Embeddings for de-dup and search | A small open embedding model on CPU, or the provider's at about $0.02 per million tokens [A] | Either is under $1 a month at Nairobi scale | Small |

**Polite crawl budget (Nairobi, per night)** [A]: about 300 venue websites (each of the top 2,000 once a week), 50–100 ticketing and listing pages (plus hourly re-checks for events in the next 36 hours), 200 feeds, 1,000 Instagram accounts through the API, 1 sitemap per big site. At a 5-second gap per host and 8 hosts in parallel this is well under an hour of wall time and a few percent of one core.

## 6. Ticketing and listing sites: what robots.txt says (checked 30 Nov 2026)

| Site | robots.txt for a general crawler | What that means |
| --- | --- | --- |
| Ticketsasa | Allows everything; sitemap listed [V] | Public event pages may be read politely. Terms of use not read yet [U] |
| Mookh | Allows public pages; disallows `/api/`, `/ticket/`, `/checkout/`, `/embed/` and similar [V] | Read the public calendar and event pages only, never `/api/` |
| Quicket Kenya | Blocks a list of named bad bots; no rule for general crawlers [V] | Allowed for a polite, honestly named crawler |
| Hustlesasa | `robots.txt` URL returned an app page, not a robots file [V] | Treat as "cannot read robots.txt" → B02 rule: fetch nothing until a partner deal |
| Luma | Allows event pages; schema.org Event markup present [V] | Already used |
| Eventbrite | Allows most event pages; disallows its RSS/Atom feeds [V] | Few Nairobi events; low priority |
| Meetup | Allows most pages; disallows its feeds [V] | Low priority |
| Facebook | `User-agent: *` → `Disallow: /`, plus a notice that automated collection needs written permission [V] | Never fetched |
| Instagram | A plain fetch of `robots.txt` from our test was redirected to the login page [V] | By our rule (cannot read robots.txt → stop) nothing is fetched |
| TikTok | Allows profile and video pages for general crawlers; blocks named AI crawlers [V] | We do not crawl it in the main plan; TikTok's terms forbid automated collection [U] |
| Google | Allows `/maps/place/` paths for general crawlers [V] | Google's Maps terms forbid scraping regardless; not in the main plan |

**Terms pages, read logged out on 2 Dec 2026 (plb26b).** Only Mookh's terms could be read in full (v1.0, 20 Feb 2026): no clause on robots or scraping; section 13 limits use to "personal, non-commercial purposes" and bars copying without written consent, which Nilay's terms check should weigh. Ticketsasa (`/terms` 404), Quicket (404 on .co.ke, 403 on .co.za), Eventbrite (help pages redirect to a sign-in) and Meetup (403) could not be read. Hustlesasa's merchant terms have no robots clause. The code keeps this list in `services/discovery/src/discovery/sites.py`: Ticketsasa, Mookh and Quicket have parsers, all switched off; Hustlesasa, Eventbrite, Meetup, Facebook, Instagram, TikTok and Google Maps have none, and the config check and the fetcher refuse any source or link that points at them.

## 7. Google ratings: the cheapest lawful way, and how it compares with the vendor

What Google allows [V] ([policies](https://developers.google.com/maps/documentation/places/web-service/policies)): store **place IDs** forever; store coordinates up to 30 days; do not copy and keep names, addresses or reviews; show Google attribution; fetch fresh details when needed.

Which fields cost what (Place Details, New) [V] ([data fields](https://developers.google.com/maps/documentation/places/web-service/data-fields), [pricing](https://developers.google.com/maps/billing-and-pricing/pricing)):

| SKU | Fields we care about | Free each month | Price after (per 1,000) |
| --- | --- | --- | --- |
| Essentials (IDs Only), and Text Search IDs Only | `id`, `photos` | **Unlimited** | $0 |
| Essentials | `location` | 10,000 | $5 |
| Pro | `displayName`, `businessStatus` | 5,000 | $17 |
| Enterprise | `rating`, `userRatingCount`, opening hours, price level, website, phone | 1,000 | $20 |
| Enterprise + Atmosphere | `reviews`, `reviewSummary` | 1,000 | $25 |

**The cheap lawful pattern:**

1. Match each venue to its Google place ID with Text Search (IDs Only): free and unlimited. Store the ID.
2. Every place card links to Google Maps by place ID (a Maps URL, free).
3. Show the live Google rating, count and hours **only when a user taps "Google rating"**, with a field mask of just `rating,userRatingCount,currentOpeningHours`, through our API with a short in-memory cache allowed by the terms [U: confirm the allowed cache length with the Service Specific Terms]. Hard monthly quota set at 1,000 in the Google console so it can never charge until we choose.
4. Our own hours come from venues, OSM and websites; our own ratings from Takes.

**Cost to cover 10,000 Nairobi venues a month** [C]:

| Approach | Monthly | Notes |
| --- | --- | --- |
| Lawful: IDs free + live on tap, 1,000 taps | $0 | Fits 1,000 users at the business plan's 2% tap rate |
| Lawful: live on tap at 10,000 users (about 4,000 taps) | about $60 | 3,000 × $20 / 1,000 |
| Lawful: live on tap at 100,000 users (about 40,000 taps) | about $780 | Turn off or cap; link to Google Maps instead |
| Lawful: refresh all 10,000 venues' ratings monthly through the API | about $180, **and we may not store them** | Not allowed as a stored database; not recommended |
| Vendor (B27): $75 once + $15 a month | $15 | Cheapest for coverage, but founder's risk (section 11); Google's platform terms bar mixing data obtained outside Google with a Maps key, so **pick one: the Google key path or the vendor path, not both** (`docs/product/08`) |

**Recommendation:** start on the lawful path (no vendor purchase yet). Run the coverage test in section 12 on 10 January. If Overture + OSM + Foursquare OS + venue claims + our Takes leave the top 2,000 venues too thin, the founder can switch on B27 and drop the Google key. Founder decision #24 (vendor by 18 Jan, no Google key) should be re-confirmed after that test.

## 8. Partnerships that give data for free

| Partner | What they give | What we give back | First step |
| --- | --- | --- | --- |
| Ticketsasa (Pesapal), Mookh, Quicket (Ticketmaster), Hustlesasa | A feed (JSON, CSV or iCal) of public Nairobi events with ticket links, or permission to read their listing pages | Tracked ticket clicks, group "Plan this" sales (one invite → many buyers), demand data ("people asked for salsa in Karen"), "via Mookh" credit on every card | Founder email in December; ask for a feed and a referral code |
| Venues (claim + connect Instagram + WhatsApp opt-in) | Their posts, events, hours and menu, in real time; booking requests | A free page that is always right, group bookings over WhatsApp, a monthly "your Plansy reach" note | Built claim flow (B20, B22); add "Connect Instagram" step |
| Promoters and DJs | Posters (forwarded), event submissions, Instagram connect | Featured "this weekend" slots (free at first), group ticket sales | Curator's 50-promoter list (B38) |
| Malls (Sarit, Two Rivers, Westgate, Village Market, The Hub) | Event calendars and new-tenant openings | "What's on at …" collection pages, footfall from groups | Ask for an iCal or a monthly email; parse the newsletter |
| Hotel groups (20–30 partner hotels) | Brunch, day-pass and staycation offers | Bookable offers in plans, group bookings | Already in plan/09 (B38) |
| Chambers, embassies, Luma organisers | Business and community events | Credit and reach | Team inbox subscribed to newsletters (doc 16, S16) |

Each feed comes in as one more adapter in the same pipeline, with source reliability 1.0.

## 9. How "finds anything" (Ask, level 2) searches cheaply

| Step | How | Cost |
| --- | --- | --- |
| 1 | Answer from our own data first (level 1). The hub being full is what keeps this cheap | Free |
| 2 | Answer cache by intent, area, date and budget; negative cache; Thursday/Friday warm-up (plan/03) | Free |
| 3 | Search: Brave Search API, $5 free credit a month (about 1,000 searches), then $5 per 1,000 [V]. Search results kept 1 hour only (no storage rights on the standard plan [V]) | $0–5 at 1,000 users |
| 4 | Read the best 2–4 pages **ourselves** (the B02 fetcher + readability library), not a paid reader; robots.txt still obeyed | $0 |
| 5 | Extract with the small model (real-time, not batch); about $0.0005 per page [C] | Cents |
| 6 | Every find goes to the queue, so the next person gets it from level 1 | — |
| Not used | Self-hosted SearXNG: it scrapes other search engines, which get blocked and served CAPTCHAs from server addresses [3P]; that is exactly the "getting around blocks" we do not do. Common Crawl: free and lawful, but monthly and thin for Kenya [U]; useful later for finding venue websites in bulk, not for tonight | |

Note: Google's own Custom Search JSON API shuts on 1 Jan 2027 [V, stated on Brave's page], so it is not an option.

## 10. What it costs

Model prices used [V] (two providers' public price pages, for example [Gemini pricing](https://aistudio.google.com/docs/pricing)): the cheapest current small models cost about **$0.10 in / $0.40–0.50 out per million tokens, half that in batch**. That matches plan/03's tier S. Per item [C]: a web page (3,000 tokens in, 300 out) costs about $0.0002 in batch; an Instagram caption about $0.0001; a poster image about $0.001 real-time; a second opinion on the strong tier about $0.01.

### 10a. Hub (does not grow with users), Nairobi

| Line | Dec | Jan | Feb | Mar | Apr | May | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Fetching, parsing, crawling on `jenga-cloud` | 0 | 0 | 0 | 0 | 0 | 0 | Server exists |
| Model: nightly extraction (batch) | 1–3 | 3–5 | 5–10 | 5–10 | 5–10 | 5–10 | About 15,000 changed pages + 12,000 captions + 2,000 posters a month at full run [C] |
| Model: second opinions (strong tier) | 0–2 | 2–5 | 5–10 | 5–10 | 5–10 | 5–10 | About 3% of items [A] |
| Model: one-off enrichment of 10,000 venue websites | — | — | 5–10 | — | — | — | Three pages each, batch [C]; plan/08 had $200 |
| Search for discovery gaps | 0 | 0 | 0 | 0 | 0–5 | 0–5 | Inside Brave's free credit at first |
| Instagram, Facebook, TikTok APIs | 0 | 0 | 0 | 0 | 0 | 0 | Free |
| Google Places (IDs + live on tap, capped) | 0 | 0 | 0 | 0 | 0 | 0–20 | Free cap; cap raised only by founder |
| Embeddings | 0 | 0–1 | 1 | 1 | 1 | 1 | |
| **Hub total (USD)** | **1–5** | **5–11** | **16–31** | **11–21** | **11–26** | **11–46** | Under the $50 target |
| plan/09 for the same months | 0–10 | 10–25 | 185–315 | 185–365 | 185–365 | 185–365 | Vendor, Firecrawl, $150–300 extraction |

Not included: the curator (KSh 45,000 a month), managed database and hosting (plan/08), Tilly's chat and ranking model calls (plan/03, section 7).

### 10b. Steady month at 1,000, 10,000 and 100,000 monthly users (Nairobi)

| Line | 1,000 users | 10,000 users | 100,000 users | How [C] |
| --- | --- | --- | --- | --- |
| Hub (10a) | 10–25 | 20–40 | 40–80 | More sources and re-checks as the city fills |
| Ask level 2: search | 0–5 | 30–50 | 150–250 | 3, 2 and 1 live Asks per user per month; 40–60% answered from cache; minus 1,000 free |
| Ask level 2: page extraction | 1–3 | 10–15 | 40–60 | 3 pages per uncached Ask, real-time small model |
| Google rating on tap | 0 | 0–60 | 0–780 | 0 if we only link to Google Maps; capped by quota |
| **Data and AI for discovery** | **about $11–33** | **about $60–165** | **about $230–1,170** | Upper end only if Google-on-tap is left uncapped |
| Same lines in plan/09 / plan/08 | about $220–400 | about $400–700 | about $4,000+ | |

## 11. Founder's-risk options (off by default, switch on per source)

These may break a site's terms of service or carry copyright or database-right risk. **None of them gets around a technical protection**: each fetches logged out, at an honest low rate, from our own server with an honest user agent, and **stops** (does not retry another way) on a block, a login wall, a CAPTCHA or a challenge page. Each has its own switch in `app_config` and in the source list, and each source's data carries licence class `founder_risk` so it can be purged in one job (the B27 purge pattern).

**Two rule conflicts to settle first.** (1) Repo `CLAUDE.md` rule 1 says robots.txt is respected. Option E below would treat a robots.txt "Disallow" as a risk the founder accepts. That needs Nilay to change rule 1 in writing (and a dated entry in `DECISIONS.md`) before any agent builds it. (2) Several options target Meta and Google, whose official APIs (Instagram Business Discovery, Places, WhatsApp Business) this plan depends on.

| Option | What it gets | Cash cost | Reliability | Legal and practical risk | Switch off |
| --- | --- | --- | --- | --- | --- |
| **A. Vendor Google data (B27, built)** | Google ratings, counts, hours, short review excerpts for 10,000 venues | $75 once + $15 a month [S] | Good while the vendor lasts | Google's terms; Google v SerpApi; copyright in review text; Kenya DPA for reviewer data (stripped); **cannot be combined with our own Google Maps key** | B27 kill switch and purge drill (built) |
| **B. Low-volume fetch of public Google Maps place pages** from our server | Rating, count, hours for venues we already know | $0 cash; a headless browser on our server | **Poor.** Pages need JavaScript; Google shows "unusual traffic" checks to servers quickly; each one stops the run | Google's terms forbid it; robots.txt allows `/maps/place/` [V] but that does not change the terms; **Google can suspend our Maps Platform key and Google Cloud account**; Play Store is Google's | Source switch; purge by licence class |
| **C. Logged-out Instagram profile and post pages** | Captions of accounts Business Discovery cannot see (personal, age-gated) | $0 | **Near zero.** On 30 Nov even `robots.txt` redirected to the login page [V]; under our stop rule nothing can be fetched | Meta terms forbid automated collection; Meta v Bright Data (2024) went the scraper's way in the US for logged-out data, but **Meta can revoke our app, our Business Verification and the WhatsApp booking number** | Source switch |
| **D. Logged-out public TikTok profile pages** | Recent video captions of named venues | $0 | Low to medium; heavy JavaScript; blocks likely | TikTok terms forbid automated collection [U]; robots.txt allows profiles for general crawlers [V]; risk to our TikTok developer app (small business impact) | Source switch |
| **E. Public Facebook Pages and events** | Events that venues publish only on Facebook | $0 | Low; login walls | **robots.txt disallows all and says written permission is needed** [V]: this is a robots conflict (needs rule 1 changed) and the highest Meta risk; same Meta app and WhatsApp exposure | Source switch |
| **F. Ticketing or listing sites whose terms forbid collection** (where robots.txt allows) | Paid events and ticket links | $0 | Good until they object | Breach of contract or terms; EU database right later; cease-and-desist likely before any lawsuit; we lose the partnership chance | Per-domain opt-out (built); same-day stop on any complaint |
| **G. Keep more review text** (more than 5 × 300 characters, or after public launch) | Richer reviews on place pages | $0 extra | — | Copyright of each reviewer; Google's terms; app-store complaint risk | B27 review-text switch per market (built) |
| **H. Reuse posters** (re-host the image) | Better-looking event cards | $0 | — | Copyright of the designer and photographer; people's faces (Kenya DPA) | Poster-store switch; default stays "link only, unless the promoter sent it to us" |

What each costs us if it goes wrong, in order of damage: losing the **WhatsApp booking number** (bookings stop), losing **Meta app access** (Instagram Business Discovery and venue connections stop), losing the **Google Maps key** (Places matching and live ratings stop), an **app-store removal** after a complaint, a cease-and-desist from a ticketer (lose one source and a partner). Kenya: Computer Misuse and Cybercrimes Act 2018 is about unauthorised access; logged-out pages without bypassing anything are the low end of that risk, but a lawyer should confirm (`docs/legal/`). US: contract claims more than computer-crime claims after hiQ and Meta v Bright Data [U]. EU: database right and GDPR are stricter; keep every founder's-risk switch **off outside Kenya**.

**Separation if any of A–H is switched on:** a separate server process, a separate outbound address (our own, fixed, never rotated), no shared keys, and never the Meta app or WhatsApp number's credentials. This lowers, but does not remove, the chance that one ban spreads to the other.

### Not built, even at the founder's risk

| Method | Why not, in one line |
| --- | --- |
| Logged-in or fake ("burner") accounts | Unauthorised access territory and certain account bans; breaks rule 1 outright |
| Buying or using other people's sessions or cookies | Using someone else's login is unauthorised access and a data-protection breach |
| Residential or rotating proxies to dodge blocks | Its only purpose is to get around a block the site put on us |
| CAPTCHA solving (by service or by model) | A CAPTCHA is a technical "no"; solving it is circumvention |
| Spoofing browsers, fingerprints or user agents to avoid detection | Deceives the site's protection; the same as getting around it |

## 12. What changes from plan/09, and in B26, B27 and B28 (recommendations for the orchestrator)

**Plan/09 changes**

| plan/09 said | plan/10 says |
| --- | --- |
| Hub costs $220–400 a month | $10–30 at launch, under $50 until users grow |
| Buy the vendor pull by 18 Jan | Hold. Coverage test on 10 Jan; founder decides then (B27 ready either way) |
| Firecrawl (or Jina) as page reader, $19+ a month | Our own fetcher + readability library on `jenga-cloud`, $0 |
| Social collection through a vendor in V1, $15–30 | Instagram Business Discovery and venue-connected accounts from the beta, $0; vendor not needed |
| AI extraction $150–300 a month | Batch small model only on changed pages that rules could not read: $5–20 |
| No Google key | Google key only for free place-ID matching and capped live-on-tap, **if** the vendor path is not chosen |

**B26 (discovery go-live), add to scope:**

1. Change detection in the fetcher: conditional GET (`ETag`, `Last-Modified`), sitemap `lastmod`, main-text hash; skipped fetches logged as "unchanged" in the night report.
2. Readability-based main-text extraction in place of any paid page reader; Playwright only for an allow-list of sites.
3. Nightly extraction through the provider's **batch** mode with prompt caching; real-time only for posters and same-day events.
4. A caption and page pre-filter by rules (date, time, price, ticket words) so only likely events reach the model.
5. Per-site parsers for Ticketsasa, Mookh (public pages only, never `/api/`) and Quicket, inside robots.txt.
6. Cost per source per night in `discovery_runs` (already planned), with a per-source monthly cap.

**New workstream (suggest B40, Social connectors), or a B26 follow-up:** adapters `ig_business_discovery` (our account, newest-post-ID check, rate-limit headers read and obeyed), `ig_connected`, `fb_page_connected`, `tiktok_connected`; token storage in the API's secrets, never in discovery's config; a "Connect Instagram" step on the venue page (B20) after the claim. Waits for Meta App Review.

**B27 (vendor import):** keep it exactly as built, **default off**. Add one guard: the vendor source and the Google Places key cannot both be on in the same environment (config check at start-up), with the reason in the error.

**B28 (Tilly go-live):** use Brave with its free monthly credit and our own page reader (the B26 fetcher), not Firecrawl; keep the 1-hour search cache rule because the standard plan has no storage rights.

**B38 (seed content):** the curated account list becomes the Business Discovery list (business handles only, with a "personal account, not reachable" flag); add the 30 hashtags to watch.

**Numbering note:** another `plan/10-group-loop-build-out.md` exists in the working copy; the orchestrator may want to renumber one of them.

## 13. The founder's steps (all free unless marked)

| # | Step | By | Cost |
| --- | --- | --- | --- |
| 1 | Finish Meta business verification under Jenga Labs (already decision #22) | 7 Dec | Free |
| 2 | Create the Plansy Instagram professional (Business) account and the Plansy Facebook Page, and link them | 7 Dec | Free |
| 3 | In Meta for Developers, create a **separate discovery app** under the Jenga Labs business (not the WhatsApp app). Add Instagram API with Facebook Login and with Instagram Login. Publish a privacy policy URL and a data-deletion URL | 10 Dec | Free |
| 4 | Submit App Review: Advanced Access for `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`, `pages_show_list` (Business Discovery), `instagram_business_basic` (venues connect), Instagram Public Content Access (hashtags), Meta oEmbed Read. Agents prepare the screencast and the use-case text | 14 Dec; approval often takes weeks [A] | Free |
| 5 | TikTok for Developers account and an app with Login Kit and Display API | 21 Dec | Free |
| 6 | Model provider key with a hard monthly limit of **$30** and batch mode enabled | 14 Dec (plan/09 said $50) | Pay as used |
| 7 | Brave Search API account (the $5 monthly credit is applied automatically [V]; a card is probably needed [3P]) | 3 Jan | Free inside the credit |
| 8 | **Decide after the coverage test (10 Jan):** either a Google Cloud project with Places API (New), quota caps at the free levels, **or** the vendor pull (B27). Not both | 10–18 Jan | Free, or $75 + $15 a month |
| 9 | Partnership emails to Ticketsasa, Mookh, Quicket and Hustlesasa; mall and hotel-group contacts (drafts from B38) | December | Free |
| 10 | Hire the curator (unchanged) | 1 Feb | KSh 45,000 a month |
| 11 | If any section 11 option is wanted: change repo rule 1 in writing where needed, record the decision with a date, and name which sources to switch on | Any time | As in section 11 |

## 14. Risks and limits, honestly

| What we cannot get cheaply and lawfully | What we do instead |
| --- | --- |
| Open Instagram discovery ("every Nairobi post about a party tonight") | Named accounts (Business Discovery), 30 hashtags a week as leads, venue connections, forwarded posters, the curator |
| Instagram Stories, personal accounts, age-gated accounts | Ask promoters to forward posters or connect; curator follows key people by hand |
| Google ratings stored as our own data | Our Takes; live Google on tap (capped) or a link to Google Maps; vendor only if the founder switches it on |
| Facebook events of Pages we do not manage | Venues connect their Page; Page Public Content Access in V1 if Meta approves |
| TikTok in bulk | Connected accounts and shared links only |
| WhatsApp groups, Communities, Status, Channels | Never read; posters forwarded to us by people who choose to |
| Eventbrite and Meetup search | Organisers' own feeds and pages |

| Risk | Likelihood | What we do |
| --- | --- | --- |
| Meta refuses or delays App Review | Medium | Start now; the pipeline runs without it (feeds, ticketing, posters, curator); resubmit with a clearer screencast |
| Meta changes Business Discovery limits or fields | Medium over a year | Read the usage headers nightly; the adapter degrades to fewer accounts, most important first |
| Rate limit lower than third parties report | Medium | Prioritise by Thursday–Saturday and by venue popularity; ask connected venues to connect |
| A ticketing site objects | Low to medium | Stop that domain the same day (opt-out list, built); offer a feed partnership |
| Coverage of ratings feels thin at beta without the vendor | Medium | Coverage test on 10 Jan; B27 is one switch away |
| Model prices rise | Low | Tier is config; local model fallback; the breaker caps spend |
| A founder's-risk option gets the Meta app, WhatsApp number or Google key banned | Low to medium if switched on; nil if not | Keep them off by default; strict separation; Kenya only |
| Numbers in this file are wrong | Medium for [3P] and [U] marks | Each one is re-checked on the provider's page before the founder pays or applies |

## Sources (checked 30 Nov 2026 unless marked)

- Meta: [Business Discovery reference](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery); [Instagram Platform overview](https://developers.facebook.com/docs/instagram-platform/overview); [Instagram oEmbed](https://developers.facebook.com/docs/instagram-platform/oembed); [oEmbed updates, 8 Apr 2025](https://developers.facebook.com/blog/post/2025/04/08/oembed-updates/); [Page Public Content Access](https://developers.facebook.com/docs/features-reference/page-public-content-access); [Pages API](https://developers.facebook.com/documentation/pages-api); rate limits as reported by [Phyllo](https://www.getphyllo.com/post/instagram-api-rate-limits-explained-and-how-to-scale-beyond-them-2026) [3P].
- TikTok: [Display API](https://developers.tiktok.com/doc/display-api-overview); [Research API FAQ](https://developers.tiktok.com/doc/research-api-faq).
- X: [pricing docs](https://docs.x.com/x-api/getting-started/pricing.md) and third-party summaries [3P].
- Google: [Places data fields and SKUs](https://developers.google.com/maps/documentation/places/web-service/data-fields); [pricing](https://developers.google.com/maps/billing-and-pricing/pricing); [Places policies](https://developers.google.com/maps/documentation/places/web-service/policies).
- Brave: [Search API plans](https://brave.com/search/api/).
- Models: two providers' public price pages, for example [Gemini pricing](https://aistudio.google.com/docs/pricing).
- Open data: [Foursquare OS Places](https://foursquare.com/resources/blog/data/evolving-fsq-open-source-places/) [3P for Kenya coverage].
- Tools: [Firecrawl self-host docs](https://docs.firecrawl.dev/contributing/self-host); Crawl4AI on [PyPI](https://pypi.org/project/Crawl4AI/); SearXNG blocking reports [3P] ([SSD Nodes](https://www.ssdnodes.com/learn/fix-searxng-engine-captcha-errors)); llama.cpp CPU speeds [3P].
- robots.txt files fetched directly on 30 Nov 2026: ticketsasa.com, mookh.com, quicket.co.ke, hustlesasa.com, luma.com, eventbrite.com, meetup.com, facebook.com, instagram.com, tiktok.com, google.com.
- Repo research of 29 Nov 2026 in `knowledge/research/` (Eventbrite, Meetup, Luma, ticketing, legal cases).
