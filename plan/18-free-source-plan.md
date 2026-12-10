# 18. Free-source plan: places, reviews, events and social trends in Nairobi

This plan lists every free source we can use for Nairobi. For each one it says what we get, how far it reaches, what its terms let us do, what it costs and what is still missing. It is shown by area. When Nilay approves it, the data build (plan/19 stage P2) can start.

- Plan row: plan/19 item 0.1. Covers F8, N1 to N5, N7 and T51. Also N2, N6 and N8 from plan/17.
- Built on: `docs/product/08-places-data-plan.md`, `knowledge/research/2026-11-30-free-sustainable-place-data.md` (the 30 Nov note), `knowledge/research/2026-12-explore-source-facts.md` (the 3 Dec source facts), and the terms pages read again on 8 Dec 2026 (section 6).
- Not here: which crawler tool we use. That is task ps02, in `knowledge/research/2026-12-08-scraper-repo-evaluation.md`. How Nilay's own collected data comes in is task ps03.
- Writing only. Nothing was signed up for, no account was made, no key was used and nothing was paid.

How each terms claim is marked:

- **[own]** read on the source's own page on 8 Dec 2026, logged out. The pages went through a page reader that returns a summary, so short quotes may not be word for word.
- **[3 Dec]** read on the source's own page on 3 Dec 2026 (the source facts note), not read again.
- **[2nd]** from a secondary source: a third-party page or a search snippet.
- **[not checked]** the page could not be read (blocked, login, error or missing). Never guessed.

Section 6 lists every page with its link and date.

## 1. Summary for Nilay

**What we get free today, with no account:** Overture places (57,837 in Nairobi, already loaded), OpenStreetMap places and opening hours, venue claims and submissions (built), our own Takes, our in-app signals (saves, pitches, Takes, picks), and public venue and event pages that robots.txt and the site's terms allow.

**Free once Nilay says yes (D4, D6, D11):** Foursquare open places (D4), Luma's city calendar feed (D6), Wikidata landmarks (D11).

**Added by DECISIONS #46 (8 Dec 2026), at Nilay's accepted risk:** three more free sources, each with the #46 guardrails (section 2e): **Google Maps public pages** (place facts, hours, rating and count; no review text, no reviewer names or photos), **TikTok Creative Center public trend pages** (trend counts only) and **Instaloader on Nilay's own Instagram account** (counts only; venue and business accounts on the seed list and fixed tags, never a personal or private account, his feed or his follow lists; he logs in himself on the server). The terms of Google, TikTok and Instagram forbid this kind of automated reading. Nilay accepted that risk in #46. Nothing was run to write this plan.

**The biggest gaps:**

