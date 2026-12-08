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

**What we get free today, with no account:** Overture places (57,837 in Nairobi, already loaded), OpenStreetMap places and opening hours, Wikidata landmarks, venue claims and submissions (built), our own Takes, our in-app signals (saves, pitches, Takes, picks), Luma's city calendar feed, and public venue and event pages that robots.txt and the site's terms allow.

**The biggest gaps:**

1. **Ratings and review text.** No free API lets us keep third-party reviews. Google shows ratings and up to 5 reviews live, but only with the reviewer's name and photo, which breaks our no-personal-data rule. Tripadvisor's new API gives 1,000 free calls per account, once, and bars storing. Our own Takes are the only reviews we own.
2. **Opening hours.** Overture and Foursquare's open data have no hours. OpenStreetMap has some, but nobody has counted them in Nairobi yet (N6). Venue claims and venue websites fill the rest.
3. **Club nights and Instagram-only venues.** These live on Instagram. We can read them only through Meta's official API after App Review, and only for accounts we name.
4. **TikTok.** No free, lawful route for a commercial app (section 4).
5. **Events from the big ticket sites.** Mookh's terms bar copying without written consent. Ticketsasa's and KenyaBuzz's terms could not be read. A partner feed is the clean route.
6. **No number by area yet.** Every count we have is city-wide. P2 step 2.11 measures each area (section 3).

**Decisions only Nilay can make:**

