# E. Market research: "what are we doing tonight?" group app (Kenya first, worldwide design)

Date of research: 29 Nov 2026. Method: web search plus page fetches. Many search results were secondary (vendor blogs, news). Each claim is tagged where it is unverified. Where I could not find a figure I say so rather than guess.

---

## 0. Headline findings

1. The gap is real. Nobody owns the whole loop of group decision, booking, plan management, bill split and review. Google Maps has group lists and voting (since 2023) and now Gemini "Ask Maps" itineraries (Nov 2026). Beli does social ranking. Partiful does invites. Booking platforms (OpenTable, Resy, TheFork, Eat App) do tables. No one stitches them, and none is good in Nairobi.
2. Big platforms moved into AI booking in 2025-26 (Google AI Mode, ChatGPT with Yelp/OpenTable/Resy, Perplexity, Yelp Host, Google Maps calling businesses). The AI layer alone is therefore not a moat. The moat is the group, the social graph, local supply (WhatsApp/phone-only venues) and M-Pesa.
3. "Every Google Maps place with reviews from several sources" cannot be done lawfully by copying Google. Google's terms bar saving names, addresses and reviews, and caching lat/lng beyond 30 days. A lawful plan: open base layer (Overture, which includes Foursquare OS Places, plus OpenStreetMap) + Google Places API live look-ups by place_id for display only + first-party reviews (your users and owner-claimed listings) + licensed partner APIs. Show Google reviews live with attribution, never store them.
4. In Nairobi, bookings run on phone and WhatsApp. The realistic first version is "request via WhatsApp/phone-call agent and confirm to the group", not API booking. Only a minority of venues sit on a reservation system (EatOut resells Eat App).
5. Ticketing in Kenya: Mookh, Ticketsasa (Pesapal product), and Quicket (Ticketmaster-owned, launched in Kenya Aug 2026) exist. Eventbrite's public search API has been closed since 2019, so event discovery needs partnerships, venue pages and Instagram curation.

---

## 1. Competitors

### 1.1 Group decision and social