1. **Ratings and review text.** No free API lets us keep third-party reviews. Google's API shows ratings and up to 5 reviews live, but only with the reviewer's name and photo, which our rule of no reviewer identity (`docs/product/08`; Kenya Data Protection Act 2019) rules out. Under #46, Google Maps public pages give us a rating and count as facts (section 2e), still with no review text. Tripadvisor's new API gives 1,000 free calls per account, once, and bars storing. Our own Takes are the only review text we own.
2. **Opening hours.** Overture and Foursquare's open data have no hours. OpenStreetMap has some, but nobody has counted them in Nairobi yet (N6). Venue claims and venue websites fill the rest.
3. **Club nights and Instagram-only venues.** These live on Instagram. We read them through Meta's official API after App Review, for venue or business accounts we name, and through Instaloader on Nilay's own account (#46, section 2e). Both read only venue or business accounts on the seed list, never a personal or private account, and give counts only.
4. **TikTok.** No official route for a commercial app in Kenya (section 4). Under #46 we read the public Creative Center trend pages for counts. Whether Kenya is listed there is **not checked** (section 2e).
5. **Events from the big ticket sites.** Mookh's and Madfun's terms bar copying without written consent. The terms of Ticketsasa (events), Quicket, Myjiji, KenyaBuzz, Hustlesasa and Eat App could not be read. #46 does not name ticket sites, so their verdicts stay: a partner feed or written permission is the clean route.
6. **No number by area yet.** Every count we have is city-wide. P2 step 2.11 measures each area (section 3). TikTok counts will be country or city level, never by area.

**Decisions only Nilay can make:**

| # | Decision | What it costs | Our recommendation |
| --- | --- | --- | --- |
| D1 | Approve this plan | Nothing | Approve, so P2 can start |
| D2 | Google Places free allowance: create a Google Cloud billing account and key | $0 inside the free caps. A billing account is needed (a payment card, see 2a). Above the caps: $5 to $40 per 1,000 calls, by type | Yes, with hard daily quotas set at the free caps. Use it for place-ID matching (free, no cap) and a live rating and count on the place page. Never together with the paid vendor data (B27). **Risk:** scraping Google Maps (2e) while holding a Google API key can get the key suspended. Nilay accepted the scraping risk in #46; the key is a separate thing at stake |
| D3 | Google review text | Same key | **No.** Google's policy requires the author's name or photo (at least the avatar when space is tight) and a link to the review. Live display is not storage, but it shows a reviewer's identity, which `docs/product/08` and the Kenya Data Protection Act 2019 rule out. Show the rating and count, and a "Read reviews on Google Maps" link |
| D4 | Foursquare open places download: a free Hugging Face or Foursquare account and token | $0 | Yes. Then P2 step 2.1 loads it |
| D5 | Ask ticket sites and listing sites for a feed or written permission: Mookh, Ticketsasa, Quicket, Madfun, EatOut (with Nairobi Restaurant Week), KenyaBuzz, Eat App | Your time | Yes, this week. Until then we show their events only as links that promoters or venues send us |
| D6 | Luma city calendar feed | $0 | Yes. Luma's help page now documents city calendar feeds, which its terms allow ("publicly supported interfaces") |
| D7 | Meta App Review for hashtag search and Business Discovery (after Business Verification) | $0 | Yes, once verification clears |
| D8 | TikTok, Google Maps public pages and Instaloader (#46, decided 8 Dec) | $0 | Decided: build all three as separate jobs with the #46 guardrails (2e). You must log in to Instagram yourself on the server for Instaloader. Venue-connected TikTok and links people send us stay as well |
| D9 | Paid vendor import (B27) | About $75 once and $15 a month (list prices, `docs/product/08`) | Stays **off** (N8) |
| D10 | Tripadvisor (Terra API) | 1,000 free calls per account, once; then $0.009 to $0.015 each | Not now. Storing is barred and the free part never resets |
| D11 | A contact detail for our reader's name tag (Wikidata and similar sites ask for one) | Nothing | Pick a team email or web page |

## 2. Sources by kind

Columns in every table: what it covers, Nairobi coverage (with how it was measured, or "not measured"), limits, terms (storage, display, credit, deletion), cost, gaps, how often we refresh, and the verdict.

Refresh rhythm P2 expects (plan/19 2.12): places weekly, events daily, trends hourly. Where a source changes more slowly, the weekly job checks it and loads only when something changed.

### 2a. Places

| Source | What it covers | Nairobi coverage | Limits | Terms (storage, display, credit, deletion) | Cost | Gaps | Refresh | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Overture Maps Places** (N2) | Name, category, location, often phone and website, source IDs | **57,837 places**, release 2026-11-18.0. Measured by the B01 import (`pnpm import:nairobi`, counts in `STATUS.md`). Going-out share: food 3,040, drinks 817, nightlife 573, culture 1,220, events 323. 48,666 are "everyday" (shops, offices) | Monthly releases. Categories are noisy | Store: yes. Licences: mostly CDLA-Permissive-2.0; rows from Foursquare are Apache 2.0 (220 in Nairobi); rows from AllThePlaces are CC0 (366) [own]. Credit "Overture Maps Foundation, overturemaps.org", plus Foursquare's notice for its rows [own]. The places theme holds no OpenStreetMap data [own]. Deletion: a place gone from a release is marked removed by our diff | $0. Download with no account (public cloud buckets) [own] | No hours, ratings, photos or events | Weekly job; loads each monthly release. Stable IDs and a per-release change list make the diff cheap [own] | **Use now.** Kept and refreshed (N2) |
| **OpenStreetMap** (N6) | Named venues, phones, websites and `opening_hours` where mappers added them | **Not measured.** Hours and phones were never matched on staging (N6). Measure with `bin/run.sh osm --area nairobi`, then `bin/run.sh hours --area nairobi` (P1 1.9) | The public Overpass server allows about 10,000 requests and 1 GB a day, fair use; the wiki says the main server is not for heavy commercial use [own] | ODbL [own]. Store: yes. Credit "© OpenStreetMap contributors" with a link to openstreetmap.org/copyright [own]. Share-alike: a database we build from it must be offered under ODbL, so OSM values stay in their own source layer [own]. Deletion: follow upstream edits | $0. Geofabrik's Kenya file needs no account and is rebuilt daily (336 MB) [own] | Hours coverage unknown | Weekly, from the Geofabrik Kenya file, not the public Overpass server | **Use now.** Run N6 in P1; move the weekly job to the Geofabrik file |
| **Foursquare open places** (FSQ OS Places) | Name, address, phone, website, email, social handles, categories, created, refreshed and closed dates [own] | **Not measured.** 220 Foursquare rows already reach us inside Overture (measured, B01) | Download needs a Hugging Face login and accepting its conditions, or a Foursquare Places Portal account and token [own]. Release rhythm not stated [own] | Apache 2.0 [own]. Store: yes. Credit: keep the copyright notice [own]. Deletion: follow the closed date | $0, but needs an **account** (Nilay's decision D4). Whether a card is asked: not checked | No hours, ratings or popularity [own] | Weekly job checks for a new release | **Use after Nilay's yes (D4)** |
| **Google Places API (New)** free allowance (N1) | Place ID matching; live rating, count, hours, phone, website on the place page | Place-ID match rate **not measured**. Measured in P2 2.1 after D2 | Free each month, per type [own]: IDs Only lookups, no cap; Place Details Essentials 10,000; Pro 5,000; Enterprise (rating, count) 1,000; Enterprise + Atmosphere (reviews) 1,000; Text and Nearby Search Pro 5,000. A quota can stop calls at the cap [own] | Store: **only the place ID**, forever; coordinates up to 30 days. Names, addresses and reviews may not be kept [own]. Display: "Google Maps" logo (or the text "Google Maps" when space is tight), Google content kept visually apart [own]; **never on a non-Google map** [own], so never on our map pins. Reviews and photos: the author must be credited and the original reachable on Google Maps [own]. These are the **API's** terms: no scraping Google content for use outside the service [own]. They stay the risk for the key if we also read Google Maps public pages (row below, D2) | $0 inside the caps. Billing must be on for the project [own]; a billing account needs a payment card [not checked on the page today]. Above the caps: $5 to $40 per 1,000 by type [own]. **Nilay's decision (D2)** | Nothing stored except IDs | Live, on page open only | **Use after D2**, with hard quotas at the free caps. Place IDs for matching; live rating and count on the place page; link out to Google Maps. Never with B27 |
| **Foursquare Places API** (paid API) | Hours, ratings, tips, photos on paid endpoints | Not measured | Pricing page says "up to 10,000 free calls on Pro endpoints" but its table shows $0 only for the first 500 [own]. Pre-loaded balance [own] | Storage and caching terms **not checked** (pages not found) | Paid above the free part; needs an **account**. Nilay's decision | Kenya quality unknown | — | **Do not use** now |
| **Wikidata** | Landmarks, malls, stadiums, hotels, museums, with IDs and links | Not measured | One request at a time; a name tag with a contact detail [3 Dec] | CC0 for structured data [own]. Store: yes | $0, no account | Small; no hours | Monthly | **Use after D11** (the contact detail) |
| **Venue claims** (B20, B22) (N3) | Everything the owner gives: hours, menu, photos, events, booking method | Not measured here. The target is 500 claimed or checked venues by 28 Feb (`ops/venues/quotas.toml`) | Grows only with outreach | The venue consents in the claim flow. Store: yes. Credit: the venue. Deletion: on the venue's request | $0 (curator time) | Slow to grow | Real time | **Use now** (built) |
| **Partner feeds** (N3) | Feeds from malls, hotel groups, ticket sites, listing guides | **None signed.** 0 feeds | Needs an agreement each | As each agreement says | $0 (Nilay's time) | Nothing until signed | As agreed | **Use after a written agreement** (D5) |
| **Venue websites** (our polite reader, tool from ps02) | Hours, menus, events, phone, booking method | Not measured. The 30 Nov note's 35–50% "has a readable site" is an assumption, not a count | robots.txt and terms per site. Of 25 Nairobi sites checked on 3 Dec, only Westgate's open pages were a clear yes [3 Dec] | Facts and links only; no copied text or photos without consent. Stops at any block, login or CAPTCHA (#46). #46 names Crawlee and Crawl4AI. On `main`, Crawlee only runs a job's queue and every request goes through our polite fetcher; Crawl4AI is not used (section 2e) | $0 | Many venues have only Instagram | Weekly, change-checked first | **Use now** for sites cleared one by one; the rest after Nilay's word. #46 names no ticket sites, so their verdicts in 2c stand |
| **Google Maps public pages** (#46, section 2e) | Place name, address, category, opening hours, rating and count, as facts. Headless browser, no login. No review text, reviewer names or photos | **Not measured.** Place-match rate per area is measured by the Google Maps job in P2 step 2.14 (section 3) | Slow rate; stops on a block, CAPTCHA or consent or login wall. Pages are script-built, so layout changes often. Google can block the server's address | Google Maps and Earth Additional Terms (last modified 27 Jan 2026) [own, 8 Dec, partial: reader summary] bar to "mass download or create bulk feeds of the content", to "copy the content" and to "create a new product or service based on Google Maps". **These terms forbid this reading.** Nilay accepted that risk in #46. Store: facts only. Credit: "Source: Google Maps" link to the place, as source tag. Deletion: on a takedown, in 24 hours | $0. Tool: Playwright for Python, Apache-2.0 [2nd: ps02 note, read in repo] | Possible key suspension if D2 is on (risk line in section 1). No hours text for some places | Weekly, with the places job; change-checked | **Use now** (#46), as its own job, under the 2e guardrails |
| **Paid vendor import** (B27) (N8) | Google ratings, counts, hours, review excerpts | Not loaded | — | Founder's risk (`docs/product/08`) | About $75 once and $15 a month. **Paid: Nilay's decision** | — | — | **Do not use.** Stays off (N8, D9) |

### 2b. Reviews and ratings

Ratings are always shown with their source and never blended into one number (`docs/product/08`). No reviewer names, photos or profile links are stored from any source (`docs/product/08`; #46; Kenya Data Protection Act 2019).

| Source | What it covers | Nairobi coverage | Limits | Terms (storage, display, credit, deletion) | Cost | Gaps | Refresh | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Our own Takes** (B30) | Plansy rating, short text, tags, photos with consent | Not measured on real users (staging only) | Grows with use | Ours. Store: yes. Photos need consent (T32). Deletion: the author deletes; takedown in 24 hours | $0 | Thin at launch | Real time | **Use now.** The only reviews we own |
| **Google rating and count, live** | "Google 4.4 (1,210)" on the place page | Not measured (needs D2 and place-ID matching) | 1,000 free Place Details Enterprise calls a month [own] | Shown live, not stored [own]. "Google Maps" logo (or the text when space is tight); never on our map [own] | $0 inside the cap; then $20 per 1,000 [own]. Needs D2 | No text | Live on page open, capped | **Use after D2** |
| **Google Maps public pages: rating and count** (#46, row in 2a, section 2e) | Rating and count as numbers, with source tag "Google Maps" and the time read | Not measured | Same as the 2a row. Counts only; never review text, reviewer names or photos | Same terms as the 2a row: they forbid this reading; Nilay accepted the risk (#46). Shown as "Google Maps 4.4 (1,210), read on [date]" next to other ratings, never blended | $0 | No text | Weekly, with the places job | **Use now** (#46) |
| **Google review text, live** | Up to 5 reviews per place [own] | Not measured | 1,000 free Enterprise + Atmosphere calls a month [own] | Author must be credited (name and photo; at least the photo when space is tight) and the review reachable on Google Maps [own]. That shows a reviewer's identity, which `docs/product/08` and the Kenya Data Protection Act 2019 rule out | $0 inside the cap; then $25 per 1,000 [own] | — | Live | **Do not use** (D3). Link to Google Maps instead |
| **Link to Google Maps** by place ID | One tap to Google's own page | Every matched place | None | A link only | $0 | — | — | **Use now** (after IDs are matched) |
| **Tripadvisor Content API** (old) | Rating, count, snippets | — | Old API is no longer updated; replaced by "Terra" [own] | Old display rules: logo near content; only 5-bubble reviews of 4+ places may be quoted [own] | Old: 5,000 free calls a month, card needed [own] | — | — | **Do not use** (retired) |
| **Tripadvisor Terra API** | Rating, count, recent reviews | Not measured | First 1,000 billable items free **once per account**, no monthly reset [own] | Caching, copying or storing content is not allowed; only the location ID, for speed [own]. Link-back rules not checked | Then $0.009 to $0.015 each [own]. **Account and paid: Nilay's decision (D10)** | No storing, so no history | — | **Do not use** now |
| **Yelp Places API** | Ratings, excerpts | Kenya not mentioned [own] | Free trial only [own] | Per licence | Paid after the trial | Weak in Kenya | — | **Do not use** |
| **Foursquare tips** | Short user tips | Not measured | Tips page not found [not checked]; a snippet says tips are a paid premium endpoint [2nd] | Not checked | Paid [2nd] | — | — | **Do not use** |
| **EatOut Kenya reviews** | Restaurant reviews and lists | Not measured | No terms page found; the footer "Terms" link opens a lists page [own] | Not readable | — | — | — | **Use after written permission** (D5); link out meanwhile |
| **Paid vendor review text** (B27) | Google review excerpts | — | — | Founder's risk; review text switch off | Paid. Nilay's decision | — | — | **Do not use** (N8) |

What this means for N4 ("short credited reviews from a free API"): **no free API gives review text we may show without a reviewer's identity, or keep.** The honest offer is: our Takes, the Google rating and count (read from public pages under #46, or live after D2), and a link to Google Maps for the reviews.

### 2c. Events

Every event card links only to the organiser's official ticket page. We never show a personal phone number or a personal M-Pesa till as a way to pay (T51).

**The short answer:** no ticket or listing site we read clearly allows reusing its listings. Events from venues, promoters, Luma's feed and cleared venue pages can start now. The big ticket sites need a feed or written permission (D5).

| Source | What it covers | Nairobi coverage | Limits | Terms (storage, display, credit, deletion) | Cost | Gaps | Refresh | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Venue and promoter submissions, forwarded posters** (B05, B22, B31) | Any event a venue or promoter sends: form, WhatsApp poster, connected account | Not measured on real users | Grows with outreach | Sent with consent. Store: yes. Credit: the sender. Deletion: on request, 24 hours | $0 (curator time) | Slow at first | Real time | **Use now** (built). This is the T51 fallback |
| **Venues' own event pages and feeds** (iCal, RSS) | Events at malls, cultural centres, hotels and venues | Not measured. 2 iCal feeds and 57 RSS feeds listed in `services/discovery/config/cities/nairobi.toml`, all off | robots.txt and terms per site; of 25 sites checked on 3 Dec only Westgate's open pages were a clear yes [3 Dec] | Facts and a link to the venue's page | $0 | Sites with no event page | Daily | **Use now** site by site once cleared; the rest after Nilay's word. This is the T51 fallback |
| **Luma city calendar** | Tech, community, business events and some parties | Not measured | Feed only, never page reads | Terms: no access "by any means other than our publicly supported interfaces" [own]; its help page documents calendar and city iCal feeds [own] | $0, no account | Few nightlife events | Daily | **Use after D6** (feed only) |
| **Ticketsasa** (Pesapal) | Paid events, prices, ticket links | Not measured | robots.txt allows all [own] | Events terms **not found**: the footer "Terms" opens flights-only terms [own]. Organisers list through Pesapal [own] | $0 | — | Daily | **Use after D5** (written permission or a feed) |
| **Mookh** | Paid events, merchandise, ticket links | Not measured | robots.txt allows public pages; bars /api/, /ticket/, /checkout/, /embed/ and account paths [own] | Terms (20 Feb 2026): "You may not copy, modify, distribute, or create derivative works from the Services without our prior written consent" [own] | $0 | — | Daily | **Use after Mookh's written consent** (D5) |
| **Quicket Kenya** | Paid events, ticket links | Not measured | robots.txt bars named bots only and has no general group [own; 3 Dec] | Terms page answered with a security check page; **not checked** [not checked] | $0 | — | Daily | **Use after D5** |
| **Madfun** | Paid events, ticket links | Not measured | robots.txt allows general reading; bars /api/ and /search; says "ai-train=no, use=reference" [own] | Terms (30 May 2025): "Unauthorized reproduction, distribution, or modification is strictly prohibited" [own] | $0 | — | Daily | **Use after written permission** (D5) |
| **Myjiji** (myjijievents.com) | Paid events, ticket links | Not measured | robots.txt allows public pages; bars /api/, /checkout/ and account paths [own]. The site address came from a search [2nd] | Terms page gave a server error; **not checked** [not checked] | $0 | — | Daily | **Use after written permission** (D5) |
| **allevents.in** (Nairobi) | Aggregated event listings | Not measured | robots.txt does not bar /nairobi [own] | Terms bar any "crawl", "scrape" or "spider" [own]. It sells a data and API licence; no price shown [own] | Licence price unknown; **paid and an account: Nilay's decision** | — | — | **Do not read its pages.** The API only if Nilay buys a licence |
| **EatOut Kenya** | Restaurant listings by area, food events, lists | Not measured | robots.txt allows all [own] | No terms page found: the footer "Terms" link opens a lists page [own] | $0 | — | Weekly | **Use after written permission** (D5); link out meanwhile |
| **Nairobi Restaurant Week** (on eatout.co.ke) | Set menus and offers at participating restaurants, by area | Not measured. The 2026 edition ran 22 Jan to 1 Feb 2026; no 2027 date found [own] | Yearly | As EatOut | $0 | Once a year | When announced | **Use after written permission** (D5); a promoter submission works meanwhile |
| **Eat App** | Restaurant booking software; partner booking API | Not measured | robots.txt allows all [own]. Terms page not found [not checked]. Partner API needs the partner programme and a token [2nd] | Not checked | Partner programme: **account; Nilay's decision** | Not a discovery source | — | **Use later** for bookings only, after Nilay joins the partner programme |
| **KenyaBuzz** | Nairobi listings, events, nightlife | Not measured | robots.txt allows all [own] | Terms page not readable (shows only its title) [not checked] | $0 | — | Daily | **Use after D5** (ask for a feed) |
| **Hustlesasa** | Paid events, ticket links | Not measured | Empty robots.txt [own] | Terms page not found [not checked] | $0 | — | — | **Use after written permission** (D5) |
| **Eventbrite** | Few Nairobi events | Not measured | Public event search shut on 12 Dec 2019 [own] | Terms page needs a sign-in [not checked]; a snippet shows a section "Scraping or Commercial Use of Site Content is Prohibited" [2nd] | — | — | — | **Do not use**, except organisers who connect their own account |
| **Ticketmaster** | Events | Kenya is not in its country list [3 Dec] | — | — | — | No Kenya | — | **Do not use** |

Ticket links: we show only the organiser's official ticket page (the ticket site's own event page or the venue's site). If a poster or submission gives only a personal phone number or a personal M-Pesa till, the event goes to the curator queue and is shown with no payment route until an official link is found; we never print the number (T51).

### 2d. Social trends

Outside buzz and Plansy Trending stay two separate scores; buzz never changes a rating (30 Nov note, section 6).

| Source | What it covers | Nairobi coverage | Limits | Terms (storage, display, credit, deletion) | Cost | Gaps | Refresh | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Our in-app signals** (N5) | Saves, pitches, Takes, picks, votes, bookings, shares, Tilly asks | Staging only; not measured on real users | Counts only from users with a normal trust score, at least 15 different users (Trending rule, `docs/product/05`) | Ours. Aggregates only, never one person's actions | $0 | Thin until people use the app | Hourly | **Use now.** The main trending signal (T22: rise against the place's own normal level) |
| **Instagram hashtag search** (official API) | Recent and top posts for a hashtag | Not measured | 30 different hashtags per 7 days per account [own]. Needs the "Instagram Public Content Access" feature and App Review [own]. Business Verification not named on that page [own]; plan/19 waits for it anyway | Meta Platform Terms: delete data when Meta or the user asks. Platform Terms 3.a.iii (updated 3 Feb 2026): "Surveillance includes the Processing of Platform Data about people, places, groups, or events for law enforcement or national security purposes" [own page, read in a second check, 8 Dec]. That is not our use. We keep counts only, never usernames. Legal can still read the clause before launch | $0. Needs Meta app and **account**: Nilay's (D7) | Leads only, not a feed | **Hourly, for a fixed list of up to 30 tags.** The limit is 30 unique hashtags per rolling 7 days. Meta's page: "Subsequent queries on the same hashtag within this time frame will not count against your limit" [own page, read in a second check, 8 Dec], so re-querying the same 30 tags every hour is allowed, within the platform rate limit (next row) | **Use after D7** |
| **Instagram Business Discovery** | For public venue or business accounts on the seed list only (a creator account that is a person, or any account marked `| personal`, is skipped; a handle is kept only for a venue or business account; 2e rule): followers, post count, likes, comments, views per post [own] | Not measured. The seed list is `services/discovery/config/seeds/nairobi-ig-accounts.txt` | Platform rate limit, app-level: "Calls within one hour = 200 * Number of Users", and "this is not a per User limit but a limit on calls made by your app" [own page: Meta rate limiting, read in a second check, 8 Dec]. Hashtag search shares this limit. Age-gated accounts not returned [own]. **Sizing:** one call per seed account per run, so calls an hour = accounts per run (plus the hourly hashtag calls, up to 30). The seed file has no accounts yet (0 today). Rule: keep calls in any hour under half of 200 × the app's number of users, spread over the run. With 1 user that is under 100 an hour, so 60 seed accounts and 30 tags fit with room. Read the real user count from the app dashboard before raising the list. "Number of Users" means unique daily active users. Meta also keeps a per-user limit on user-token calls and does not publish its size, so the job backs off on any rate-limit answer, not only at our own count | As above | $0. Same app (D7) | Only accounts we name | Nightly (2–4 a day Thu–Sat), spread across the hour | **Use after D7** |
| **Venue-connected Instagram, Facebook Page, TikTok** | That venue's own posts and reach, with its consent | 0 connected | Needs the claim flow and each platform's approval | The venue's consent | $0 | Few at first | Nightly | **Use after** the venue connects |
| **Ticket-page signals** | "Sold out", "few left", tiers sold out, extra dates | Same sites as 2c | Same as 2c | Facts only | $0 | Only where 2c allows | Daily; hourly on the day | **Use** where 2c says use |
| **News and blog feeds** (RSS) | Mentions of a place or event | 57 feeds listed in `services/discovery/config/cities/nairobi.toml`, all off | Per feed | Facts and a link; no copied text | $0 | Mentions, not counts | Daily | **Use after** each feed's terms are cleared, as for venue sites |
| **TikTok Creative Center public trend pages** (#46, section 2e) | Trending hashtags and sounds, with their counts or rank, by country | **Kenya listing not checked.** Read logged out on 8 Dec: the page text that loaded was only the menu and a log-in button; no country list was visible and Kenya was not named [own, partial]. A page that needs a browser to show its filters has to be checked by the job's first run (the "no Kenya" outcome is a stop, see 2e) | Trend counts are **country level, or city level if the page offers it; never by area**. Slow rate; stops if trend data is not shown without logging in, or on a CAPTCHA or block | TikTok's Terms bar "automated scripts to collect information" [own, section 4]. **These terms forbid this reading.** Nilay accepted that risk in #46. Store: counts and rank only; never creators' names, handles or photos. Credit: source tag "TikTok Creative Center". Deletion: takedown in 24 hours | $0. Tool: Playwright for Python, Apache-2.0 [2nd: ps02 note] | Kenya may be missing; counts only | Hourly (plan/19 2.12); the job skips if the page is unchanged | **Use now** (#46), only if Kenya or Nairobi shows on the public page; otherwise stop and tell Nilay |
| **Instaloader on Nilay's own Instagram account** (#46, section 2e) | Public post counts, likes, comments and activity counts for hashtags we name and for venue or business accounts on the seed list only. Never a personal, creator-person or private account (even one he follows), and never his feed or follow lists (2e rule) | Not measured | Instagram limits heavy use and may lock the account. Slow rate; stops at any login challenge, checkpoint, 429 or block, with no retry | Instagram's Terms of Use could not be read (page did not load) [not checked]. **Treat these terms as forbidding it.** Nilay accepted that risk in #46. Store: counts only; names, handles and photos of people are dropped before storage. Credit: source tag "Instagram, own account". Deletion: takedown in 24 hours | $0. Instaloader is MIT (README, 8 Dec [own]; ps02 note, read in repo) | Risk falls on Nilay's own account. No fake or bought accounts | The job is scheduled hourly, within a daily ceiling (2e) | **Use now** (#46) as its own job. Nilay logs in himself on the server; the job reads only his saved session file |
| **X (Twitter) API** | Posts | — | The page answered "payment required" [not checked]; the 30 Nov note found about $0.005 per post read [2nd] | — | Paid | Little Nairobi value | — | **Do not use** |

### 2e. The three sources added by #46: guardrails per source

DECISIONS #46 (8 Dec 2026): Nilay accepts the terms-of-service risk for these three. #46 allows only what it names. Other sites' verdicts (ticket sites, D5) stay as in 2c. Each source runs as its own job (plan/19 2.14), with its own source tag.

**Which Instagram accounts the two Instagram jobs may read (Instaloader and Business Discovery).** One rule, five parts:
1. They read only accounts on the curated seed list (`services/discovery/config/seeds/nairobi-ig-accounts.txt`) that are a venue or a business. A creator account that is a person (a DJ, a promoter, a host) is not a venue or business, so it is not read.
2. They skip any account marked `| personal` in that file.
3. Instaloader never reads a private account, even one Nilay follows.
4. Instaloader never reads Nilay's feed, his follow lists (who he follows or who follows him), or any account found through them. It reads only what is on the seed list and the fixed tag list.
5. Provenance keeps a handle only for a venue or business account on the list. For a hashtag it keeps only the tag and the counts. No person's handle is ever kept.

Checked on `main`, 10 Dec: the Instagram trends job is built and switched off. It reads the venue accounts listed in `services/discovery/config/trends/nairobi.toml` (none yet), not the seed list, and it accepts business or creator accounts. Until the code applies rule 1, only venues' and businesses' own accounts go on that list.

| Guardrail (#46) | Google Maps public pages | TikTok Creative Center | Instaloader (Nilay's own account) |
| --- | --- | --- | --- |
| Pages and login | Public pages only, logged out, headless browser | Public pages only, logged out | His own account only. **He logs in himself on the server.** He does it in his own terminal with `instaloader --login`. The job reads his saved session file. That file stays outside the repo, with mode 600, is never committed, logged or printed, and no agent opens it. The job never sees or types his password, and no agent does. It reads only public venue or business accounts on the seed list and the fixed tags; never a personal or private account, never his feed or follow lists (rule above) |
| What we store | Place facts, hours, rating and count. No review text, reviewer names or photos | Trend counts and rank only | Counts only. Names, handles and photos of people are dropped before storage. The job reads the counts through Instaloader's Python library and downloads nothing: no pictures, videos, captions or metadata files. A handle is kept only for a venue or business account on the seed list |
| Source tag and provenance | Tag `gmaps_public`; each row keeps page link, time read and job run | Tag `tiktok_cc` with link, time read and run | Tag `ig_own_account` with time read and run, and the venue or business account handle checked; for a hashtag only the tag and counts, never a person's handle |
| Kill switch | One switch per source; off purges the source's rows on request | Same | Same. Also off if the account is warned or locked |
| Rate | Slow (at least 5 s between pages, as in `fetch.py`), back-off doubling on any error | Slow, back-off | Slow, with a random 30 to 180 s wait. At most 300 requests a day and 40 a run (a design choice, set in `services/discovery/config/trends/nairobi.toml`). No retry and no back-off after a 429: the job stops. It is scheduled hourly within that ceiling, so each tag is read less often than hourly when the list is long |
| Stop on | CAPTCHA, block, consent or login wall: the run stops, the host is paused for the day, an alert goes to Nilay | CAPTCHA, block, or trend data not shown without logging in (a "Log in" button in the menu is not a stop); also stop if Kenya or Nairobi is not on the public page | Login challenge, checkpoint, rate-limit answer or account warning. No retry that day |
| Never | No CAPTCHA solving, no paid unblocking, no proxies, no fake or bought accounts | Same | Same. Never a second account |
| Takedown | Within 24 hours, by source and place | Within 24 hours | Within 24 hours |
| Freshness alert | Alert when the newest read is older than 2 weekly cycles | Alert when older than 6 hours (hourly job) | Alert when older than 2 cycles of its schedule |
| LICENSE | Playwright for Python: Apache-2.0 [2nd: ps02 note, read in repo]. Optional reference tool `gosom/google-maps-scraper`: MIT, not used | Playwright for Python: Apache-2.0 [2nd: ps02] | Instaloader: MIT [own: GitHub README, 8 Dec; ps02 note] |
| AGPL | No AGPL tool used. If one is ever added (for example Firecrawl self-hosted, AGPL-3.0, avoided in ps02), it runs as a separate job | Same | Same |
| Terms say | Forbid mass download, copying and building a product on Google Maps [own, partial] | Forbid automated scripts [own] | Not read; treated as forbidding [not checked] |
| Kenya coverage | Not measured | **Kenya on the public page: not checked** (country list did not load in a fetch) | Not applicable (follows the venue accounts and tags we name) |

Venue and event sites: #46 names Crawlee and Crawl4AI. On `main` (checked 10 Dec), Crawlee only runs a job's queue, in its own environment, and every request goes through our polite fetcher (`PoliteFetcher`): robots.txt on, honest user agent, no fingerprinting or block-bypass. Crawl4AI is not used. If it is ever added, its licence asks for a credit line. The tool notes are in `knowledge/research/2026-12-08-scraper-repo-evaluation.md`.

## 3. By area

Areas are the nine launch areas in `packages/geo/data/source/launch-areas.json` (drafts until Nilay checks them on the map), plus the rest of the Nairobi box. The 23 area names in `services/discovery/config/cities/nairobi.toml` fold into these. Note: `services/ingest/config/cities/nairobi.toml` holds only the city box, not area names.

**No source has a count by area yet.** Every number we have is city-wide (57,837 Overture places). We do not estimate counts here. Each cell says "not measured"; the table under it names what measures it.

| Area | Overture places | OSM venues and hours | Foursquare open places | Google place IDs | Venue claims | Events, next 14 days | Takes and in-app signals | Area-specific sources already on our lists |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Westlands | not measured | not measured | not measured | not measured | not measured | not measured | not measured | Sarit Centre (terms unclear), Westgate (open pages: yes) [3 Dec] |
| Kilimani | not measured | not measured | not measured | not measured | not measured | not measured | not measured | Yaya Centre (no robots.txt) [3 Dec] |
| CBD | not measured | not measured | not measured | not measured | not measured | not measured | not measured | KICC and its feed, Kenya National Theatre, Goethe-Institut, Alliance Française [3 Dec] |
| Karen | not measured | not measured | not measured | not measured | not measured | not measured | not measured | The Hub Karen and its event feed, Karen Blixen Museum (National Museums), Giraffe Centre feed [3 Dec; discovery config] |
| Parklands | not measured | not measured | not measured | not measured | not measured | not measured | not measured | Anga Cinemas, Diamond Plaza (no robots.txt) [3 Dec] |
| Gigiri | not measured | not measured | not measured | not measured | not measured | not measured | not measured | Village Market (no robots.txt) [3 Dec] |
| Lavington | not measured | not measured | not measured | not measured | not measured | not measured | not measured | Lavington Mall event feed [discovery config] |
| Kileleshwa | not measured | not measured | not measured | not measured | not measured | not measured | not measured | none yet |
| South B/C | not measured | not measured | not measured | not measured | not measured | not measured | not measured | none yet |
| Rest of the Nairobi box | not measured | not measured | not measured | not measured | not measured | not measured | not measured | Two Rivers Mall, Garden City Mall, The Junction (blocked our reader) [3 Dec] |

Where the area-specific sources sit is our team's reading of each address; check them on the map with the area drafts.

**The three sources added by #46, by area.** No run has happened, so every cell is "not measured".

| Area | Google Maps public pages: places matched, hours, rating and count | TikTok Creative Center: trend counts | Instaloader: counts for tags and venue accounts of that area |
| --- | --- | --- | --- |
| Westlands | not measured | country or city level only | not measured |
| Kilimani | not measured | country or city level only | not measured |
| CBD | not measured | country or city level only | not measured |
| Karen | not measured | country or city level only | not measured |
| Parklands | not measured | country or city level only | not measured |
| Gigiri | not measured | country or city level only | not measured |
| Lavington | not measured | country or city level only | not measured |
| Kileleshwa | not measured | country or city level only | not measured |
| South B/C | not measured | country or city level only | not measured |
| Rest of the Nairobi box | not measured | country or city level only | not measured |

TikTok Creative Center trends are **country or city level, not by area**. They cannot fill an area row. They feed the city-wide trending score. Whether Kenya is listed is not checked (2d). Instaloader reads only tags and venue or business accounts we name, so its area counts depend on which area tags and venue accounts are on the lists.

How each column gets measured, and when:

| Column | Command or step that measures it |
| --- | --- |
| Overture places | The admin **Data quality** page (X9, `apps/admin/app/(console)/quality/page.tsx`) reads `admin_quality_by_area` on staging and gives live places, hours, contact and freshness per area. Run it on staging in P2 step 2.11 |
| OSM venues and hours | P1 step 1.9 (N6): `bin/run.sh osm --area nairobi`, then `bin/run.sh hours --area nairobi` on staging. Then the Data quality page shows hours per area |
| Foursquare open places | P2 step 2.1, after D4; then the Data quality page |
| Google place IDs | P2 step 2.1, after D2; the match rate per area joins the Data quality page |
| Venue claims | `ops/venues` progress report (by area and category), and the Data quality page |
| Events, next 14 days | P2 step 2.6; the "events for the next 14 days" check in plan/19 P2's done line, split by area |
| Takes and in-app signals | P2 step 2.8; counted by area once real users arrive |
| Google Maps public pages | The Google Maps job (P2 step 2.14): matched places, hours and rating per area, joined to the Data quality page |
| TikTok Creative Center | The TikTok job (P2 step 2.14): first run checks whether Kenya is listed; counts stay country or city level |
| Instaloader | The Instaloader job (P2 step 2.14): counts per area tag and venue account on the seed lists, once Nilay has logged in |

The 100-place hand check (P2 2.11, N7) is spread across these ten rows, so each area gets its own pass mark, not one city-wide number.

## 4. TikTok: the options and a recommendation

What we found on TikTok's own pages on 8 Dec 2026:

| Option | What it gives | Can a commercial app in Kenya use it? | Verdict |
| --- | --- | --- | --- |
| Research API | Public videos and trends data | No. Only academic and not-for-profit researchers, "independent of commercial interests", in listed regions (not Kenya) [own] | Not available to us |
| Commercial Content API | The ads library | EU ads data only, needs an application [own] | No use for Nairobi |
| Display API (with Login Kit) | A connected user's profile and own public videos [own] | Yes, but only for an account that connects itself | **Use** for venues that connect their TikTok after a claim (already designed: `tiktok_connected` source, off) |
| Embeds (oEmbed, Embed Player) | A player for one public video from its link [own] | Yes, for a link someone sends us. TikTok (page updated 26 Nov 2026): "Embed Videos will be deprecated soon ... We recommend using Embed Player for new integrations" | **Use the Embed Player** (P2 is a new integration) for links venues, promoters or users send us |
| Creative Center public trend pages (#46) | Trending hashtags and sounds by country, counts and rank | Logged out, the page text that loaded was only a menu and a log-in button. **Kenya: not named in what loaded; the country list was not visible, so Kenya's listing is not checked** [own, partial, 8 Dec]. Terms bar automated collection; Nilay accepted that risk in #46 | **Use**, as the TikTok job (2d, 2e): counts only, country or city level, slow, stop on any login, CAPTCHA or block. If Kenya is not listed, the job stops and tells Nilay |
| TikTok-Api (unofficial, MIT, ps02) | Hashtag and trend pulls through a driven browser that gets past bot checks (ps02) | Not named in #46, and it gets past bot checks, which #46 bars | **Not built.** Not part of #46 |
| A paid social-data vendor | Trend data | Paid: Nilay's decision; not priced here | Not now |

**Recommendation (D8, decided in #46):** build the Creative Center job for trend counts, under the 2e guardrails, if Kenya is on the public page. Trending also runs on our in-app signals, ticket-page signals and Instagram (D7, and Instaloader on Nilay's own account). From venues we take what they connect and the links people send us, shown with the TikTok **Embed Player** (the route for new work; TikTok says oEmbed "will be deprecated soon") with credit.

## 5. What P2 builds from this

| P2 step | What it takes from this plan | Can start when |
| --- | --- | --- |
| 2.1 Foursquare, Overture, OSM, Google into the place store | Overture kept (2a). OSM from the Geofabrik Kenya file. Foursquare open places after D4. Google: place IDs only, with live rating and count, after D2 | Plan approved (D1); D4 and D2 for those two parts |
| 2.2 One record per place, each source credited | Credit lines from 2a: Overture, Foursquare notice, "© OpenStreetMap contributors", Google logo for live values. OSM values kept in their own layer (ODbL) | 2.1 |
| 2.3 Going-out categories | Overture and OSM categories mapped first (Overture's 48,666 "everyday" places are the main sorting load) | 2.1 |
| 2.4 Free photos | Venue claims, Takes with consent, venue sites only with consent and credit. No Google photos stored | D1 |
| 2.5 Our public-page reader | Only sites cleared in 2a and 2c. Tool choice from ps02 | ps02 and D1 |
| 2.6 Events | 2c verdicts: Luma feed after D6; ticket sites only after D5 or a clear terms read; venue pages and promoter submissions now. Official ticket links only | D1, D5, D6 |
| 2.7 Review data | Takes now; Google live rating and count after D2; no Google review text (D3); Tripadvisor not now (D10); review-text switch stays off | D1, D2 |
| 2.8 Trend signals and one trending score | In-app signals hourly; ticket-page signals daily; Instagram API after D7 (hourly, fixed 30 tags); TikTok Creative Center counts and Instaloader counts as separate source tags (2e) | D1; D7 for the Instagram API |
| 2.9 Import route for Nilay's own data | Data Nilay collects himself outside the #46 jobs (ps03). The three #46 sources are not in this lane: they are built jobs | ps03 design |
| 2.10 Venue claims and partner feeds | Claims now; feeds as D5 answers arrive | D1 |
| 2.11 Data-quality page by area; 100-place hand check | Section 3: fills every "not measured" cell; hand check spread over the ten area rows | 2.1 |
| 2.12 Scheduled jobs | Places weekly (Overture loads each monthly release; OSM from Geofabrik); events daily; trends hourly (Instagram hashtags hourly for a fixed 30 tags; Business Discovery sized against the app-level limit, 2d). Retries and an alert on failure; disk under 80%. A freshness check alerts when any source goes stale | 2.1, 2.6, 2.8 |
| 2.13 Takedown drill | Every source here has a deletion line; the drill removes one item from each kind (place, review, event, social) within 24 hours | 2.1 |
| 2.14 One job per source (#46) | Section 2e: (a) venue and event sites through our polite fetcher (Crawlee only as a queue; Crawl4AI not used); (b) Google Maps public pages; (c) TikTok Creative Center; (d) Instaloader (venue or business accounts on the seed list only, per the 2e account rule). Each has a source tag, provenance, kill switch, slow rate with back-off (Instaloader stops instead of retrying), stop on CAPTCHA, block or login challenge, takedown in 24 hours and a freshness alert. AGPL tools only as separate jobs. Nilay logs in to Instagram himself first | D1; Nilay's own login for (d) |

## 6. Sources read, with dates

All read on **8 Dec 2026**, logged out, with no account, unless a row says otherwise. "Own" means the source's own page. Pages were read through a page reader that returns a summary, so quotes in this plan may not be word for word; open the page before relying on a quote.

**Places**

| Source | Page | How checked |
| --- | --- | --- |
| Overture | https://docs.overturemaps.org/guides/places/ | own |
| Overture | https://docs.overturemaps.org/attribution/ | own |
| Overture | https://docs.overturemaps.org/gers/ | own |
| Overture | https://docs.overturemaps.org/getting-data/ | own |
| OpenStreetMap | https://www.openstreetmap.org/copyright | own |
| OpenStreetMap | https://osmfoundation.org/wiki/Licence/Attribution_Guidelines | own |
| Geofabrik Kenya | https://download.geofabrik.de/africa/kenya.html | own |
| Overpass API | https://dev.overpass-api.de/overpass-doc/en/preface/commons.html | own |
| Overpass API | https://wiki.openstreetmap.org/wiki/Overpass_API | own |
| Foursquare open places | https://docs.foursquare.com/data-products/docs/access-fsq-os-places | own |
| Foursquare open places | https://docs.foursquare.com/data-products/docs/places-os-data-schema | own |
| Foursquare open places | https://huggingface.co/datasets/foursquare/fsq-os-places | own (gated: page read, data not downloaded) |
| Foursquare open places | https://opensource.foursquare.com/os-places/ | own |
| Foursquare Places API | https://foursquare.com/pricing/ | own |
| Foursquare Places API | https://docs.foursquare.com/developer/docs/pay-as-you-go-faqs | own |
| Foursquare Places API | https://foursquare.com/legal/api/platformpolicy | not checked (not found) |
| Google Places API | https://developers.google.com/maps/billing-and-pricing/pricing | own |
| Google Places API | https://developers.google.com/maps/documentation/places/web-service/usage-and-billing | own |
| Google Places API | https://developers.google.com/maps/get-started | own |
| Google Places API | https://developers.google.com/maps/documentation/places/web-service/policies | own |
| Google Places API | https://developers.google.com/maps/documentation/places/web-service/place-details | own |
| Google Maps Platform terms | https://cloud.google.com/maps-platform/terms | own (first part of a long page) |
| Google service-specific terms | https://cloud.google.com/maps-platform/terms/maps-service-terms | not checked (only the title loaded) |
| Google billing account needs a card | — | not checked on Google's page today |
| Wikidata | https://www.wikidata.org/wiki/Wikidata:Licensing | own |
| Wikidata contact rule | https://www.mediawiki.org/wiki/API:Etiquette | own, 3 Dec 2026 |
| Venue sites (25 Nairobi sites) | `knowledge/research/2026-12-explore-source-facts.md`, table B | own, 3 Dec 2026 |

**Reviews**

| Source | Page | How checked |
| --- | --- | --- |
| Tripadvisor (old API) | https://tripadvisor-content-api.readme.io/reference/overview | own |
| Tripadvisor (old API) | https://tripadvisor-content-api.readme.io/reference/faq | own |
| Tripadvisor (old API) | https://tripadvisor-content-api.readme.io/reference/display-requirements | own |
| Tripadvisor Terra | https://docs.terra.tripadvisor.com/docs/usage-based-pricing | own |
| Tripadvisor Terra | https://docs.terra.tripadvisor.com/docs/api-access-and-limits | own |
| Tripadvisor Terra | https://docs.terra.tripadvisor.com/docs/caching-policy | own |
| Tripadvisor Terra | https://docs.terra.tripadvisor.com/docs/display-requirements | not checked (points to brand files not read) |
| Yelp | https://docs.developer.yelp.com/docs/fusion-intro | own |
| Foursquare tips | https://docs.foursquare.com/developer/reference/place-tips | not checked (not found); price from a search snippet (2nd) |
| Google reviews | the Google policies and place-details pages above | own |
| EatOut Kenya | https://eatout.co.ke and https://eatout.co.ke/robots.txt | own |

**Events**

| Source | Page | How checked |
| --- | --- | --- |
| Ticketsasa | https://www.ticketsasa.com/robots.txt | own |
| Ticketsasa | https://bookings.ticketsasa.com/terms-and-conditions | own (flights only) |
| Ticketsasa | https://www.ticketsasa.com/sell-your-tickets | own |
| Mookh | https://mookh.com/robots.txt | own |
| Mookh | https://mookh.com/legal/terms/ | own |
| Quicket Kenya | https://www.quicket.co.ke/robots.txt | own |
| Quicket Kenya | https://www.quicket.co.ke/terms | not checked (security check page; not passed) |
| Madfun | https://madfun.com/robots.txt | own |
| Madfun | https://madfun.com/terms | own |
| Myjiji | https://myjijievents.com/robots.txt | own; address found by search (2nd) |
| Myjiji | https://myjijievents.com/terms | not checked (server error) |
| allevents.in | https://allevents.in/robots.txt | own |
| allevents.in | https://allevents.in/conditions | own |
| allevents.in | https://allevents.in/pages/events-api | own |
| EatOut and Nairobi Restaurant Week | https://eatout.co.ke/nairobi-restaurant-week/ | own |
| Eat App | https://eatapp.co/robots.txt | own |
| Eat App | https://eatapp.co/terms | not checked (not found) |
| Eat App | https://restaurant.eatapp.co/knowledge/documentation | 2nd (search snippet) |
| Luma | https://luma.com/terms | own |
| Luma | https://help.luma.com/p/ical-syncing | own |
| KenyaBuzz | https://www.kenyabuzz.com/robots.txt | own |
| KenyaBuzz | https://www.kenyabuzz.com/terms-and-conditions | not checked (only the title loaded) |
| Hustlesasa | https://hustlesasa.com/robots.txt | own |
| Hustlesasa | https://hustlesasa.com/terms | not checked (not found) |
| Eventbrite | https://www.eventbrite.com/platform/api | own |
| Eventbrite | terms of service | not checked (sign-in); section title from a search snippet (2nd) |
| Ticketmaster | https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/ | own, 3 Dec 2026 |

**Social**

| Source | Page | How checked |
| --- | --- | --- |
| Instagram hashtag search | https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/hashtag-search | own |
| Instagram hashtag search | https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-hashtag-search | own |
| Instagram Business Discovery | https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery | own |
| Meta rate limits | https://developers.facebook.com/docs/graph-api/overview/rate-limiting | own |
| Meta Platform Terms | https://developers.facebook.com/terms/ | own |
| Instagram Terms of Use | https://help.instagram.com/581066165581870 | not checked (page did not load) |
| TikTok Research API | https://developers.tiktok.com/products/research-api/ | own |
| TikTok Display API | https://developers.tiktok.com/doc/display-api-overview | own |
| TikTok embeds | https://developers.tiktok.com/doc/embed-videos | own |
| TikTok Commercial Content API | https://developers.tiktok.com/products/commercial-content-api | own |
| TikTok Terms of Service | https://www.tiktok.com/legal/page/row/terms-of-service/en | own |
| TikTok Creative Center | https://ads.tiktok.com/business/creativecenter/ and the hashtag page under `/inspiration/popular/hashtag/pc/en` | own, partial, 8 Dec: only menu and log-in button loaded; Kenya listing not checked |
| Google Maps and Earth Additional Terms | https://www.google.com/intl/en/help/terms_maps/ | own via a page reader, 8 Dec (last modified 27 Jan 2026); the Earth terms page not read |
| Instaloader | https://github.com/instaloader/instaloader | own (README: MIT, session cookies stored in a file, "use at your own risk"), 8 Dec |
| Licences of Playwright for Python, Instaloader, Crawlee, Crawl4AI | `knowledge/research/2026-12-08-scraper-repo-evaluation.md` | 2nd (cited; read in repo by that note) |
| X API | https://developer.x.com/en/docs/x-api | not checked ("payment required") |

**Repo files used:** `plan/19-sprint-plan-2026-12-08.md`, `plan/17-review-feedback-build-plan.md`, `docs/product/08-places-data-plan.md`, `knowledge/research/2026-11-30-free-sustainable-place-data.md`, `knowledge/research/2026-12-explore-source-facts.md`, `STATUS.md` (Overture counts), `services/discovery/config/cities/nairobi.toml`, `services/ingest/tonightly_ingest/cli.py`, `packages/geo/data/source/launch-areas.json`, `apps/admin/src/server/data.ts`, `ops/venues/quotas.toml`.

**Still to read before P2 relies on it:** Google's service-specific terms (review and content caching), the Instagram Terms of Use, the terms of Ticketsasa (events), Quicket, Myjiji, KenyaBuzz, Hustlesasa and Eat App, Tripadvisor Terra's link-back rules, and Foursquare's API storage terms, TikTok Creative Center's country list (does it include Kenya?), the Google Earth terms. Nilay or a session on another network can open these in a browser.
