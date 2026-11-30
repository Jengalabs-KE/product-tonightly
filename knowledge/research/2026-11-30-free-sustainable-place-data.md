# Free and sustainable place, review and popularity data: research report

Written 30 Nov 2026 for Nilay (walkthrough item 7, decision #35). **This is research, not a build request.** Nothing here is built until Nilay answers the decision table in section 9.

His words: "we need to find free optio s and a way to alwasy get the data form them, maybe building our webscraper at our own risk"; "the engine has to look at all platforms and also update it will upldate places, reveiws, poulartisy etc"; "Not a s a build request but as something to researc into and how we build it for hte app so its sustainable and not going to cost us".

**The short answer.** We can keep places, ratings and popularity fresh in Nairobi for about **$10–35 a month at 1,000 users** and **$60–165 at 10,000 users**, without buying vendor data, if we lean on four things: open map data, free official APIs (Google place IDs and live ratings on tap, Instagram Business Discovery, TripAdvisor's free tier, Luma feeds), our own polite crawler for venue, organiser and ticketing pages, and supply from venues and promoters themselves (claims, connected accounts, partner feeds). That is how the serious apps do it: none of them gets full coverage by crawling. What we cannot get free and lawfully is **Google ratings stored as our own data** and **open Instagram**. For those we show Google live on tap, link out, and grow our own Takes. The 10 January coverage test (Appendix A) tells us whether that is enough; the vendor (#24) stays one switch away if it is not.

**The hard line, unchanged.** No research or design here gets around bot protection, CAPTCHAs, logins or rate limits. No rotating proxies, disguised browsers, burner accounts or bought sessions (repo rule 1; `plan/10` "Not built, even at the founder's risk").

How to read the marks: **[V]** checked on the provider's own page on 30 Nov 2026 (in `plan/10` or for this report). **[P]** the provider's own page as seen in a web search on 30 Nov 2026; open it in full before paying or signing up. **[3P]** a third-party page. **[U]** not verified. **[A]** our assumption. **[C]** calculated here.

Builds on: `plan/10-cheap-discovery-plan.md` (sources, Google rules, social APIs, costs, founder's-risk options), `docs/product/08`, `16`, `05`, `18`, `knowledge/research/2026-11-29-*.md`, and what B26 has built on `oracle/tonightly-discovery-live` (last commit 19e0fdc, 30 Nov).

---

## 1. What each platform offers free or cheaply

### 1a. Place facts (exists, where, category, hours, phone, website)

| Source | What it gives | Cost | Can we store it? | Notes |
| --- | --- | --- | --- | --- |
| **Overture Maps Places** | Name, category, location, often phone and website; monthly releases | $0 | Yes (open licence, keep attribution) | Live in B01: 57,837 Nairobi places [V, B01] |
| **OpenStreetMap Kenya** | Same, plus `opening_hours` where mappers added it | $0 | Yes (ODbL: attribution; share-alike on a derived database) | Daily extract from Geofabrik [U]. Hours coverage in Nairobi is likely thin [A]; the 10 Jan test measures it |
| **Foursquare OS Places** | Second open place list, 100 million+ places, monthly | $0, Apache 2.0 [3P] | Yes | Download gated by a sign-up form on Hugging Face [3P]; Kenya coverage not measured [U] |
| **Foursquare Places API** | Richer fields (hours, ratings, tips, photos on Pro/Premium endpoints) | Free allowance each month: Foursquare's own pages say both "$200 in free credits" and "10,000 free calls on Pro endpoints", and one pricing page shows no free tier [P] ([pricing](https://foursquare.com/pricing/), [pay-as-you-go FAQ](https://developer.foursquare.com/docs/pay-as-you-go-faqs)) | Per its terms [U] | Kenya data quality unknown; test only after the open download |
| **Google Places API (New)** | Place ID (free, unlimited, storable forever); live rating, count, hours, website, phone on tap | IDs Only SKUs unlimited free; Enterprise fields 1,000 free a month, then $20 per 1,000 [V] ([pricing](https://developers.google.com/maps/billing-and-pricing/pricing), [March 2025 changes](https://developers.google.com/maps/billing-and-pricing/march-2025)) | **Only the place ID.** Ratings, names, reviews may not be kept [V] ([policies](https://developers.google.com/maps/documentation/places/web-service/policies)) | The core of the free path (`plan/10` section 7). Hard quota caps in the console so it never charges |
| **Apple Maps Server API** | Place search and lookup (no ratings) | Reported 25,000 service calls a day, shared with MapKit JS, per Apple Developer membership [3P] ([Apple forums](https://developer.apple.com/forums/tags/apple-maps-server-api)) | Storage rules not read [U] | We need the Apple membership for the iOS app anyway (decision #2); a later cross-check source, not a priority |
| **Wikidata** | Landmarks, big venues, malls, stadiums, hotels with IDs and links | $0, CC0 [U] | Yes | Small but clean; good for the "big venue" layer |
| **Venue websites** | Hours, menus, events pages, phone, booking method | $0 (our crawler) | Facts yes; no copied text or photos | Section 2 gives expected coverage |
| **schema.org markup on pages** | `LocalBusiness`, `Restaurant`, `Event` fields read with no model | $0 | Facts | Built (B02 `jsonld`) |
| **Venue claims** (B20, B22) | Everything, from the owner | $0 | Yes, with consent | Highest trust; grows with outreach |

### 1b. Reviews and ratings (always shown by source, labelled, never blended)

| Source | What we can show | Cost | Store? | Notes |
| --- | --- | --- | --- | --- |
| **Our own Takes** (B30) | Plansy rating, text, tags | $0 | Yes | The only rating we own; the long-term answer |
| **Google live on tap** | "Google 4.4 (1,210)", hours, up to 5 reviews (Atmosphere SKU) with attribution | 1,000 free a month per Enterprise SKU, then $20–25 per 1,000 [V] | No (short cache only, [U] on length) | Cap at the free level until Nilay raises it |
| **Link to Google Maps by place ID** | One tap out to Google's own page | $0 | Link only | Always on, even when the live call is capped |
| **TripAdvisor Content API** | Rating, review count, up to a few review snippets, link back, with TripAdvisor branding | First **5,000 calls a month free**; a card is needed at sign-up [P] ([FAQ](https://tripadvisor-content-api.readme.io/reference/faq)) | Display and caching rules not read yet [U] | Decent for Nairobi restaurants and hotels (`docs/product/08`); a second labelled rating at $0 |
| **Yelp Places API** | Ratings and excerpts | No free tier: 30-day trial, then from $229 a month [P] ([Yelp](https://business.yelp.com/data/products/fusion/)); weak in Kenya | Per licence | **Skip** |
| **Foursquare tips and ratings** | Rating, tips | Inside the monthly free allowance [P] | Per terms [U] | Thin in Kenya [A]; test later |
| **Vendor pull (B27, built, off)** | Google ratings, counts, hours, excerpts, stored | $75 once + $15 a month (list price, `docs/product/08`) | Founder's risk | Only if the 10 Jan test falls short (#24, #35) |

### 1c. Events

| Source | What it gives | Cost | Notes |
| --- | --- | --- | --- |
| **Luma iCal and pages** | Tech, community, business, some parties; schema.org Event markup | $0 | Built (B02) and live in B26's source list |
| **Ticketsasa, Mookh, Quicket** public pages | Paid events, prices, ticket links, "sold out" | $0 | B26 has per-site parsers and sitemap reading inside robots.txt (commit fde4b7c). Terms of use still to read [U] |
| **Hustlesasa** | Same | $0 | robots.txt could not be read on 30 Nov → we fetch nothing until a partner deal (`plan/10` section 6) |
| **Eventbrite** | Few Nairobi events | Public search API shut in Dec 2019 – Feb 2020; Eventbrite points platforms that want many creators' public events to its **distribution partner programme** [P] ([changelog](https://www.eventbrite.com/platform/docs/changelog), [API group notice](https://groups.google.com/g/eventbrite-api/c/FT2MsDswdrA)) | Apply; free if accepted [U] |
| **KenyaBuzz** | Long-running Nairobi listings; organisers list free; owned by Nation Media Group [3P] ([Startup Grind](https://www.startupgrind.com/events/details/startup-grind-nairobi-presents-alix-grubel-kenyabuzz/), [Techweez 2018](https://techweez.com/2018/08/23/10-event-website-events-you-can-use-in-kenya)) | Partner, not crawl | Ask for a feed; credit them |
| **Malls, hotels, chambers, embassies** | Calendars, offers, newsletters | $0 | Team inbox and iCal (`docs/product/16` S13–S18) |
| **Posters forwarded on WhatsApp** | Events only on Instagram Stories | About $0.001 each to read [C] | Built (B26 queue) |
| **Promoter and venue submissions** | Everything | $0 | Built (B05, B31) |

### 1d. Social and popularity

| Source | What it gives | Cost | Notes |
| --- | --- | --- | --- |
| **Instagram Business Discovery** (official) | For about 1,000 named public business accounts a day: posts, captions, time, **like and comment counts**, follower count | $0 | Needs App Review; personal and age-gated accounts not returned [V] (`plan/10` section 4) |
| **Venue-connected Instagram, Facebook Page, TikTok** | That venue's own posts and reach, with consent | $0 | Ask in the claim flow |
| **Instagram hashtag search** | Recent posts on up to 30 hashtags a week | $0 | Leads only (App Review) |
| **TikTok Display API, oEmbed** | Connected accounts' videos; embeds of shared links | $0 | No bulk route exists lawfully; Research API is non-commercial only [3P] |
| **X API** | Little Nairobi value | About $0.005 per post read [3P] | Skip |
| **Ticket-site pages** | "Sold out", "few left", tier sold out, extra dates added | $0 | Read on the same polite crawl |
| **News, blogs, city guides** (RSS and pages) | Mentions of a place or event | $0 | Count mentions; facts only |
| **Our own app** | Saves, Plan wins, votes, bookings, Takes, shares, Ask requests | $0 | The strongest and cleanest signal (`docs/product/05` Trending) |

### 1e. Partner feeds, affiliates and data swaps

| Partner | We get | We give | Notes |
| --- | --- | --- | --- |
| Ticketsasa (Pesapal), Mookh, Quicket, Hustlesasa | A JSON, CSV or iCal feed, or written permission to read listing pages | Ticket clicks, group sales from "Plan this", **aggregate** demand data ("salsa in Karen, Fridays"), credit on every card | Never personal data in a swap. Ask for a referral code too |
| Venues | Hours, menus, events, posts, booking requests | A free, always-right page, WhatsApp group bookings, a monthly "your Plansy reach" note | Built claim flow (B20, B22) |
| Promoters and DJs | Posters, submissions, connected accounts | Featured "this weekend" slots (free at first), group ticket sales | B38 curator list |
| Malls and hotel groups | Calendars, offers | "What's on at …" pages, groups | B38 |
| Eventbrite distribution partners | Public events of many organisers | Distribution | Apply |
| Affiliate programmes | Small income on click-outs | Traffic | Booking.com for stays (`docs/product/16` S14), Fever's affiliate programme where it lists Kenyan experiences [P] ([Fever affiliates](https://business.feverup.com/affiliates/)), ticketers' referral codes. Income will be thin at first (`docs/product/16`) |

---

## 2. What our own crawler can do inside rule 1

**What it is.** The B02/B26 fetcher on `jenga-cloud`: logged out, honest "Plansy" user agent, robots.txt read by RFC 9309 (B26 fde4b7c), at least 5 seconds between requests to one host, change check before any read (sitemap date, ETag, Last-Modified, main-text hash; B26 bb7ebba), and it **stops a host for the run** on 401, 403, 429, a CAPTCHA, a challenge page or a login redirect. It never retries another way.

**Expected coverage for the top 2,000 Nairobi going-out venues** (all [A] until the 10 Jan test measures them):

| Field | From the crawler alone | Why |
| --- | --- | --- |
| Has a website we can read | 35–50% of venues | Many Nairobi bars and restaurants live on Instagram and WhatsApp only |
| Hours, read from site or markup | 20–35% of venues | About 60–70% of readable sites state hours; few use schema.org |
| Phone or website (any open source + crawler) | 70–85% | Overture and OSM already carry many |
| Menu with prices | 15–25% | PDFs and photos; the model reads them |
| Events | Most ticketed events; few walk-in nights | Ticketing sites are well structured; club nights live on Instagram |
| Ratings | **0%** | Ratings live on Google, TripAdvisor and in our app, not on venue sites |
| Photos | Links only, 30–50% | We never re-host; Overture and venue sites give links |

**Expected failure rate** [A]: 10–25% of venue hosts stop at a challenge page (Cloudflare and similar), need JavaScript we only run for an allow-list, or have no robots.txt we can read. Ticketing sites: low failure while we stay polite. Google Maps pages (option B in `plan/10` section 11): near-total failure, because Google shows bot checks to server addresses quickly and the run stops there. Instagram: 100% stopped, since even `robots.txt` redirected to the login page on 30 Nov [V].

**So:** the crawler is good for **events, hours from sites that publish them, menus and change detection**. It cannot deliver ratings or Instagram-only venues. Those come from official APIs, venues themselves and our users.

**Night load** (`plan/10` section 5): about 300 venue sites, 50–100 ticket pages, 200 feeds, 1,000 Instagram accounts through the API: under an hour of wall time and a few percent of one core.

---

## 3. The real costs

### 3a. Cash (Nairobi, data and AI for discovery only)

| Line | 1,000 users | 10,000 users | 100,000 users |
| --- | --- | --- | --- |
| Hub: fetch, parse, small-model batch extraction, embeddings | $10–25 | $20–40 | $40–80 |
| Ask level 2: search (Brave, after its $5 free credit) | $0–5 | $30–50 | $150–250 |
| Ask level 2: page reading by our own fetcher + small model | $1–3 | $10–15 | $40–60 |
| Google live rating on tap (capped) | $0 | $0–60 | $0–780 (cap, or link out only) |
| TripAdvisor (5,000 free calls a month) | $0 | $0 [A] | Unknown above the free level [U] |
| **Total** | **about $11–33** | **about $60–165** | **about $230–1,170** |

Source: `plan/10` section 10, unchanged [C]. The high end at 100,000 users is almost all Google-on-tap left uncapped; capping it and linking out keeps the total near $230–400.

### 3b. Server

`jenga-cloud` already exists (ARM64, 4 cores, 24 GB). Discovery needs a few percent of one core at night. **$0 extra.** Managed database from 8 Feb is decision #23, not a discovery cost.

### 3c. People (the real cost)

| Who | Time | Cost |
| --- | --- | --- |
| Curator (queue, top-500 checks, outreach, takedowns) | About 30 hours a week at first, 45 at launch, 60 by month 6 (`docs/product/16`) | KSh 45,000 a month (about $350) at first; two people by month 6 |
| Founder: partner emails to ticketers, malls, hotels | A few hours a month | Time |
| Agents: source upkeep when a site changes layout | Small | Inside agent budgets |

Every free path trades cash for people. Venue claims and partner feeds are what make the people cost fall over time.

### 3d. Legal and platform risk

| Path | Legal risk | Platform-ban risk | Risk to the WhatsApp booking number |
| --- | --- | --- | --- |
| Open data, official APIs, partner feeds, claims, Takes | Low (attribution duties) | None if we follow each API's terms | **None** |
| Our crawler on venue, organiser and ticketing pages inside robots.txt | Low to medium: breach of a site's terms if they forbid collection; cease-and-desist before any lawsuit | None from Meta or Google | **None** (no Meta pages fetched) |
| Option B: our own fetch of Google Maps pages | Google's terms forbid it | **Google can suspend our Maps key and Cloud account** (place IDs and live ratings stop) | None directly |
| Options C, E: logged-out Instagram or Facebook pages | Meta's terms forbid it | **Meta can revoke our app and Business Verification** | **High: the WhatsApp booking number sits under the same Meta business** |
| Vendor pull (B27) | Google's terms; review-text copyright; Kenya DPA for reviewers (stripped) | Cannot be combined with our own Google key | None directly |

Kenya: the Computer Misuse and Cybercrimes Act 2018 is about unauthorised access; logged-out pages without bypassing anything are the low end, but the advocate (#21) should confirm. Keep every founder's-risk switch **off outside Kenya**.

---

## 4. How comparable apps do it

| App | Where its place or event data comes from | Lesson for Plansy |
| --- | --- | --- |
| **Beli** (restaurant ranking) | Its catalogue source is not public [U]; its value is users ranking places and following friends; users can import their Google Maps pins [3P] ([App Store](https://apps.apple.com/us/app/beli/id1478375386)) | The rating that matters is the one your own users make. Takes and friends' lists are the product, not copied ratings |
| **Biter** (restaurant recommendations) | Google Places API powers search, place facts and the map; Google's case study says Places is "far more comprehensive than any we could purchase or develop ourselves" [3P] ([Google case study](https://mapsplatform.google.com/resources/blog/finding-a-great-restaurant-has-never-been-easier-with-biter-app-and-google-maps-platform/)) | The licensed Google path works for a consumer app, at a cost per call. We use the free part (IDs, capped live) |
| **Fever** | Organisers list through a partner portal; Fever co-produces its own "Originals"; a curated catalogue; organisers can pay for featured spots [3P] ([Fever for business](https://business.feverup.com), [Wikipedia](https://en.wikipedia.org/wiki/Fever_(app))) | Supply comes to them. Paid placement exists, which is why our buzz label must never be for sale |
| **Resy and OpenTable** | Venues are customers of their booking software and keep their own pages; ratings come only from diners who booked; Resy shows an aggregate rating and count, no written reviews [3P] ([Resy](https://resy.com/join/resources/four-ways-resy-helps-drive-guest-demand/)) | Venue-supplied data plus verified-visit ratings. Our WhatsApp booking and claim flow is the Nairobi version of this |
| **Time Out** | Paid editors and writers in each city [U] | Editorial curation scales with people; our curator and collections play this part |
| **Eventbrite** | Organisers self-list and sell tickets; it closed its public event search API in 2019–2020 and offers a distribution partner programme instead [P] | Big platforms protect their listings. Partner programmes, not crawling, are the route |
| **EatOut Kenya** | Started by documenting every Nairobi restaurant by hand, then charged restaurants to be listed; user reviews; Nairobi Restaurant Week [3P] ([Citizen Digital](https://citizen.digital/article/profile-eatout-kenya-ceo-mikul-shah-on-success-privilege-and-what-kenyan-restaurants-get-wrong-n375095), [Wikipedia](https://en.wikipedia.org/wiki/EatOut)) | In Nairobi, a hand-checked top list plus venue relationships beats any scrape. Venues will pay for visibility later |
| **KenyaBuzz** | Free self-listing for organisers; editorial; now Nation Media Group [3P] | Free listing brings organisers to you. A feed partnership with them is worth asking for |

**The pattern:** every lasting app combines (1) a licensed or open base map, (2) supply from venues and organisers who list themselves, (3) its own users' ratings, (4) editors for quality. None relies on scraping the big platforms. That is the plan below.

---

## 5. How places, reviews and popularity stay fresh

### 5a. One record, many sources

Every place and event keeps **each field with its source, licence class and two dates**: `fetched_at` (when we read it) and `checked_at` (when a source or a person confirmed it). This is B02's provenance per field and B26's "one sighting per source" (29355b2). Purge by source or licence class stays one job (B27 pattern).

### 5b. Cadences

| What | How often | How |
| --- | --- | --- |
| Events, next 7 days | Daily; every 3 hours on the day; hourly in the 6 hours before start | Ticket page and source post re-check (built in B02/B26) |
| Events, further out | Weekly; business events also 14 and 3 days before | Same |
| Thursday and Friday afternoon | Every weekend event once more | Pre-warm |
| New events and announcements | Nightly run; Instagram accounts 2–4 times a day Thu–Sat, twice other days | B26 schedule, Business Discovery |
| Hours and status, top 2,000 venues | Weekly | Venue site (change check first), connected accounts, OSM diff; venue edits at once |
| Hours and status, the rest | Monthly | Same |
| Overture | Each monthly release | Diff by ID |
| OSM Kenya | Daily | Diff |
| Menus | Monthly, and when the page hash changes | Re-extract, ask the venue to confirm |
| Google rating | **On tap only**, never stored | Live call, capped |
| TripAdvisor rating | On tap, or weekly if its terms allow a cache [U] | Free allowance |
| Plansy rating | Real time | Takes |
| Popularity, items trending or with an event in the next 7 days | Daily | Section 6 |
| Popularity, everything else | Weekly | Section 6 |
| User reports ("closed", "wrong hours") | Real time | Two trusted reports mark a field "disputed" (`docs/product/08`) |

Shown to users: "checked 3 days ago" on every card. Fields past their target (hours 30 days, menu 90 days, status 60 days) say "may be out of date".

### 5c. Change detection (most fetches stop here, at no cost)

Conditional GET (`ETag`, `Last-Modified`), sitemap `lastmod`, a hash of the main text after removing menus and footers, and for Instagram the newest post ID per account. Only changed pages go to rules, and only what rules cannot read goes to the small model, in batch. Built in B26 (bb7ebba, fde4b7c). Expect 80–90% of fetches to stop at the change check [A].

### 5d. Takedown and credit

- Every card: "From Ticketsasa · checked 2h ago" and a button to the original page. Ratings always carry their source: "Google 4.4 (live)", "TripAdvisor 4.0", "Plansy 4.6 from 23 Takes". **Never blended** into one number.
- "Remove or correct this" on every listing; removal within 24 hours, logged; the target goes on the opt-out list for all future runs (built: `discovery takedown`, runs in under a minute).
- Every takedown reply offers a free claimed page.

---

## 6. Popularity ("buzz", B46) from lawful signals

### 6a. What we can count

| Signal | Source | Lawful how | Strength |
| --- | --- | --- | --- |
| Our own saves, Plan wins, votes, bookings, Takes, shares | The app | Ours | Strongest; `docs/product/05` Trending |
| Like and comment counts on a venue's or promoter's posts, and follower growth | Instagram Business Discovery, connected accounts | Official API | Medium; inflated by ads and bots |
| Mentions by other named accounts (a DJ, a food blogger tagging the venue) | Business Discovery on the curated list | Official API | Medium |
| Hashtag post counts for an event | Instagram hashtag search (30 a week) | Official API | Weak; leads |
| "Sold out", "few left", tiers selling out, extra dates added | Ticketing pages, partner feeds | Polite crawl inside robots.txt, or feed | Strong for events |
| Luma attendee counts where shown publicly | Luma pages | Public page [U] | Medium |
| Mentions in news, blogs, city guides | RSS and pages | Polite crawl | Medium |
| Review count growth | **Our own Takes only**; TripAdvisor count if its terms allow keeping history [U] | Not Google: we may not store Google counts, so we cannot trend them | Medium |
| Ask requests naming a place or event | The app | Ours | Medium |

### 6b. How it feeds B46

- Outside buzz and Plansy Trending stay **two separate scores** (walkthrough item 1; principle 6). Buzz never changes a rating and never enters group scoring.
- Buzz score per item per day: weighted counts per source, each **capped** so one source cannot carry it, compared with that item's own normal level (the same "momentum" idea as `docs/product/05` Trending).
- Label only when **at least two independent sources** agree and a minimum count is met. Wording names the sources and is honest about counts: "Talked about on Instagram and Ticketsasa this week", "Selling fast on Mookh", "Saved by 40 people on Plansy".
- Daily for items in the next 7 days and items already trending; weekly for the rest.

### 6c. Guards against paid or bot hype

- Posts by the venue or promoter about itself count at a low weight; mentions by **other** accounts count more.
- Paid promotion: venues and promoters who pay us get nothing in buzz (as `docs/product/05` already says for Trending). Posts marked as paid partnerships count at a low weight where the API shows it [U].
- Bot patterns: likes far above an account's normal for its follower count, follower jumps overnight, many new accounts: damp the signal and flag to the curator.
- A 10-times jump in a day goes to a person before any label shows.
- Our own signals count only from users with a normal trust score and at least 15 different users (as Trending).

---

## 7. Recommended design for the app

One discovery engine (B26 plus a follow-up), fed in this order of trust:

1. **Supply side:** venue claims, connected accounts, promoter submissions, forwarded posters, partner feeds.
2. **Open base:** Overture, OSM, Foursquare OS, Wikidata, matched into one place record with every source ID.
3. **Free official APIs:** Google place IDs (free) for every venue; Google rating live on tap, capped; TripAdvisor free tier as a second labelled rating (if its terms fit); Instagram Business Discovery; Luma; Eventbrite distribution if accepted.
4. **Our polite crawler:** venue sites, organiser sites, ticketing pages, malls, hotels, news. Inside robots.txt, stops at any block.
5. **Our users:** Takes, saves, Plan wins, reports, Ask requests.
6. **Vendor (B27):** built, off. Switched on only for the fields the 10 Jan test shows are thin, and then **without** the Google key (pick one).

Everything goes through the same pipeline (change check → rules → small model only if needed → match → de-dup → confidence → publish or queue) and the same freshness, credit and takedown rules. Founder's-risk crawling (option B) stays **off**; if ever switched on, it runs as a separate process with its own fixed address and never touches the Meta or Google credentials.

**Cost per month (Nairobi, from section 3):**

| | 1,000 users | 10,000 users | 100,000 users |
| --- | --- | --- | --- |
| Data and AI for discovery | $11–33 | $60–165 | $230–400 capped (up to $1,170 uncapped) |
| Curator | about $350 | about $350–700 | two to three people, or several cities' curators |
| Server | $0 extra | $0 extra | may need a second small server [A] |
| Vendor, only if switched on | +$15 (+$75 once) | +$15 | +$75 (several cities) |

---

## 8. What is still unknown

- Real Nairobi coverage of hours, websites and Google place-ID matches (the 10 Jan test).
- TripAdvisor's display, caching and storage rules; Foursquare's free allowance (its pages disagree).
- Whether Meta approves App Review for Business Discovery, and how long it takes.
- Ticketsasa, Mookh and Quicket terms of use.
- Whether Eventbrite accepts us as a distribution partner.
- The advocate's view on crawling venue and ticketing pages under Kenyan law.

---

## 9. Decisions for Nilay (recommended answers)

| # | Decision | Options | Recommended |
| --- | --- | --- | --- |
| 1 | Default data path | Free lawful path / vendor now | **Free lawful path** (as #35 says) |
| 2 | Google | Free Google key (IDs + live on tap, capped at the free levels) now / wait | **Free key now, hard caps at the free levels**; switch it off only if the vendor is chosen later (never both) |
| 3 | Coverage test pass marks (Appendix A) | Approve / change | **Approve** |
| 4 | Vendor (#24) | Buy if the test fails a field / buy anyway / never | **Buy only for a field that fails**, by 18 Jan |
| 5 | Our crawler scope | Venue, organiser, ticketing, mall, hotel, news pages inside robots.txt / wider | **Inside robots.txt only** |
| 6 | Option B (our own fetch of Google Maps pages) | On / off | **Off.** Poor yield, and it risks the Google key |
| 7 | Any logged-out Instagram, Facebook or TikTok page fetching (options C–E) | On / off | **Off.** It risks the Meta app and the WhatsApp booking number |
| 8 | TripAdvisor Content API free tier as a second rating | Sign up and test / skip | **Sign up (founder; a card is needed) and test**, if its terms allow showing it on our cards |
| 9 | Foursquare OS Places download | Fill the sign-up form / skip | **Yes** (free) |
| 10 | Partnerships | Ticketers, KenyaBuzz, Eventbrite distribution, malls, hotels | **Founder emails in December** |
| 11 | Buzz label sources and guards (section 6) | Approve / change | **Approve** |
| 12 | Repo rule 1 wording (Appendix B) | Approve / change / keep | **Approve** (it still says "vendor first") |
| 13 | Build | Start B26b after B26 merges / wait | **Your call.** Nothing is built until you say so |

---

## Appendix A. The 10 January coverage test

**What we measure:** the top 2,000 going-out venues in Nairobi (restaurants, bars, clubs, lounges, event venues), listed from Overture categories plus the curator's list, using only the free path (no vendor, no option B).

| Measure | Counts as covered when | Pass | Amber | Fail |
| --- | --- | --- | --- | --- |
| **Hours** | Hours from a venue claim, venue site, OSM or Foursquare OS, checked in the last 30 days | 70% or more | 50–69% | under 50% |
| **Rating** | At least one rating we may show: a Google place ID matched (for live on tap), a TripAdvisor rating, or 3+ Plansy Takes | 85% or more | 70–84% | under 70% |
| **Photo link** | At least one photo we may show or link to (venue upload, venue site with consent, open data link, Google photo through the API on tap) | 60% or more | 40–59% | under 40% |
| **Checked date** | Every shown field has a `checked_at` date; the venue's newest one is within 30 days | 90% or more | 75–89% | under 75% |
| **Accuracy (hand check)** | Curator checks 100 random venues: hours and open/closed status correct | 90% or more correct | 80–89% | under 80% |

**What happens:** all pass → stay free. Amber → stay free, and the curator and outreach target that field before beta. Any fail → the founder may switch on the vendor (B27) **for that field only**, and the Google key is switched off (pick one). Re-run the test on 1 Feb and before beta (1 Mar).

---

## Appendix B. Proposed wording for repo rule 1

Not applied. Nilay approves rule changes; then `CLAUDE.md` rule 1 can be replaced with this:

> 1. **Place, review and popularity data follows `docs/product/08-places-data-plan.md` and `plan/10-cheap-discovery-plan.md`.** Founder's decision #35 (30 Nov 2026): free lawful sources come first. One discovery engine reads every public source it lawfully can (open map data, official and free APIs, venue and organiser sites, ticketing pages, partner feeds, venue claims and our own Takes) and keeps place facts, ratings by source and popularity fresh. Ratings are always labelled with their source and never blended. Our own crawler fetches logged out only, with an honest user agent and a polite rate, obeys robots.txt, and stops at any block, login wall, CAPTCHA or rate limit. The paid data vendor (#24) is switched on only if the 10 Jan coverage test falls short, and never together with our own Google key. We never get around bot protection, CAPTCHAs, logins or rate limits, never use rotating proxies, disguised browsers, fake accounts or other people's sessions, and never fetch logged in. Store facts and links, credit sources, honour takedowns within 24 hours.

---

## Sources (seen 30 Nov 2026 unless marked)

- Google: [Places pricing](https://developers.google.com/maps/billing-and-pricing/pricing); [March 2025 changes, free caps per SKU](https://developers.google.com/maps/billing-and-pricing/march-2025); [Places policies](https://developers.google.com/maps/documentation/places/web-service/policies); [Biter case study](https://mapsplatform.google.com/resources/blog/finding-a-great-restaurant-has-never-been-easier-with-biter-app-and-google-maps-platform/).
- Foursquare: [pricing](https://foursquare.com/pricing/); [pay-as-you-go FAQ](https://developer.foursquare.com/docs/pay-as-you-go-faqs); [OS Places](https://foursquare.com/resources/blog/data/evolving-fsq-open-source-places/).
- TripAdvisor: [Content API FAQ](https://tripadvisor-content-api.readme.io/reference/faq).
- Yelp: [Places API plans](https://business.yelp.com/data/products/fusion/); [TechCrunch, 2 Aug 2024](https://techcrunch.com/2024/08/02/yelps-lack-of-transparency-around-api-charges-angers-developers).
- Apple: [Apple Maps Server API forum tag](https://developer.apple.com/forums/tags/apple-maps-server-api) [3P figures].
- Eventbrite: [platform changelog](https://www.eventbrite.com/platform/docs/changelog); [Event Search API shutdown notice, 2019](https://groups.google.com/g/eventbrite-api/c/FT2MsDswdrA).
- Fever: [Fever for business](https://business.feverup.com); [affiliates](https://business.feverup.com/affiliates/); [Wikipedia](https://en.wikipedia.org/wiki/Fever_(app)).
- Resy: [four ways Resy drives guest demand](https://resy.com/join/resources/four-ways-resy-helps-drive-guest-demand/).
- Beli: [App Store listing](https://apps.apple.com/us/app/beli/id1478375386).
- EatOut Kenya: [Wikipedia](https://en.wikipedia.org/wiki/EatOut); [Citizen Digital profile, Dec 2025](https://citizen.digital/article/profile-eatout-kenya-ceo-mikul-shah-on-success-privilege-and-what-kenyan-restaurants-get-wrong-n375095).
- KenyaBuzz: [Startup Grind Nairobi](https://www.startupgrind.com/events/details/startup-grind-nairobi-presents-alix-grubel-kenyabuzz/); [Techweez, 23 Aug 2018](https://techweez.com/2018/08/23/10-event-website-events-you-can-use-in-kenya).
- Meta, TikTok, X, Brave, robots.txt checks, model prices: as listed in `plan/10-cheap-discovery-plan.md` (checked 30 Nov 2026).
- Repo: `plan/10`, `plan/09`, `docs/product/05`, `08`, `16`, `18`, `docs/FOUNDER-WALKTHROUGH-2026-11-30.md` items 1 and 7, `services/discovery/README.md`, branch `origin/oracle/tonightly-discovery-live` (commits d74aaa2 to 19e0fdc), branch `origin/oracle/tonightly-vendor-import` (B27, off by default, never with a Google key).