| # | Decision | What it costs | Our recommendation |
| --- | --- | --- | --- |
| D1 | Approve this plan | Nothing | Approve, so P2 can start |
| D2 | Google Places free allowance: create a Google Cloud billing account and key | $0 inside the free caps. A billing account is needed (a payment card, see 2a). Above the caps: $5 to $40 per 1,000 calls, by type | Yes, with hard daily quotas set at the free caps. Use it for place-ID matching (free, no cap) and a live rating and count on the place page. Never together with the paid vendor data (B27) |
| D3 | Google review text | Same key | **No.** Google requires the reviewer's name and photo next to each review, which breaks repo rule 2. Show the live rating and count, and a "Read reviews on Google Maps" link |
| D4 | Foursquare open places download: a free Hugging Face or Foursquare account and token | $0 | Yes. Then P2 step 2.1 loads it |
| D5 | Ask ticket sites and listing sites for a feed or written permission: Mookh, Ticketsasa, Quicket, Madfun, EatOut (with Nairobi Restaurant Week), KenyaBuzz, Eat App | Your time | Yes, this week. Until then we show their events only as links that promoters or venues send us |
| D6 | Luma city calendar feed | $0 | Yes. Luma's help page now documents city calendar feeds, which its terms allow ("publicly supported interfaces") |
| D7 | Meta App Review for hashtag search and Business Discovery (after Business Verification) | $0 | Yes, once verification clears |
| D8 | TikTok | $0 for our route | No TikTok trend source now. Venue-connected TikTok and links people send us. Anything else is your own lane through the ps03 import route |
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
| **Google Places API (New)** free allowance (N1) | Place ID matching; live rating, count, hours, phone, website on the place page | Place-ID match rate **not measured**. Measured in P2 2.1 after D2 | Free each month, per type [own]: IDs Only lookups, no cap; Place Details Essentials 10,000; Pro 5,000; Enterprise (rating, count) 1,000; Enterprise + Atmosphere (reviews) 1,000; Text and Nearby Search Pro 5,000. A quota can stop calls at the cap [own] | Store: **only the place ID**, forever; coordinates up to 30 days. Names, addresses and reviews may not be kept [own]. Display: Google logo, Google content kept visually apart [own]; **never on a non-Google map** [own], so never on our map pins. Reviews and photos: the author must be credited and the original reachable on Google Maps [own]. No scraping Google content for use outside the service [own] | $0 inside the caps. Billing must be on for the project [own]; a billing account needs a payment card [not checked on the page today]. Above the caps: $5 to $40 per 1,000 by type [own]. **Nilay's decision (D2)** | Nothing stored except IDs | Live, on page open only | **Use after D2**, with hard quotas at the free caps. Place IDs for matching; live rating and count on the place page; link out to Google Maps. Never with B27 |
| **Foursquare Places API** (paid API) | Hours, ratings, tips, photos on paid endpoints | Not measured | Pricing page says "up to 10,000 free calls on Pro endpoints" but its table shows $0 only for the first 500 [own]. Pre-loaded balance [own] | Storage and caching terms **not checked** (pages not found) | Paid above the free part; needs an **account**. Nilay's decision | Kenya quality unknown | — | **Do not use** now |
| **Wikidata** | Landmarks, malls, stadiums, hotels, museums, with IDs and links | Not measured | One request at a time; a name tag with a contact detail [3 Dec] | CC0 for structured data [own]. Store: yes | $0, no account | Small; no hours | Monthly | **Use after D11** (the contact detail) |
| **Venue claims** (B20, B22) (N3) | Everything the owner gives: hours, menu, photos, events, booking method | Not measured here. The target is 500 claimed or checked venues by 28 Feb (`ops/venues/quotas.toml`) | Grows only with outreach | The venue consents in the claim flow. Store: yes. Credit: the venue. Deletion: on the venue's request | $0 (curator time) | Slow to grow | Real time | **Use now** (built) |
| **Partner feeds** (N3) | Feeds from malls, hotel groups, ticket sites, listing guides | **None signed.** 0 feeds | Needs an agreement each | As each agreement says | $0 (Nilay's time) | Nothing until signed | As agreed | **Use after a written agreement** (D5) |
| **Venue websites** (our polite reader, tool from ps02) | Hours, menus, events, phone, booking method | Not measured. The 30 Nov note's 35–50% "has a readable site" is an assumption, not a count | robots.txt and terms per site. Of 25 Nairobi sites checked on 3 Dec, only Westgate's open pages were a clear yes [3 Dec] | Facts and links only; no copied text or photos without consent. Stops at any block, login or CAPTCHA (repo rule 1) | $0 | Many venues have only Instagram | Weekly, change-checked first | **Use now** for sites cleared one by one; the rest after Nilay's word |
| **Paid vendor import** (B27) (N8) | Google ratings, counts, hours, review excerpts | Not loaded | — | Founder's risk (`docs/product/08`) | About $75 once and $15 a month. **Paid: Nilay's decision** | — | — | **Do not use.** Stays off (N8, D9) |

### 2b. Reviews and ratings

Ratings are always shown with their source and never blended into one number (`docs/product/08`). No reviewer names, photos or profile links are stored from any source (repo rule 2).

| Source | What it covers | Nairobi coverage | Limits | Terms (storage, display, credit, deletion) | Cost | Gaps | Refresh | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Our own Takes** (B30) | Plansy rating, short text, tags, photos with consent | Not measured on real users (staging only) | Grows with use | Ours. Store: yes. Photos need consent (T32). Deletion: the author deletes; takedown in 24 hours | $0 | Thin at launch | Real time | **Use now.** The only reviews we own |
| **Google rating and count, live** | "Google 4.4 (1,210)" on the place page | Not measured (needs D2 and place-ID matching) | 1,000 free Place Details Enterprise calls a month [own] | Shown live, not stored [own]. Google logo; never on our map [own] | $0 inside the cap; then $20 per 1,000 [own]. Needs D2 | No text | Live on page open, capped | **Use after D2** |
| **Google review text, live** | Up to 5 reviews per place [own] | Not measured | 1,000 free Enterprise + Atmosphere calls a month [own] | Author must be credited (name and photo; at least the photo when space is tight) and the review reachable on Google Maps [own]. That shows a reviewer's identity, which repo rule 2 rules out | $0 inside the cap; then $25 per 1,000 [own] | — | Live | **Do not use** (D3). Link to Google Maps instead |
| **Link to Google Maps** by place ID | One tap to Google's own page | Every matched place | None | A link only | $0 | — | — | **Use now** (after IDs are matched) |
| **Tripadvisor Content API** (old) | Rating, count, snippets | — | Old API is no longer updated; replaced by "Terra" [own] | Old display rules: logo near content; only 5-bubble reviews of 4+ places may be quoted [own] | Old: 5,000 free calls a month, card needed [own] | — | — | **Do not use** (retired) |
| **Tripadvisor Terra API** | Rating, count, recent reviews | Not measured | First 1,000 billable items free **once per account**, no monthly reset [own] | Caching, copying or storing content is not allowed; only the location ID, for speed [own]. Link-back rules not checked | Then $0.009 to $0.015 each [own]. **Account and paid: Nilay's decision (D10)** | No storing, so no history | — | **Do not use** now |
| **Yelp Places API** | Ratings, excerpts | Kenya not mentioned [own] | Free trial only [own] | Per licence | Paid after the trial | Weak in Kenya | — | **Do not use** |
| **Foursquare tips** | Short user tips | Not measured | Tips page not found [not checked]; a snippet says tips are a paid premium endpoint [2nd] | Not checked | Paid [2nd] | — | — | **Do not use** |
| **EatOut Kenya reviews** | Restaurant reviews and lists | Not measured | No terms page found; the footer "Terms" link opens a lists page [own] | Not readable | — | — | — | **Use after written permission** (D5); link out meanwhile |
| **Paid vendor review text** (B27) | Google review excerpts | — | — | Founder's risk; review text switch off | Paid. Nilay's decision | — | — | **Do not use** (N8) |

What this means for N4 ("short credited reviews from a free API"): **no free API gives review text we may show without a reviewer's identity, or keep.** The honest offer is: our Takes, the live Google rating and count (after D2), and a link to Google Maps for the reviews.

### 2c. Events

Every event card links only to the organiser's official ticket page. We never show a personal phone number or a personal M-Pesa till as a way to pay (T51).

EVENTS-TABLE-PENDING

### 2d. Social trends

Outside buzz and Plansy Trending stay two separate scores; buzz never changes a rating (30 Nov note, section 6).

| Source | What it covers | Nairobi coverage | Limits | Terms (storage, display, credit, deletion) | Cost | Gaps | Refresh | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Our in-app signals** (N5) | Saves, pitches, Takes, picks, votes, bookings, shares, Tilly asks | Staging only; not measured on real users | Counts only from users with a normal trust score, at least 15 different users (Trending rule, `docs/product/05`) | Ours. Aggregates only, never one person's actions | $0 | Thin until people use the app | Hourly | **Use now.** The main trending signal (T22: rise against the place's own normal level) |
| **Instagram hashtag search** (official API) | Recent and top posts for a hashtag | Not measured | 30 different hashtags per 7 days per account [own]. Needs the "Instagram Public Content Access" feature and App Review [own]. Business Verification not named on that page [own]; plan/19 waits for it anyway | Meta Platform Terms: delete data when Meta or the user asks; "surveillance" of people, places, groups or events is barred [own]. We keep counts only, never usernames. Legal should read that clause before launch | $0. Needs Meta app and **account**: Nilay's (D7) | Leads only, not a feed | Daily (30 tags a week does not allow hourly) | **Use after D7** |
| **Instagram Business Discovery** | For public business and creator accounts we name: followers, post count, likes, comments, views per post [own] | Not measured. The seed list is `services/discovery/config/seeds/nairobi-ig-accounts.txt` | Platform limit 200 calls per hour per user [own]. Age-gated accounts not returned [own] | As above | $0. Same app (D7) | Only accounts we name | Nightly (2–4 a day Thu–Sat) | **Use after D7** |
| **Venue-connected Instagram, Facebook Page, TikTok** | That venue's own posts and reach, with its consent | 0 connected | Needs the claim flow and each platform's approval | The venue's consent | $0 | Few at first | Nightly | **Use after** the venue connects |
| **Ticket-page signals** | "Sold out", "few left", tiers sold out, extra dates | Same sites as 2c | Same as 2c | Facts only | $0 | Only where 2c allows | Daily; hourly on the day | **Use** where 2c says use |
| **News and blog feeds** (RSS) | Mentions of a place or event | 57 feeds listed in `services/discovery/config/cities/nairobi.toml`, all off | Per feed | Facts and a link; no copied text | $0 | Mentions, not counts | Daily | **Use after** each feed's terms are cleared, as for venue sites |
| **TikTok** | See section 4 | — | — | Terms bar automated collection [own] | — | No free route | — | **Do not use** beyond section 4 |
| **X (Twitter) API** | Posts | — | The page answered "payment required" [not checked]; the 30 Nov note found about $0.005 per post read [2nd] | — | Paid | Little Nairobi value | — | **Do not use** |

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

