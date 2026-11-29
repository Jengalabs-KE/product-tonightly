# Tonightly: discovery beyond parties (new venues, hospitality, business and cultural events)

Date: 29 Nov 2026. Status: research for the founder's decision. Not legal advice.

Read first, not repeated here: [always-fresh hub research](2026-11-29-always-fresh-hub-research.md) (legal picture per source, extraction pipeline, thresholds, costs) and [market data and booking research](2026-11-29-market-data-booking-research.md) (Google Places terms, vendors). This report only adds what is new for restaurants, hospitality and business events.

**Honesty note.** Web search here returned many secondary blogs. I could verify: Nairobi's LiquorPay, the Eventbrite search shutdown, Meetup API gating, Luma feeds, Booking.com Demand API gating, several 2026 events and openings. I could NOT verify from primary pages: any current commission rate (Booking.com, Expedia, Trip.com, GetYourGuide, Viator, Airbnb), whether business registrations or liquor applications are publicly listed, EatOut's current terms, KICC, KAM, KEPSA and KNCCI calendars, Sarit Expo's own calendar. Those are marked "unverified". Also "Nairobi Tech Week" returned no hits; I could not confirm it exists in 2026.

---

## 0. Headline findings

1. **The three categories behave differently.** Business events are the easiest (organisers want to be found, many use ticketing platforms and schema.org markup). Hospitality is the richest in money (hotel bookings pay commission) but the most crowded, and the big OTAs gate their data. New restaurants are the hardest to detect automatically and the most valuable for the "always up to date" promise.
2. **No clean public signal says "this place opened".** Kenya's official routes (business registration, liquor licensing) are digital and, as far as I found, not publicly listed. The best early signals are social "coming soon" posts, mall and hotel press releases, and Google Maps status changes. Detection needs two or more independent signals before publishing.
3. **Hotel affiliate money is real but the rates are unclear.** Booking.com appears to pay either 4% (via CJ) or a 25-40% share of its own commission, depending on which source is right. Check before modelling. Expect low single-digit percent of booking value either way.
4. **Business events are the best B2B revenue**: paid listings, featured placement and corporate team-event referrals, not affiliate.
5. **Recommended launch:** Nairobi only, with food openings, weekend hospitality (brunch, day passes, staycations) and a curated business-events feed; about 25-30 human hours per week at launch.

---

## A. New restaurants, bars and cafés

### A1. Sources and how early each signals "new"