| Product | Does well | Gaps | Revenue model | AI agent? |
|---|---|---|---|---|
| **Google Maps** (lists, group planning, Ask Maps/Gemini) | Biggest dataset; shared lists where members add places and vote with emoji ([TechCrunch 2023](https://techcrunch.com/2023/11/15/google-maps-gets-more-social-feature-help-you-collaborate-with-friends)). Nov 2026: Ask Maps builds day itineraries, finds appointments, searches saved lists, in 200+ countries; appointment finding US first ([Google blog](https://blog.google/products-and-platforms/products/maps/ask-maps-holiday-travel-features-2026/)). | Not a social network; no friends' feed; no bill split; thin in Africa for bookings. | Ads and Maps Platform fees. | Yes (Gemini Ask Maps; AI Mode booking). |
| **Beli** | Friend-ranked restaurant lists, strong in US cities. About 1.1M monthly active users by Oct 2025, raised about $5.3M total ([CB Insights](https://www.cbinsights.com/company/beli); figures from an aggregator, treat as approximate). | Solo ranking, not group decision; no booking depth; few venues in Africa. | Not clear; early stage (unverified). | None found. |
| **Partiful** | Free, beautiful invites, RSVPs, reminders; Gen Z habit. Raised about $27.4M, last round $20M Series A in 2022 ([Crunchbase via search](https://crunchbase.com/organization/partiful)). Snapchat launched in-app event planning on 10 Sep 2026, aiming at Partiful. | Not about picking a venue; no discovery. | Commerce add-ons (group orders of drinks/snacks) and 2026 ticketing for paid events ([Sacra](https://sacra.com/research/partiful), aggregator, treat with care). | None found. |
| **Howler / Fork-type apps** | Not verified: my searches returned nothing on Howler, so I cannot describe it. | n/a | n/a | n/a |
| **Yelp** | Reviews, Yelp Reservations/Waitlist, Yelp Host voice agent that answers restaurant calls (OpenTable integration added 28 Jul, over 1M calls handled since Oct 2025, per [PPC Land](https://ppc.land/chatgpt-gains-yelp-table-booking-as-65-want-action-in-ai-local-search/)). Reservations are going into ChatGPT (Aug 2026, [Android Authority](https://androidauthority.com/chatgpt-restaurant-reservations-and-waitlists-3696712)). | Almost no Kenya coverage; not group-first. | Advertising, plus restaurant software. | Yes. |
| **TripAdvisor / TheFork** | Huge review base; TheFork is Europe's booking leader. | Tourist-focused; TheFork has no Kenya presence I could confirm. AI features not confirmed in my searches. | Ads, booking commission, SaaS. | Not confirmed. |

### 1.2 Booking platforms

- **OpenTable:** network cover fees reported at about $1-1.50 per seated diner plus 2% on some transactions (secondary source, [Capterra](https://www.capterra.com/p/17313/OpenTable-for-Restaurants/pricing/); verify). Joined OpenAI Operator preview ([OpenTable](https://www.opentable.com/restaurant-solutions/resources/openai)); in ChatGPT and Perplexity. Gap: little or no Africa supply.
- **Resy:** no per-cover fee; subscription reported at about $249 / $399 / $899 per month (G2 listing, vendor-affiliated, unverified; [G2](https://www.g2.com/products/resyos/pricing)).
- **SevenRooms:** pricing unpublished; figures from $149 to $1,000 per month appear in competitor blogs, so unreliable ([SevenRooms comparison](https://sevenrooms.com/opentable-comparison/)).
- **Eat App:** the reservation system resold in Kenya by EatOut ([Wikipedia](https://en.wikipedia.org/wiki/EatOut), 2026 campaign note).

### 1.3 Events and going out

- **Eventbrite:** now owned by Bending Spoons (closed Mar 2026, [SimpleTix](https://www.simpletix.com/eventbrites-new-owner-just-cut-staff-what-it-means-for-event-organizers-in-2026/)). Fees commonly quoted 3.7% + $1.79 per ticket + 2.9% processing in the US (organizer-blog sources conflict; [TickPick](https://www.tickpick.com/blog/organizer/eventbrite-2026-fee-changes)). The public event search API was shut down in Dec 2019 ([Eventbrite changelog](https://www.eventbrite.co/platform/docs/changelog)); the API now serves only your own organization's events.
- **Fever, DICE:** Fever acquired DICE ([Davis Polk](https://www.davispolk.com/experience/fever-acquisition-dice)). No revenue figures found.
- **Zomato District (Eternal, India):** the closest model to your idea in an emerging market: dining reservations plus movies plus events plus shopping in one app; dining-out run rate of about $500M annualised GOV at launch; dining cashback offers (status in 2026 unconfirmed) ([Eternal](https://eternal.com/our-businesses/district), [Business Today](https://www.businesstoday.in/technology/news/story/zomato-launches-district-app-for-dining-and-live-events-experiences-see-details-454001-2024-11-16)). Lesson: a going-out super-app can work when it owns payments and offers.
- Swiggy Dineout: not covered by my searches.

### 1.4 Kenya and Africa

- **EatOut Kenya / EatOut Africa:** the main restaurant guide and reservations engine; reservations via Eat App; runs Nairobi Restaurant Week (2026 edition 22 Jan-1 Feb, 70+ restaurants); Kenya Tourism Board partnership June 2026 ([Capital FM](https://www.capitalfm.co.ke/lifestyle/2026/06/03/ktb-and-eatout-africa-partner-to-position-kenya-as-a-leading-culinary-tourism-destination/), [Capital FM RW](https://www.capitalfm.co.ke/lifestyle/2026/01/22/nairobi-restaurant-week-returns-for-its-2026-edition)). Gaps: guide-style, not group decisions or AI; revenue from partnerships, campaigns and reservation resale. Possible partner or acquirer rather than only a rival.
- **Mookh:** ticketing in Kenya, Uganda, Rwanda; reported 6% commission per ticket (from a rival's comparison page, unverified; [Ticket Fairy](https://www.ticketfairy.com/compare/ticketing/ticket-fairy-vs-mookh)); over 1,000 merchants ([Business Daily](https://www.businessdailyafrica.com/bd/corporate/enterprise/digital-solution-how-i-grew-e-ticketing-business-4971652)).
- **Ticketsasa:** a Pesapal product; fee schedule not found ([Dignited](https://www.dignited.com/102847/websites-to-buy-sell-event-tickets-kenya)).
- **Quicket (Ticketmaster):** launched in Kenya and Uganda; works with festivals and EatOut per one report ([Live Nation](https://news.livenationentertainment.com/news/ticketmaster-enters-east-africa-as-quicket-launches-in-uganda-and-kenya), [AllAfrica Aug 2026](https://allafrica.com/stories/202608260457.html)). Expect global-grade competition in ticketing.
- **Food delivery:** Glovo (about 33% of food delivery per a CAK study cited), Uber Eats (about 21%, 2024), Bolt Food (about 16%, 2024). Uber agreed in July 2026 to buy Delivery Hero (Glovo's parent) for $14.8B, closing expected H2 2027, so Uber would own Glovo and Uber Eats Kenya ([Techweez](https://techweez.com/2026/07/17/uber-buys-out-glovo-its-biggest-rival-in-kenyas-delivery-market/), [Hapakenya](https://hapakenya.com/2026/07/23/what-the-uber-acquisition-of-glovo-means-for-kenyan-customers/)). They are delivery, not going-out, but they own the habit of ordering food on a phone and have restaurant relationships. Bolt can also supply rides (Mookh has a Bolt tie-up).

### 1.5 Who added AI agents recently

- Google: AI Mode restaurant booking (Labs Aug 2025, US for everyone later, UK Apr 2026, [The Star/AFP](https://www.thestar.com.my/tech/tech-news/2025/08/26/googles-ai-mode-can-now-start-making-restaurant-reservations-for-customers)); Maps Ask Maps with itineraries and appointment finding (Nov 2026).
- OpenAI ChatGPT: Yelp reservations/waitlist plus Resy and OpenTable (Aug 2026).
- Perplexity: finds and books via OpenTable ([TechRadar](https://www.techradar.com/ai-platforms-assistants/perplexity-can-help-you-figure-out-where-to-eat-and-book-your-table-too)).
- Yelp Host (restaurant-side voice agent), OpenTable Voice AI (restaurant-side).
- A test by PCWorld found agent booking slow and unreliable in 2025 ([PCWorld](https://www.pcworld.com/article/3123989/i-asked-ai-to-book-dinner-it-made-me-want-to-use-the-app-instead.html)). Implication: reliability and the human group loop are still open.

---

## 2. Data

### 2.1 Google Places API (New): pricing (USD per 1,000 requests, first tier; page undated, fetched 29 Nov 2026)

Source: [Google Maps Platform pricing](https://developers.google.com/maps/billing-and-pricing/pricing)

| SKU | Free per month | Price |
|---|---|---|
| Text Search Pro | 5,000 | $32 |
| Text Search Enterprise | 1,000 | $35 |
| Text Search Enterprise + Atmosphere | 1,000 | $40 |
| Nearby Search Pro / Enterprise / +Atmosphere | 5,000 / 1,000 / 1,000 | $32 / $35 / $40 |
| Place Details Essentials | 10,000 | $5 |
| Place Details Pro | 5,000 | $17 |
| Place Details Enterprise | 1,000 | $20 |
| Place Details Enterprise + Atmosphere | 1,000 | $25 |
| Place Details Photos | 1,000 | $7 |
| Autocomplete Requests | 10,000 | $2.83 |
| Autocomplete session usage | unlimited | $0 |

Volume tiers get cheaper above 100,000 calls. Field masks decide which SKU a request falls in; reviews, ratings and atmosphere fields sit in the Enterprise / Atmosphere tiers. The number of reviews returned per place was not stated on the pages I fetched. A secondary source (ScrapeHero) states a cap of 5 reviews ([ScrapeHero](https://www.scrapehero.com/?p=53334)); I could not confirm it from Google, so verify before designing around it.

Cost illustration: filling Details Enterprise for 1 million places once costs roughly $20,000 at list price (before volume discount). Showing ratings for every place live on every view would cost far more. Hence: use the open layer as the base and call Google only for the places a user opens.

### 2.2 Google terms on caching and storage

- Google's Places policies say "Don't copy and save business names, addresses, or user reviews". Place IDs may be stored indefinitely. Lat/lng may be cached only up to 30 consecutive days, then deleted ([Places policies](https://developers.google.com/maps/documentation/places/web-service/policies)). Terms versions differ by region (EEA terms differ) and an archived May 2025 version is the source of the 30-day wording ([Service Specific Terms archive](https://cloud.google.com/archive/maps-platform/terms/maps-service-terms-20250501)); re-read the current terms with a lawyer.
- Reviews and photos must show author attribution (avatar, name, profile link where space allows), a link back to Google Maps via googleMapsUri, and Google Maps logo/text attribution. Content must not be altered; French places need visit date.
- Practical reading: you can store place_id and your own data, fetch Google content live for display with attribution, and you cannot build your own review database from Google or train/blend it into your own rating.

### 2.3 Is scraping Google reviews allowed?

- Terms: prohibited. Scraping Maps breaks Google's terms of service. The only fully terms-compliant programmatic route is the Places API ([ScrapeHero](https://www.scrapehero.com/?p=53334); [Thunderbit overview](https://thunderbit.com/blog/is-scraping-google-maps-legal) — vendor blogs, not legal advice).
- Litigation: Google sued SerpApi in Dec 2025 under DMCA 1201 ("SearchGuard") in N.D. Cal. ([IPWatchdog](https://ipwatchdog.com/2025/12/26/google-sues-serpapi-parasitic-scraping-circumvention-protection-measures/)). Reporting says in 2026 the court dismissed Google's DMCA claims with leave to amend (blocking scrapers is not copyright circumvention by itself) ([Search Engine Land](https://searchengineland.com/google-loses-key-dmca-claims-against-serpapi-in-scraping-lawsuit-483185)). Status after that is unclear; check the docket. Reddit has a similar suit.
- From memory, not verified by this research: hiQ v. LinkedIn (public data and the CFAA) and Meta v. Bright Data (2024, logged-out scraping) went scrapers' way in US courts, but those are about US federal computer-access law. Contract (terms of service), copyright in review text, database rights (EU), and Google's technical blocking remain risks, and Google is actively litigating.
- Recommendation: do not scrape Google. The risk is account/API-key termination, contract claims, and a business built on data you cannot keep. Also Kenya's Data Protection Act applies to reviewers' names and photos (see section 5).

### 2.4 Lawful alternatives

| Source | What you get | Terms/price | Fit |
|---|---|---|---|
| **Overture Maps Places** | About 72M+ places worldwide (Jan 2026, per a [SafeGraph benchmark](https://www.safegraph.com/?p=947), vendor figure) | Open; each record carries its source license: Foursquare-sourced Apache-2.0, others CDLA-Permissive-2.0; keep Foursquare attribution ([Overture guide](https://docs.overturemaps.org/guides/places)) | Best free global base. No reviews. Quality in Nairobi needs checking. |
| **Foursquare OS Places** | 100M+ places (about 106M, Dec 2025, same benchmark), Apache 2.0 | Now gated on Hugging Face (contact info required); Foursquare asked production users of the public S3 copy to contact them ([Hugging Face](https://huggingface.co/datasets/foursquare/fsq-os-places), [Foursquare](https://docs.foursquare.com/data-products/docs/fsq-places-open-source)) | Basic POI data. No reviews in the open set. |
| **OpenStreetMap** | Community places, opening hours, cuisine tags | ODbL: attribution and share-alike on derived databases | Free; needs a lawyer's read on mixing with other data. Good in Nairobi where mapped; patchy elsewhere. |
| **Yelp Places API (Fusion)** | Business data, up to a few review excerpts on higher tiers | Pricing sources conflict: 2024 report of $7.99 / $9.99 / $14.99 per 1,000; a product-page mirror shows $229 / $643 per month tiers with a 5,000-call trial and review excerpts only on the higher tier ([App Developer Magazine](https://appdevelopermagazine.com/yelp-fusion-api-outrageous-new-pricing/)). Verify. | Weak in Kenya. |
| **TripAdvisor Content API** | Ratings, reviews, photos with required attribution; 5,000 free calls a month in the legacy plan | One source says the legacy Content API sunsets 31 Aug 2026, replaced by a self-serve "Terra" API (1,000 free calls then pay as you go). Conflicting; check the portal ([TripAdvisor FAQ](https://tripadvisor-content-api.readme.io/reference/faq)). | Decent for Nairobi restaurants and hotels; only linkable, attributable. |
| **Apify-type providers** | Scraped Google/TripAdvisor data | These are scrapers; same terms risk passes to you. | Not recommended for core data. |
| **Owner-claimed listings** | Menus, hours, photos, offers, booking links from the venue | Own data, with consent. | The sustainable base in Nairobi. |
| **Your own users** | Reviews, ratings, photos, check-ins | You own them under your terms. | The long-term review asset. |

### 2.5 Recommended lawful data plan

1. **Base layer:** load Overture (which contains Foursquare) as the place index worldwide; merge OSM for Kenya/Nairobi with attribution. Store your own place ID, map each to Google place_id.
2. **Google as live enrichment:** store only place_id (allowed forever). On a place page, fetch rating/reviews/photos/hours with a narrow field mask, show them with Google attribution, never persist them past terms. Cache lat/lng no longer than 30 days if sourced from Google (your own coordinates from Overture/OSM have no such limit). Watch the cost: fetch only on open, cache within terms.
3. **Other review sources:** TripAdvisor (Content/Terra API, attribution) and Yelp where they cover the area; show source badges rather than a blended score you invent. A "combined rating" computed from third-party scores is a legal risk; a "your friends' rating + [Google 4.5 on Google Maps]" display is not.
4. **First-party reviews:** make this the moat: seed Nairobi with creators and a hundred claimed venues; incentivise reviews (badges, perks); AI helps write reviews from voice notes.
5. **Freshness:** use venue-claim dashboards (hours, closures, menus); user reports "closed/moved"; re-sync Overture quarterly (Overture releases regularly); re-fetch Google live. Flag stale listings with a last-verified date.
6. **Cold start in Nairobi:** hand-verify the top 500 venues (restaurants, bars, clubs) and event venues; this is a few weeks of work and beats any global dataset.

---

## 3. Booking: how an agent can book, and what is realistic in Nairobi

| Route | Status | Realistic in Nairobi? |
|---|---|---|
| OpenTable / Resy / SevenRooms partner APIs | Partner programmes, usually apply and be approved; OpenTable/Resy are the ones plugged into ChatGPT/Google/Perplexity. SevenRooms and Resy serve higher-end venues. | Little supply in Kenya. Useful later for global, and for hotels and top venues. |
| TheFork | European network. | No Kenya footprint found. |
| **Eat App** | Reservation system resold in Kenya by EatOut. | Yes, the one reservation system with Nairobi coverage found; pursue a partnership or integration (possibly via EatOut). Verify whether Eat App has a public API. |
| Ticketing APIs | Eventbrite API: your own organization's events only; public search closed 2019. Mookh, Ticketsasa, Quicket: no public API documentation found in my searches. | Do commercial deals: affiliate links/embedded checkout or a reseller agreement. |
| **WhatsApp Business Platform** | Official API, template messages with per-message pricing. Kenya marketing template about $0.0225 (Sh3) per message per a [Kenyans.co.ke report](https://kenyans.co.ke/news/127393-how-much-kenyan-businesses-will-pay-send-whatsapp-messages-october-1); a later Kenyan report says utility templates inside the service window become chargeable from 1 Oct 2026 at about Ksh0.52 (not verified; [Nation](https://nation.africa/kenya/business/kenyan-businesses-face-higher-online-costs-as-whatsapp-stops-free-messages-5573738)). Check [Meta's pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing). | Yes: most Nairobi venues already take bookings on WhatsApp. Agent sends a structured request ("table for 6, Sat 8pm, name X") to the venue's business number; staff reply; agent parses and confirms to the group. Needs venue opt-in; unsolicited messages to venues from an unofficial number risk bans. |
| **AI phone-call agent** | Restaurant-side voice AI is common (about $99-$499 per month per location in vendor blogs; $0.15-0.30 per minute; [Voiceflow](https://www.voiceflow.com/blog/ai-call-agent-for-restaurants)). Consumer-side outbound calling exists in Google Maps (calls businesses to check availability, US first). | Possible as a fallback: Swahili/English/Sheng speech quality and call quality are the risks; check Kenya outbound calling and recording rules and disclosure. Keep a human-in-the-loop fallback for the first year. |
| **Payment: M-Pesa Daraja (STK Push)** | Safaricom Daraja API for STK Push and C2B. Merchant tariffs were cut in Aug 2026 (Buy Goods free up to KSh 500; above that 0.55% capped at KSh 200; [Standard](https://www.standardmedia.co.ke/business/article/2001554316/safaricom-halves-m-pesa-merchant-fees-in-cbk-led-move)). I could not find Daraja-specific fees. | Yes: deposits and bill split via STK Push to each friend's phone. Cards through a gateway (Pesapal, Flutterwave, Stripe where available). |

**Realistic Nairobi design:** tier venues by how they take bookings:
1. Tier A (reservation software, a few dozen venues): API/partner booking.
2. Tier B (WhatsApp, the majority): agent-structured WhatsApp request, with a confirmation timer and a "call instead" fallback.
3. Tier C (phone only, walk-in clubs): AI call or human concierge for large groups; or just "no booking needed, here is the queue time".
Value of the app to venues: fewer no-shows (M-Pesa deposit), larger confirmed groups, and a clean booking message instead of a call.

---

## 4. Events and parties

- **Sources:** Eventbrite (own organizers only via API; public search closed), Ticketsasa, Mookh, Quicket (commercial feeds), venue and promoter Instagram/WhatsApp (largest source in Nairobi; scraping Instagram breaks Meta terms, so use promoter submissions, a "submit your event" form, creator partnerships and official Instagram Graph API for accounts that connect), venue web pages, tourism board, and EatOut events like Nairobi Restaurant Week. Globally: Fever, DICE, Songkick/Bandsintown-type feeds via partnerships (not researched here), plus Ticketmaster Discovery API (not verified here).
- **Private parties (Partiful model):** host creates a page, shares a link, guests RSVP without an account in many cases, group chat/updates, reminders, plus-ones, guest list control; monetised via add-ons (group orders) and now paid ticketing (2026). For your app: private events live inside the group, never in public discovery; hosts can choose "public / friends / invite only"; no location published until RSVP; easy WhatsApp sharing (WhatsApp is the invite channel in Kenya). Treat guest lists as personal data.

---

## 5. Kenya specifics

- **Devices and data:** Communications Authority data: smartphone connections reached about 50.2M in Jan-Mar 2026 and about 52.3M by June 2026; 98.2% of internet users accessed via smartphone; 61.9M mobile data subscriptions at Dec 2025; SIM penetration 149% (multiple SIMs) ([Techweez](https://techweez.com/2026/04/08/kenya-ends-2025-with-149-percent-sim-penetration/), [Tech Trends KE](https://techtrendske.co.ke/2026/09/19/52-million-smartphones-kenya-mobile-data/)). DataReportal counts far fewer unique internet users (about 23-27M, 40-48% penetration) because it counts people, not SIMs/subscriptions ([DataReportal](https://datareportal.com/reports/digital-2026-kenya)). Use the lower figure for planning. Design for low-end Android, intermittent data, small app size, and WhatsApp as the main sharing path.
- **Going-out market:** I found no clean market-size figure for Nairobi nightlife. Signals: EatOut's Restaurant Week with 70+ restaurants, a large ticketing sector (Mookh 1,000+ merchants, Quicket's 2026 entry), Uber/Glovo consolidation. Treat sizing as a research gap; a primary survey and venue counts (Overture/OSM) would fill it.
- **Data Protection Act 2019** (regulator: ODPC):
  - Consent must be express, specific, informed and freely given (ODPC consent guidance, [PwC Kenya](https://www.pwc.com/ke/en/assets/pdf/consent-lawful-basis-under-kenyas-data-protection-act.pdf)). Do not bundle consent for location and contacts into terms; ask at the moment of use, allow refusal and withdrawal.
  - Location and contact-list uploads are personal data; contacts belong to third parties who never consented, so upload hashed phone numbers for matching and delete unmatched ones, or let users invite by link.
  - Reviews carry names/photos; keep a takedown and deletion process.
  - Register as data controller/processor with ODPC; appoint a data protection officer where required; do data protection impact assessments for location tracking; breach notification (72 hours); cross-border transfer rules (cloud servers outside Kenya need safeguards). I am stating these from general knowledge of the Act; confirm with a Kenyan lawyer.
  - Enforcement is real: ODPC has received over 7,600 complaints and resolved about 7,500 (to May 2025, [Global Privacy Assembly entry](https://globalprivacyassembly.org/wp-content/uploads/2025/07/Global-Awards-Entry-Form-2025-Office-of-the-Data-Protection-Commissioner-Kenya-Dispute-Resolution-and-Enforcement.pdf)); fines reported include KES 2.9M (Mulla Pride), KES 700,000 (Liquid Telecom), KES 50,000 (a health app, Feb 2026) ([Clyde & Co](https://www.clydeco.com/en/insights/2023/10/data-protection-compliance-in-kenya-odpc), [AllAfrica](https://allafrica.com/stories/202511100110.html)). I did not find a fine specific to location data.
  - Worldwide: GDPR (EU/UK), CCPA (California), Nigeria NDPA, South Africa POPIA each need their own checklist when you expand.

---

## 6. Feature ideas (30)

Beyond the basics (search, map, profile, reviews):

1. **AI concierge in group chat:** one assistant that proposes 3 options from everyone's constraints. Reason: the core "what are we doing tonight" job.
2. **Swipe-to-match for the group:** each person swipes, app shows overlaps. Reason: fast consensus without arguing.
3. **Poll and vote with deadline and auto-lock:** ends indecision. Reason: groups stall without a cut-off.
4. **Taste profile from history, saves and friends:** powers ranking. Reason: personal relevance beats global rating.
5. **Group taste merge:** intersects profiles for the people attending. Reason: the group is the unit.
6. **Dietary and faith filters** (halal, vegetarian, Jain, Hindu vegetarian, vegan, allergens, alcohol-free): reason: critical in Nairobi's mixed communities; most apps do this badly.
7. **Budget filter with per-head estimate in KES:** reason: price is the top veto in a group.
8. **Split the bill via M-Pesa (STK Push per friend):** reason: settles the social awkwardness and ties payments to your app.
9. **Deposit and no-show protection** via M-Pesa hold: reason: venues will adopt because of it.
10. **"Surprise me":** one tap, one pick, within filters. Reason: lowers decision fatigue.
11. **Travel-time fairness:** choose a place minimising total travel across everyone's start points, with traffic. Reason: Nairobi traffic decides outings.
12. **Safe ride home:** Bolt/Uber deep link, share trip, "everyone got home" check. Reason: safety is a night-out concern, especially for women.
13. **Venue safety and vibe tags** (lighting, security, parking, women-friendly, noise level). Reason: the info Google lacks.
14. **Live "busy now / queue" signals** from check-ins and venue input. Reason: avoids wasted trips.
15. **Parking and security info**: Reason: a top Nairobi concern.
16. **Friends' feed of visits and reviews:** reason: friend trust beats strangers' ratings.
17. **Creator and influencer lists** ("Westlands rooftop spots") with follow and affiliate share. Reason: supplies content and seeds supply.
18. **Voice-note reviews, AI cleans into text, in English/Swahili/Sheng:** reason: removes the effort barrier to reviewing.
19. **Photo-first reviews with receipts verification** (match M-Pesa/booking): reason: fights fake reviews.
20. **Streaks, badges, city stamps, "first to review" credits:** reason: retention and content growth.
21. **Deals and happy-hour calendar, tied to group size:** reason: venues pay for filling quiet nights.
22. **Loyalty across venues (points redeemable at partners):** reason: a switching cost and a venue revenue source.
23. **Restaurant and venue tools:** table book, waitlist, WhatsApp inbox, menus, promos, analytics. Reason: the B2B revenue line and supply of fresh data.
24. **Event hub with private parties and ticketing:** reason: covers parties as well as restaurants.
25. **Shared calendar and reminders (add to Google Calendar, WhatsApp reminders):** reason: stops no-shows.
26. **WhatsApp-native sharing and a bot:** invite and vote without installing the app. Reason: WhatsApp is the distribution channel in Kenya.
27. **Offline and low-data mode:** cached plan and directions. Reason: connectivity and cost.
28. **Plan templates** ("birthday dinner for 12", "date night", "work team outing", "visiting friends"). Reason: saves effort; recurring use case.
29. **Corporate and team events:** reason: higher spend; a B2B product with invoicing.
30. **Accessibility info** (step-free, quiet hours, kids). Reason: an under-served filter.
31. **Group memory:** "your Friday crew's top 10" and a year-in-review. Reason: shareable and sticky.
32. **Dynamic re-plan:** "venue full, 3 alternatives nearby for the same group size". Reason: where the agent proves its value on the night.
33. **Venue-authenticated "claimed" and verified badges.** Reason: trust and a venue sales hook.

---

## 7. Business models and numbers

| Model | Real numbers found | Notes |
|---|---|---|
| Booking fee per cover | OpenTable about $1-1.50 per seated diner in network (unverified secondary source) | Hard in Kenya where venues are small; try a per-booking KES fee only for confirmed M-Pesa deposits. |
| Restaurant SaaS | Resy about $249-$899/month; SevenRooms pricing unpublished (reports $149-$1,000/month); AI phone agent about $99-$499/month per location | In Nairobi price far lower; a WhatsApp inbox + bookings + promos at a low KES monthly tier. Test willingness to pay first. |
| Ticket commission | Mookh reported 6% per ticket (unverified); Eventbrite about 3.7% + $1.79 + 2.9% in the US (conflicting sources) | Resell or embed tickets for a share of the commission; undercutting is hard because Quicket is entering. |
| Payments take rate | M-Pesa merchant tariff 0.55% capped at KSh 200 above KSh 500 (Buy Goods, Aug 2026) | Small margin; value is data and lock-in rather than the fee. |
| Promoted listings and ads | Yelp and Google run on ads; Yelp API alone is $229+/month for access | Add after you have traffic; mark clearly. |
| Dining cashback / offers | Zomato District ran about 10% dining cashback to build volume | Costly; use only to bootstrap. |
| Commerce add-ons | Partiful: group orders and ticketing | For parties: drinks delivery, cake, decor partners. |
| Subscription for users | Not found with numbers; possible "Plus" for AI concierge limits, priority bookings | Low willingness to pay in Kenya; start free, charge venues. |
| Affiliate and referral | Ride-hailing, delivery partners (Bolt, Glovo/Uber Eats) | Low effort revenue. |
| Data and insights | Aggregated demand data to venues and brands | Needs consent compliance under the Data Protection Act. |

Cost to remember: Google Places can be 20-40 USD per 1,000 enterprise calls, voice AI about $0.15-0.30 per minute, WhatsApp about Ksh 0.5-3 per message. At low KES revenue per user, API costs must be controlled by caching within terms and calling Google only on place-open.

---

## 8. Gaps and what I could not verify

- Howler, Swiggy Dineout, TheFork and TripAdvisor's recent AI features: searches returned nothing usable.
- Number of reviews returned by Google Place Details, and the current exact Google caching clause: confirm in Google's current terms.
- Ticketsasa and Eat App fee schedules and APIs; Mookh/Quicket developer access; Daraja fee details.
- Nairobi going-out market size and venue counts; Overture/OSM completeness in Nairobi (test by pulling a bounding box).
- Outcome of Google v. SerpApi after the 2026 dismissal with leave to amend.
- Several numbers come from vendor blogs and aggregators; I flagged them. Before any build decision, a lawyer should review Google, Meta (WhatsApp), Safaricom and ODPC requirements.

## Suggested next steps

1. Pull Overture + OSM for Nairobi, count venues, and spot-check 100 for accuracy.
2. Talk to EatOut (partner or acquirer) and Eat App about integration.
3. Pilot WhatsApp-based booking with 20 venues and measure confirmation rate.
4. Decision proposal on build vs buy for the AI layer and booking router before any build (per standing house rule).
5. Kenyan data-protection lawyer review of contacts, location and reviews.