The 100-place hand check (P2 2.11, N7) is spread across these ten rows, so each area gets its own pass mark, not one city-wide number.

## 4. TikTok: the options and a recommendation

What we found on TikTok's own pages on 8 Dec 2026:

| Option | What it gives | Can a commercial app in Kenya use it? | Verdict |
| --- | --- | --- | --- |
| Research API | Public videos and trends data | No. Only academic and not-for-profit researchers, "independent of commercial interests", in listed regions (not Kenya) [own] | Not available to us |
| Commercial Content API | The ads library | EU ads data only, needs an application [own] | No use for Nairobi |
| Display API (with Login Kit) | A connected user's profile and own public videos [own] | Yes, but only for an account that connects itself | **Use** for venues that connect their TikTok after a claim (already designed: `tiktok_connected` source, off) |
| Embeds (oEmbed) | A player for one public video from its link [own] | Yes, for a link someone sends us. TikTok marks this embed route as being phased out in favour of its Embed Player [own] | **Use** for links venues, promoters or users send us |
| Creative Center trends page | Trending hashtags and sounds by country | Shows log-in buttons; Kenya coverage and reuse terms not checked [own, partial] | Not checked; do not build on it |
| Our own TikTok reader | Trends by scraping | TikTok's terms bar "automated scripts to collect information" [own]. Repo rule 1 | **Never built by us** |
| Unofficial tools (for example TikTok-Api) run by Nilay | Hashtag and trend pulls | Nilay's own lane, at his own risk, through the ps03 import route | Nilay's choice; not designed here |
| A paid social-data vendor | Trend data | Paid: Nilay's decision; not priced here | Not now |