| Source | What it gives | Lead time before opening | API / feed | Notes |
|---|---|---|---|---|
| Instagram and TikTok "coming soon" posts (venue and founder accounts, local foodie and nightlife accounts) | Name, area, teaser dates, menu | Weeks to months (earliest public signal) | None usable; no public API for hashtag or location discovery | Legal and ToS risk; see sister report. Human-assisted tracking of a short list of accounts is the safe form |
| Mall and developer tenant announcements (Sarit, Westgate, The Hub, Two Rivers, GTC, Village Market) | "Now open" and "coming soon" tenants | Weeks to months | Websites, press releases, social | Chains dominate. E.g. [Grilll Shack at Westgate](https://voyagesafriq.com/?p=11770) |
| Hotel and chain press releases | Hotel restaurant relaunches, e.g. [Serena's Pan-Asian restaurant](https://voyagesafriq.com/?p=13107) | Days to weeks | RSS on many news sites | Reliable but PR-polished |
| Franchise and brand news ([TGI Fridays via PrideInn, June 2026](https://the-star.co.ke/business/2026-06-02-prideinn-signs-franchise-deal-to-bring-tgi-fridays-to-kenya); [Papa John's, Jan 2026](https://allafrica.com/stories/202601280430.html); [Chicken Cottage](https://www.standardmedia.co.ke/sports/amp/enterprise/article/2001539905/fuel-stations-emerge-as-kenya-new-retail-hubs-for-fast-food-chains)) | Announced outlets and locations | Months | News RSS | Good for "opening soon" |
| Local press lifestyle desks (Capital FM Lifestyle, Citizen Digital, Standard, Nation, The Star) | Roundups such as [7 new Nairobi restaurants (2023, old)](https://www.capitalfm.co.ke/lifestyle/2023/08/10/7-new-nairobi-restaurants-for-your-bucket-list-foodie-adventures) | After opening, days to weeks | Most publish RSS (verify per site) | Lagging confirmation, useful as a second signal |
| [EatOut Kenya](https://www.capitalfm.co.ke/lifestyle/tag/eat-out-kenya/) (guide, reservations, Nairobi Restaurant Week) | Directory, offers, festival lists | At or after opening | No public API found (unverified) | A partner more than a source. [Restaurant Week returned Jan 2026](https://www.capitalfm.co.ke/lifestyle/2026/01/22/nairobi-restaurant-week-returns-for-its-2026-edition) with 70-80 venues, a ready "who is active" list each January |
| Google Maps new listings and status | New place pages, `businessStatus` (OPERATIONAL, CLOSED_TEMPORARILY, CLOSED_PERMANENTLY; and I saw a reference to a FutureOpening value, verify in the [Places docs](https://developers.google.com/maps/documentation/places/web-service/policies)) | Often at or just before opening | Places API (paid); caching limits in [sister report](2026-11-29-market-data-booking-research.md) | No "opening date" field found. Detect "new" by a new `place_id` appearing in a grid scan, or a status flip. Storing `place_id` is allowed indefinitely |
| Nairobi liquor licensing ([LiquorPay](https://www.citizen.digital/news/nairobi-county-unveils-fully-digital-platform-to-streamline-liquor-licensing-n376638), launched early 2026; [provisional 21-day licence](https://allafrica.com/stories/202602240353.html)) | Bars and restaurants that serve alcohol | Weeks before opening | I found no public list of applications or notices | Not usable as a feed today. Ask the county whether licensed-outlet data is open |
| Business registration (BRS v2 on eCitizen) and [Kenya Gazette](https://new.kenyalaw.org/akn/ke/officialGazette/gazette/2023-12-22/268/eng@2023-12-22/source) | Company and business names | Months, but weak | No public bulk feed found; the Gazette covers specific notice types, and I could not confirm business-name notices | Low value: a registered name is not an opening. Skip |
| Food bloggers, newsletters | Reviews, "just opened" posts | At or after opening | RSS where blogs | Human-curated list of 15-20 sources |
| Delivery and booking apps (Glovo, Uber Eats, Bolt Food, Dineout-type apps) | New merchants appear | At or after opening | None public | Observation only |

### A2. Detecting "new" and verifying
- **Candidate generation:** (1) weekly Google Places grid scan per Nairobi neighbourhood to catch new `place_id`s and status flips; (2) social and press agents extracting "opening", "soft launch", "pop-up" phrases with a venue name and a date; (3) mall, hotel and chain pages monitored for diffs.
- **Entity match:** match every candidate to a canonical venue (name plus coordinates plus phone) to avoid duplicates and "new" claims on old places that merely changed name or owner.
- **Confidence score (suggested):** +40 official source (the venue's own post or site), +25 second independent source, +20 a Google place exists with recent photos or reviews, +10 phone or WhatsApp answers, +5 menu or booking link live. Subtract for single-source, stale posts, no address.
- **Publishing rule:** under 50 hidden; 50-79 tagged "opening soon, unconfirmed" and queued for a human; 80+ auto-published with a source link. Date-bearing claims ("opens 5 Dec") always show the source and are rechecked 48 hours before the date.
- **A human checks:** all "opening soon" items before they hit the feed, all closure reports (closures hurt the venue; need two signals), all pop-ups, and any chef move. A call or WhatsApp to the venue is the strongest check. Fake or stale risk: ghost kitchens, copied poster dates, accounts that never open.
- **Closures:** a status flip to CLOSED_PERMANENTLY plus a social post saying "closed" or no activity for 60 days; human confirm, then archive the venue and keep the page redirecting.

### A3. Legal and terms risk (brief)
General picture: see the [sister report](2026-11-29-always-fresh-hub-research.md). Specific to this category: Google Places storage limits (store `place_id`, refresh the rest) are the main constraint; Instagram and TikTok scraping is the highest ToS risk, so prefer manual monitoring of public posts plus venue-submitted info; photos and menus are copyrighted, so link out or use venue-provided images only; naming a venue as closed is a defamation and commercial risk, so publish only verified closures. Liquor licence data, if it ever opens, is public-body data and low risk.

### A4. Data fields
Name, category and cuisine, neighbourhood and coordinates, status (coming soon, soft launch, open, pop-up, closed), expected or actual opening date, owner or chef and previous venue (for chef moves), price band, booking or reservation link (EatOut, own site, WhatsApp), menu link, hours, alcohol served (relevant to nightlife), photo credit and licence, source URLs, confidence score, last verified date.

---

## B. Hospitality: hotels, staycations, spas, rooftops, brunch, day passes, getaways

### B1. Sources

| Source | What it gives | API / feed | Money |
|---|---|---|---|
| Hotel websites and "special offers" pages ([Serena brunch](https://www.serenahotels.com/offers/sunday-brunch-nairobi) and [stay-and-brunch](https://www.serenahotels.com/offers/brunch-stay-weekend-offer), [Dusit weekend package](https://www.dusit.com/dusitprincess-hotelresidencesnairobi/specialoffers/5117), [Muthu Silver Springs day pass at KES 3,000](https://www.muthuhotelsmgm.com/muthu-silver-springs-hotel/special-offers/all-inclusive-daypass.html)) | Dated offers, prices, brunch schedules | Plain HTML; check for schema.org `Offer` or `Event` markup per site (unverified) | Direct partnership, or a referral fee negotiated per hotel |
| Hotel chain press rooms ([IHG voco Nairobi Airport Suites, Sept 2026](https://www.ihgplc.com/en/news-and-media/news-releases/2026/voco-hotels-says-come-on-in-to-east-africa-with-the-opening-of-voco-nairobi-airport-suites), [Swiss-Belhotel The Gama](https://www.hospitalitynet.org/announcement/41013877/swiss-belhotel-international-strengthens-africa-portfolio-with-the-launch-of-the-gama-by-swiss-belhotel-kilimani-nairobi), Ascott's Citadines Westview, MGM Muthu's [Mara River Lodge](https://standardmedia.co.ke/sports/amp/business/article/2001539115/global-hotels-bet-big-on-maasai-mara-as-tourism-earnings-surge)) | New hotels and rebrands | Press pages, trade sites such as Hospitality Net | None directly |
| Booking.com | Inventory and prices | [Demand API](https://developers.booking.com/demand/docs/getting-started/prerequisites) needs registration as a Managed Affiliate Partner via an account manager; 3.2 is pilot-only | See affiliate section |
| Expedia Group | Inventory | [Rapid API](https://developers.expediagroup.com/rapid/setup/launch-requirements/b2c-standalone) with launch requirements; [TAAP](https://www.altexsoft.com/blog/travel/expedia-taap-rapid-api-partner-solutions/) for agencies | Agency commission; rates not public |
| Trip.com, Airbnb, GetYourGuide, Viator | Hotels, stays, tours | Affiliate or partner programmes; I could not verify current Trip.com or Airbnb terms | See below |
| Maps and listing pages for spas, rooftops, gyms | Hours, rating, status | Places API | None |
| Kenyan travel deal sites and tour operators (Naivasha, Nanyuki, Diani, Maasai Mara packages) | Weekend deals | HTML; WhatsApp | Referral fees possible; unverified |
| Social posts by hotels (Instagram, Facebook) | Last-minute offers, brunch themes | None usable | Same ToS risk as A |

How early they signal: hotels announce offers 1-4 weeks ahead; openings are signalled by press release up to a year ahead but dates slip, so show "opening soon" only with an operator source. Day passes and brunch pages change quietly, so they need diff monitoring more than discovery.

### B2. Affiliate and API access (what I could and could not confirm)
- **Booking.com.** Per a [secondary teardown](https://track360.io/blog/booking-com-affiliate-partner-program-operator-teardown-2026), applicants are routed to CJ and paid 4% of stays since mid-2025, while [other guides](https://www.makeinfluence.com/en/academy/booking-coms-affiliate-program-how-travel-creators-earn-commission) describe a 25-40% share of Booking.com's commission. Pay is on completed stays. The official [Demand API](https://developers.booking.com/demand/docs/getting-started/prerequisites) is for managed partners only, so launch with CJ links and widgets, not the API.
- **Expedia.** TAAP and Rapid exist; rates are not public. Expedia rules say partners cannot call their own charges a "fee".
- **GetYourGuide and Viator.** Directories cite about 8% for GetYourGuide (some say 5-7%), Viator rate unconfirmed. Use for Maasai Mara and Naivasha activities. [Sources disagree](https://uppromote.com/affiliate-directory/getyourguide/).
- **Trip.com, Airbnb.** Unverified; check their partner pages before relying on them.
- **Direct hotel deals** can beat any affiliate: ask Nairobi hotels for 8-12% on tracked bookings (my assumption, test it).

### B3. Detecting new and verifying
Offers: diff-monitor each partner hotel's offers page weekly; extract dates, price and booking link; auto-expire at the end date. Staleness is the main risk: one search result showed Easter 2026 offers still live in November, and a brunch date already past. Rule: an offer without an end date or with a past date is hidden. New hotels: operator press release plus a live booking page (Booking.com or own site) means open; before that, "opening soon". Human checks: any price above a set threshold, all first-time hotels, and any "deal" claim without a booking link.

### B4. Legal
OTA content (photos, descriptions, price data) has strict API terms; do not scrape Booking.com, Expedia or Airbnb pages. Link out with affiliate parameters and disclose affiliate links clearly. Hotel-owned offer pages are public marketing, low risk if you summarise, link and credit; ask for permission to show hotel photos. Prices must be shown with "as of" timestamps to avoid misleading-price claims.

### B5. Data fields
Property name, type (hotel, lodge, serviced apartment, spa, rooftop, gym or pool), area and coordinates, offer type (staycation, brunch, day pass, package), price per person or per night with currency and date seen, deal start and end dates, inclusions (meals, drinks, spa), age and dress rules, booking link, affiliate flag, cancellation terms, drive time from Nairobi (for getaways), contact or WhatsApp, source URL, last verified.

---

## C. Business, professional and consumer events

### C1. Sources

| Source | Use | API / feed |
|---|---|---|
| [Africa Tech Summit Nairobi](https://www.africatechsummit.com/nairobi/host-venue/) (Feb 2027 dates [10-11 Feb at Sarit Expo Centre](https://dealroom.co/events/africa-tech-summit-nairobi-2027/)), [AfricArena Nairobi](https://nextbillion.net/calendar/africarena-nairobi-summit-2026/), [Startup Grind Nairobi Week](https://www.startupgrind.com/events/details/startup-grind-nairobi-presents-startup-grind-nairobi-week-deep-tech-frontier/), [TechCabal mixers](https://techcabal.com/2026/06/30/nairobi-techcabal-road-to-moonshot-mixer/) | Tech and startup | Organiser sites; check JSON-LD |
| [Nairobi International Trade Fair](https://citizen.digital/article/over-25-countries-to-attend-nairobi-trade-fair-as-ask-targets-investment-and-exports-n389091) (ASK, Jamhuri Park, 28 Sep-4 Oct 2026; 500+ exhibitors, 25+ countries) | Consumer and trade fair, fixed annual date | ASK site; press |
| Sarit Expo Centre, KICC, other venue calendars (e.g. [Agritec Africa and WHX at Sarit](https://www.tradefairdates.com/Nairobi-X388-S2-Fairs-Nairobi.html)) | Venue-led pipeline | Venue pages; I found no official calendars for Sarit or KICC (unverified) |
| [AmCham Business Summit](https://kenyanwallstreet.com/amcham-business-summit-2026) (9-10 Sep 2026, Windsor), embassy and EABC events | Policy and trade | Org sites and press; no standalone KAM or KEPSA calendar found |
| 10times, AllConferences, ConferenceIndex, tradefairdates | Wide net, finds the long tail | HTML only; ToS restrict scraping (unverified); use as leads, then confirm on the organiser's page |
| Eventbrite | Ticketing | [Public Event Search API shut Dec 2019](https://groups.google.com/g/eventbrite-api/c/FT2MsDswdrA); only owner-scoped access now. Organisers can give you an authorised token or feed; otherwise read public pages with schema.org markup |
| [Luma](https://help.luma.com/p/ical-syncing) | Tech and community events | iCal feeds per calendar and per city; [official API](https://docs.luma.com/reference/get_v1-calendars-events-list) is for calendar owners (reported Plus plan). City iCal feeds are the cheapest legitimate source |
| [Meetup](https://help.meetup.com/hc/en-us/articles/41467209211917-What-happens-to-my-API-access-when-my-Meetup-Pro-subscription-expires) | Community groups | GraphQL API restricted to Pro subscribers; approval not guaranteed |
| LinkedIn events | Professional | No public API for discovery; do not scrape |
| Chambers (KNCCI), KAM, KEPSA, EU, embassies | Networking, trade missions | Websites and newsletters; subscribe a team inbox and parse emails. Newsletter ingestion is the best low-risk route |
| Culture: markets, food festivals, [Nairobi Restaurant Week](https://www.standardmedia.co.ke/business/events/article/2001539334/nairobi-restaurant-week-kicks-off-with-curated-menus-after-years-long-hiatus), art and cultural calendars | Consumer events | Mix |

Lead time: business events are announced 2-12 months ahead, with the annual ones repeating at near-fixed dates, so a **recurring-event table** (annual summits, ASK fair, Restaurant Week) lets Tonightly show them long before the new edition is formally announced, marked "date expected, unconfirmed".

### C2. Detecting new and verifying
Use schema.org `Event` markup when present (name, startDate, location, offers, organizer); otherwise LLM extraction as in the sister report. Verification: organiser's own domain beats aggregator; cross-check venue, date and registration link; flag events whose only source is an aggregator. Dates often move: re-check 14 days and 3 days before. Fake conference risk (predatory "summits" with no real organiser, a known pattern globally) means a human checks any event with a paid registration over a threshold, no named organiser or a brand-new domain. The sister report's thresholds apply.

### C3. Legal
Aggregators (10times and similar) forbid scraping in their terms (unverified) and rely on a database right argument in some jurisdictions; use them for discovery only, then cite the organiser. Eventbrite and Luma: use feeds and organiser authorisation. Event names and dates are facts; posters and descriptions are copyrighted, so write your own short summary. Government and embassy events are public information, low risk.

### C4. Data fields
Event name, type (expo, trade fair, conference, summit, networking, meetup, consumer fair, market, festival), dates and times and timezone, venue and map pin, organiser and contact, ticket or registration link and cost, exhibitor or speaker list link, sectors and audience (founders, procurement, students, families), language, dress code, capacity, expected attendees, recurring pattern, sponsor tags, B2B flag, last verified.

---

## 1. Revenue by category

| Category | Revenue | Size and certainty |
|---|---|---|
| Hotels and stays | Booking.com via CJ (4% or 25-40% of commission, unconfirmed), direct hotel referral deals, Expedia and Trip.com if approved | Richest per transaction. Estimate (my assumption): a KES 15,000 two-night stay at 4% earns KES 600; 100 bookings a month is KES 60,000. Needs traffic and intent |
| Tours and getaways | GetYourGuide and Viator around 8% (unconfirmed), direct tour operator deals | Good for Mara, Naivasha, Diani |
| Brunch, day passes, spas | Per-booking referral or flat listing fee from the venue | Small per item, high volume if integrated with booking |
| Restaurants and bars | Featured "new this week" slots, reservation referral (EatOut or direct), sponsored openings. Past directory pricing was [KSh 5,000 a month (2017, dated)](https://issuu.com/getyummy/docs/yummy_nrw_issue_-_issuu) | Venues will pay for a launch spotlight; set a clear "sponsored" label |
| Business events | Paid and featured listings for organisers, ticket referral, email newsletter sponsorship, exhibitor lead tools | Highest margin, B2B decision makers |
| B2B offers | Corporate outings and team-event packages (venue plus booking plus catering), sold as a concierge service with a markup or commission | Sales-led; start by testing with 5 companies |
| Sponsored discovery | Brands pay to be "opening this week" | Risk of trust loss if not labelled |

Rule: affiliate links never change ranking. Rank by relevance; label "sponsored" and "affiliate".

---

## 2. Product changes

### Category taxonomy (top level, one primary plus tags)
1. Food (restaurants, cafés, street food, new openings)
2. Drinks (bars, wine, craft, rooftops)
3. Nightlife (clubs, parties, live music)
4. Events (concerts, shows, sports)
5. Hospitality (hotels, staycations, brunch, day passes)
6. Business (expos, conferences, networking, meetups)
7. Family (kids, markets, parks)
8. Culture (art, theatre, festivals)
9. Wellness (spas, gyms, yoga, retreats)
10. Getaways (Naivasha, Nanyuki, Diani, Maasai Mara; drive time and weekend length)

Cross-cutting tags: new, free, outdoor, budget band, group size, dress, alcohol, accessibility, time (tonight, weekend, month).

### Feeds
- **New this week:** newly opened or newly launched venues, menus and chef moves (confidence 80+).
- **Opening soon:** unconfirmed or dated future openings, with a "notify me" button.
- **This weekend:** events, brunches and short getaway deals.
- **Business this month:** conferences, expos, networking, tagged by sector.
- **Deals and staycations:** time-limited hotel offers, expiring soonest first.
- **Closing / last chance:** end of an offer, or a venue closing down (verified).

### Personalisation
Onboard with 3 taps: who (student, young professional, founder or executive, family, visitor), budget and neighbourhood. Use signals (saves, clicks, calendar adds). Professional: Business this month, expos in their sector, networking nights, brunch with colleagues. Student: parties, free events, budget food, day passes. Family: markets, brunch with kids, Sunday getaways. Visitor or expat: openings, rooftops, getaways. Email and push digests per persona; business users get a weekly Monday digest. Keep the per-user model simple: category weights plus a budget and distance filter before anything fancy.

---

## 3. Phased recommendation

### Phase 0: launch in Nairobi (months 0-2)
- **Food:** manually seeded 150-250 venues; new-opening tracking from press, mall and chain pages, plus a short social watch list; weekly Places grid scan for 4-6 neighbourhoods.
- **Hospitality:** 20-30 partner hotels (Serena, Dusit, Sarova, Kempinski, Hilton, Muthu, Four Points, Radisson and similar) for brunches, day passes and weekend packages; Booking.com via CJ for stay links (apply early, approval takes time).
- **Business:** curated list from Luma city iCal, organiser sites, venue pages (Sarit, KICC, Windsor), chambers and embassies by newsletter, plus the recurring-events table (ASK fair, Africa Tech Summit, AmCham, Restaurant Week).
- No scraping of Instagram, TikTok or OTA pages; no Eventbrite scraping.

### Phase 1: months 3-6
Add getaways (Naivasha, Nanyuki, Diani, Mara) with GetYourGuide and Viator links; Google Places-based closure detection; venue self-serve submission; paid launch spotlights; first B2B corporate-outings pilot; second source for each event (newsletter ingestion).

### Phase 2: months 6-12
Mombasa and Kisumu; direct hotel rate deals; Expedia and Trip.com if approved; expo exhibitor tools and organiser dashboard; partnership with a ticketing platform (Quicket, Ticketsasa, Mookh from the [sister report](2026-11-29-always-fresh-hub-research.md)) for feeds.

### Human team workload per week (Nairobi, my estimate)
| Task | Hours/week at launch | Hours/week after 6 months |
|---|---|---|
| Review "opening soon" and new venue queue (30-50 items) | 5 | 8 |
| Call or message venues to confirm openings and closures | 3 | 4 |
| Hospitality offers check (expiry, price, link) for 25 hotels | 4 | 6 |
| Business events review (20-40 items, flag fakes) | 5 | 6 |
| Source maintenance (newsletters, watch list, broken feeds) | 3 | 4 |
| Partner outreach and sales (venues, hotels, organisers) | 8 | 15 |
| Quality sweep (stale items, user reports) | 3 | 4 |
| **Total** | **~31** | **~47** |
That is about one full-time curator plus part-time sales, or two part-timers. Costs from the sister report apply; adding Places grid scans for new-venue detection should be budgeted against the [Places pricing](2026-11-29-market-data-booking-research.md) at 10,000 calls a month.

### Decisions for the founder
1. Apply now to the Booking.com programme (through CJ) and ask for the actual rate in writing.
2. Approve manual (human) watching of social "coming soon" posts versus automated collection (legal risk in the sister report).
3. Decide whether business events are a launch feature or a Phase 1 feature; I recommend launch because they are the easiest to verify and the best B2B revenue.
4. Ask Nairobi County whether licensed-outlet data can be shared; a partnership would give the earliest legal "new" signal for bars.
5. Verify before any model: current commission rates, 10times and AllConferences terms, EatOut partnership terms.

---

## Sources
All linked inline above. Key unverified items: commission rates, 10times terms, official Sarit, KICC, KAM, KEPSA and KNCCI calendars, availability of liquor-licence and business-registration lists, Trip.com and Airbnb programmes.