**Recommendation (D8):** no TikTok trend source in this sprint. Trending runs on our in-app signals, ticket-page signals and Instagram (after D7). From TikTok we take only what venues connect and the links people send us, shown as embeds with credit. If Nilay wants TikTok trends anyway, he runs that himself and the data enters through the ps03 import route, tagged as his source, with its own kill switch.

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
| 2.8 Trend signals and one trending score | In-app signals hourly; ticket-page signals daily; Instagram after D7; TikTok as section 4 | D1; D7 for Instagram |
| 2.9 Import route for Nilay's own data | Sources marked "Nilay's own lane" here (TikTok unofficial tools, logged-in or blocked sites) | ps03 design |
| 2.10 Venue claims and partner feeds | Claims now; feeds as D5 answers arrive | D1 |
| 2.11 Data-quality page by area; 100-place hand check | Section 3: fills every "not measured" cell; hand check spread over the ten area rows | 2.1 |
| 2.12 Scheduled jobs | Places weekly (Overture loads each monthly release; OSM from Geofabrik); events daily; trends hourly (Instagram daily, inside its limits). Retries and an alert on failure; disk under 80% | 2.1, 2.6, 2.8 |
| 2.13 Takedown drill | Every source here has a deletion line; the drill removes one item from each kind (place, review, event, social) within 24 hours | 2.1 |

## 6. Sources read, with dates

SOURCES-PENDING
