# Tonightly: the "always fresh hub" model, research brief

Date: 29 Nov 2026. Status: research for the founder's decision. Not legal advice; a Kenyan lawyer should review the final design before launch.

Honesty note on evidence. I could verify court status, Claude prices, Quicket's launch and a few affiliate rates from fetched or searched pages. I could NOT verify: Eventbrite, Dice, Ticketmaster and Quicket affiliate terms from their own pages (only aggregator sites), how RA/Songkick/Dice take in listings (only scraper-vendor pages), Kenya's Computer Misuse Act penalties, or any 2025-26 case applying Meta v. Bright Data. Those are marked "unverified" or "from general knowledge". Check them before relying on them.

---

## 1. Who does this already, and how they get listings

| Player | How listings arrive (what the evidence shows) | Money from link-outs |
|---|---|---|
| Resident Advisor | Mostly promoter/venue submissions plus its own ticketing; it also syndicates to Spotify with ticketing partners (Ticketmaster, Songkick, Eventbrite, AXS) per a [Hypebot piece](https://www.hypebot.com/spotify-partners-with-resident-advisor-for-edm-tour-dates.md) (2019, old). No public events API per scraper-vendor pages (unverified). | Own ticket fees; ads |
| Dice | Own ticketing; listings come from the promoters who sell on it. No public API ([vendor note](https://apify.com/solidcode/dice-fm-scraper.md)). | Booking fees |
| Fever | Partner-curated experiences, own ticketing; runs an [affiliate programme](https://business.feverup.com/en/partner-programs/affiliate-program/) | Commission on tickets it sells |
| Songkick / Bandsintown | Artist and ticket-partner feeds; Bandsintown API is artist-keyed and partner-gated ([docs](https://help.artists.bandsintown.com/en/articles/9186477-api-documentation)); links out to Ticketmaster, AXS, Eventbrite, DICE etc. | Ticket affiliate; artist tools |
| Time Out | Editorial plus partner feeds | Ads, sponsored, affiliate |
| Skiddle | Promoter self-service listing and ticketing | Ticket fees; [affiliate programme](https://www.skiddle.com/affiliates/index.php) pays from 30% of Skiddle's revenue |
| Eventbrite, Luma, Partiful, Meetup | Organiser-created events on their own platform (first party). Eventbrite discovery is a by-product of ticketing. | Ticket/service fees, subscriptions |
| Google event search | Structured data (schema.org Event) markup on organiser and ticketing pages, plus partner feeds | Ads. Google is the proof the "crawl and link out" model works at scale, but it has the leverage to do it |
| AllEvents.in | Aggregates from Facebook events, ticket sites and organiser submissions (my general knowledge; I did not fetch their terms) | Promoted events, ticketing |
| Kenya: Ticketsasa, Mookh, Hustlesasa | First-party ticketing. Mookh reportedly 6% per ticket (a [competitor page](https://www.ticketfairy.com/compare/ticketing/ticket-fairy-vs-mookh), unverified); Hustlesasa fee not published. [Bolt partnered with Mookh in Nov 2025](https://www.cbinsights.com/company/mookh-africa) for priority rides from event venues | Booking fees |
| Kenya: Quicket | Ticketmaster-owned; [launched in Kenya and Uganda in Aug 2026](https://allafrica.com/stories/202608260457.html) with M-Pesa and Airtel Money; organisers get event-discovery tools and distribution to Google, Meta, Spotify, Bandsintown ([Live Nation release](https://news.livenationentertainment.com/news/ticketmaster-enters-east-africa-as-quicket-launches-in-uganda-and-kenya)) | Ticket fees. A new, well-funded competitor and potential partner |
| Nairobi Instagram listing accounts, EatOut Kenya | Hand-curated by admins from DMs, flyers and venue posts | Paid posts and promotions |

Pattern. Nearly every established discovery product sources from consenting promoters or its own ticketing. The "AI agents crawl everything" model is what Google does and what a few aggregators attempt. That is the gap Tonightly aims at, and also the part with the most legal exposure.

Scraper vendors already sell RA, Dice, Luma, Eventbrite, Songkick and Bandsintown scrapers ([example](https://apify.com/fkhhb/eventcollator.md)), so the data is technically obtainable. That says nothing about whether it is permitted.

---

## 2. Legal picture by source (as of 29 Nov 2026)

Short version: logged-out reading of public pages is in a grey-to-defensible zone in the US; the sharper risks are contract (terms of service), copyright in posters and text, and platform enforcement. In Kenya there is very little case law, which cuts both ways.

### Google Maps / Places
- Google's [Places API policies](https://developers.google.com/maps/documentation/places/web-service/policies) allow storing the `place_id` indefinitely but restrict caching or storing other Places content, and bar showing Places data on a non-Google map. Capturing a place name for use outside the user's session is described as scraping ([Maps JS policies](https://developers.google.cn/maps/documentation/javascript/policies?hl=en)).
- Implication: use the paid Places API only to find and refresh venues by `place_id`, display a Google map where you show Places data, and do NOT build your own venue database out of Google fields. Scraping the Maps website itself is a plain terms breach and the highest-risk way to get venues.
- Google v. SerpApi: Google sued in Dec 2025 under the DMCA anti-circumvention provisions ([IPWatchdog, 26 Dec 2025](https://ipwatchdog.com/2025/12/26/google-sues-serpapi-parasitic-scraping-circumvention-protection-measures/)). The first complaint was dismissed in July 2026 for lack of pleaded authority over the content ([Bloomberg Law](https://news.bloomberglaw.com/ip-law/google-lawsuit-against-data-scraper-tossed-over-authority-issue)). The amended complaint was also dismissed ([SE Roundtable, 10 Nov 2026](https://seroundtable.com/google-loses-again-against-serpapi-42508.html)). The judge did not rule scraping lawful; Google may refile by 30 Nov 2026, so the case is open as of today. Lesson: Google is willing to sue over search-page scraping and pleads circumvention of protections. Do not bypass captchas, rate-limit walls or other technical blocks.

### Instagram and Facebook
- Meta v. Bright Data (N.D. Cal., 23 Jan 2024): Judge Chen held the Facebook and Instagram terms did not bar logged-off scraping of public data; Meta then [dropped the case](https://techcrunch.com/2024/02/26/meta-drops-lawsuit-against-web-scraping-firm-bright-data-that-sold-millions-of-instagram-records/) ([summary](https://www.fbm.com/post/102kqw7/), [TechCrunch](https://techcrunch.com/2024/01/24/court-rules-in-favor-of-a-web-scraper-bright-data-which-meta-had-used-and-then-sued)). It is a single district-court ruling, not binding precedent, and it turned on logged-out access. I found no 2025-26 appellate case following or rejecting it (unverified gap).
- Practical reality: Instagram shows logged-out visitors very little, and aggressive logged-out access gets IP-blocked or hits login walls. Using a logged-in account (even a burner) puts you squarely inside Meta's terms, which is the exact case Bright Data distinguished. Meta also sues scrapers who use fake accounts (general knowledge).
- Safer routes to the same data: the official Instagram/Facebook APIs where an organiser or venue connects its own account (Business Discovery or Page content with permission), organisers sending posters to a WhatsApp/email intake, and tagging.

### Ticketing sites and venue websites
- Terms of service usually forbid scraping. Under the [Ryanair v PR Aviation (CJEU 2015)](https://www.pinsentmasons.com/out-law/news/website-operators-can-prohibit-screen-scraping-of-unprotected-data-via-terms-and-conditions-says-eu-court-in-ryanair-case) logic, even unprotected public data can be protected by contract. Contract claims require that you agreed to the terms; browsewrap against a logged-out bot is weaker than click-through, but the position varies by court.
- Ticketing sites are the ones with commercial reasons to object (they compete for the buyer). But a link that sends them buyers is the opposite of free-riding, and affiliate/feed deals are available (section 4). Prefer feeds and structured data they already publish to Google.
- Venue websites: check robots.txt and any "no automated access" clause; many venues publish schema.org Event markup precisely so Google can read it. Reading markup is much safer than copying prose.

### Copyright in posters and descriptions
- Facts (title, date, time, venue, price, ticket URL, age limit) are generally not copyrightable. Posters (artwork, photographs) and descriptive prose usually are. In Kenya the [Copyright Act 2001](https://new.kenyalaw.org/) has fair-dealing exceptions, but reproducing a whole poster commercially in an app is unlikely to qualify (general knowledge; get Kenyan counsel to confirm).
- Therefore: store facts, write your own one-line description, show a poster only with permission, or hotlink/embed from the source and credit it (hotlinking has its own risk), or use venue/promoter-provided images through an opt-in.

### EU database right (later markets)
- The sui generis right protects a database where there was substantial investment in obtaining, verifying or presenting contents, and prohibits extracting or re-using a substantial part. A single event is not substantial, but systematically re-publishing a ticketing site's entire catalogue could be. Combined with the Ryanair contract point, EU markets are riskier than Kenya. Treat Europe as a "partner feeds only" market.

### US CFAA
- hiQ v. LinkedIn (9th Cir., 2022) and Van Buren v. US (2021) narrowed "without authorization" to access that bypasses an actual gate (general knowledge; I did not re-fetch). Public, logged-out pages are generally outside the CFAA, but hiQ still lost on contract and was ordered to stop. Do not log in, do not evade blocks.

### Kenya
- Computer Misuse and Cybercrimes Act 2018, s.14: access is "unauthorized" if the person is not entitled to control access or lacks consent from someone who is ([Kenya Law](https://new.kenyalaw.org/akn/ke/act/2018/5/eng@2022-12-31), [s.14 text](https://sheriaplex.com/kenya-acts/6639-section-14-unauthorised-access)). I could not confirm the penalty or any case on scraping public pages, and the Act was amended in 2024-25. A public page with no login arguably is open access, but a robots.txt or explicit "no bots" notice plus a block circumvented is where risk grows. Avoid logins and circumvention.
- Data Protection Act 2019: promoters' and bartenders' phone numbers, names and faces are personal data. Registration with the ODPC is mandatory for medium and large businesses (10+ employees) and the regulator is active: [KES 9.4m in fines in 2023](https://iapp.org/news/a/kenyas-odpc-issues-kes9-375m-in-data-protection-fines), two of the three for publishing photographs, and [184 compensation orders by Jan 2026](https://www.capitalfm.co.ke/business/2026/01/odpc-issues-184-compensation-orders-to-data-protection-complainants). Rule: do not collect or publish personal data you do not need. Business contact details of a venue are fine; an individual promoter's personal number is not unless they gave it to you for that purpose. Never publish photos of identifiable people from Instagram.
- Even a small company should register if it processes personal data (check the ODPC thresholds with counsel).

### Practical risks, likelihood for a small Nairobi startup, and mitigations

| Risk | Likelihood | Impact | Reduce it by |
|---|---|---|---|
| IP block / rate limit from a source | High | Low (lose that source) | Polite crawl rate, rotate nothing, logged-out only, many sources |
| Cease-and-desist letter | Low-medium (rises when you list a big ticketer's whole catalogue or grow visible) | Medium | Facts only, link back with credit, 24h takedown, partner offer in reply |
| Instagram/Meta account ban | High if you use a logged-in account, low otherwise | Medium | Never log in with a Tonightly account to scrape; use official APIs/uploads |
| Copyright complaint (poster) | Medium | Low-medium | No stored/copied posters without consent |
| App-store takedown | Low, but a single complaint can pull an app | High | Clean intake, DMCA/takedown email, listed contact, no scraped images or reviews |
| Kenya regulator (ODPC) | Low-medium | Medium (fines, orders) | Minimise personal data, register, privacy page |
| Google (Places) enforcement | Low if you use the API; higher if scraping Maps | Medium (key revoked) | Use `place_id` + API, display Google map |
| Reputational (promoters angry at being listed) | Medium | Medium | Opt-out button, "claim your page", quick outreach |

The benefit of being small is that nobody sues a pre-revenue Nairobi app; the risk is a letter or a block, not a lawsuit. The exposure grows if you (a) copy large catalogues, (b) circumvent blocks, (c) republish images, or (d) hurt a ticketer's sales.

---

## 3. Benefits (and the honest caveats)

- Supply on day one. A Nairobi launch with 400 live events beats a Nairobi launch with 12. This is the biggest benefit and why the model is tempting.
- Freshness as a moat. If the app really is correct tonight (cancelled, sold out, moved), it earns the "open it first" habit. This is also the hardest to keep cheap, because Instagram posts are the fresh channel in Nairobi and Instagram is the hardest source legally.
- SEO and shareable pages. Per-event and per-venue pages ("things to do in Nairobi tonight") rank and get shared on WhatsApp, which is the main discovery channel locally. Google already reads the same sources, so be useful beyond a copy: curation, categories, "tonight" intent.
- Data venues and promoters will later pay for: claimed pages, analytics, promoted placement, "boost on tonight". But they pay only if you are trusted. A hub built on copying them without asking makes that harder.
- Network effects: weak at first. Real ones are on the demand side (people open the app because it is complete) and the promoter side (claimed profiles bring their own audience). Both need a first-party relationship.

---

## 4. Link-out monetisation

Rates below are secondhand unless a link goes to the programme's own page. Confirm each on the network before relying on it.

| Source | Rate / terms found | Reliability |
|---|---|---|
| Ticketmaster (via Impact in many markets, per general knowledge) | 1% per sale (some markets about 0.8-1.6%, up to about 4% by region) per [Lasso](https://getlasso.co/affiliate/ticketmaster/), [Travelpayouts](https://www.travelpayouts.com/en/offers/ticketmaster-affiliate-program) | Aggregators disagree. Kenya coverage unknown; Quicket (Ticketmaster-owned) is the one to ask |
| Eventbrite | About 10% of Eventbrite's service fee, not the ticket price ([UpPromote](https://uppromote.com/affiliate-directory/eventbrite/), [Admitad](https://www.admitad.com/store/offers/eventbrite-affiliate-program/)) | Unverified |
| Fever | About 8% standard, 10% for Candlelight concerts ([Tradedoubler listing](https://directory.tradedoubler.com/en/programs/354826-Fever-US)); also direct programme at [business.feverup.com](https://business.feverup.com/en/partner-programs/affiliate-program/) | Possibly outdated; Fever has little presence in Nairobi |
| Skiddle | From 30% of Skiddle's revenue ([Skiddle](https://www.skiddle.com/affiliates/index.php)) | Own page, but UK only |
| Dice | No programme terms found | Gap; contact them |
| Quicket, Mookh, Ticketsasa, Hustlesasa | No public affiliate programme found | Needs a direct commercial conversation. A tracked-referral deal of 2-5% of ticket value, or a flat fee per ticket, is a realistic ask (my estimate, not a sourced figure) |
| OpenTable, TheFork | Per-seated-diner fees via affiliate networks (general knowledge). Neither is meaningful in Nairobi; skip for now | Not verified |
| Bolt / Uber | Referral and partnership. Bolt partnered with Mookh in Nov 2025 for priority rides, so Bolt already values event traffic ([CB Insights note](https://www.cbinsights.com/company/mookh-africa)). A "get a ride home" deep link with a Bolt business or referral code is the likeliest quick win | Needs a conversation |
| Promoted placement | Sell directly to venues and promoters: "featured tonight", map pin boosts. Pricing from your own testing; Nairobi budgets are small | Sales motion, no one to depend on |

Implication: affiliate commissions on ticket link-outs are thin (1-10% of a small number), and Kenya's ticket volume is dominated by M-Pesa-based local platforms with no public affiliates. Realistically the money comes from (1) promoted placement, (2) direct deals with local ticketers and Bolt, (3) later, venue tools. Do not plan revenue around affiliate payouts in the first six months. Deep links with UTM/referral tags are cheap and should be built from day one so every deal can be proven.

---

## 5. Building the discovery agents cheaply

### Sources and schedule
- Tier A (structured, low risk): partner feeds, schema.org Event markup on venue and ticketing pages, official APIs, email/WhatsApp intake from promoters, Google Places API for venue identity and opening hours.
- Tier B (public pages, moderate risk): venue websites, event pages, ticketing listing pages (rate-limited, robots.txt respected).
- Tier C (high risk, high value in Nairobi): Instagram and Facebook. Use only via official APIs, tagged submissions, or manual forwarding by your human team.
- Schedule: Tier A and B every 6-12 hours, plus an extra hourly pass on the "tonight" and "tomorrow" window for sold-out and cancelled signals; Tier C by exception.

### Extraction pipeline
1. Fetch the page; strip it to the readable text and any JSON-LD event blocks (cuts tokens by 5-10x).
2. If JSON-LD exists, parse it with code and skip the LLM.
3. Otherwise send the cleaned text (or the poster image) to a small model with a strict schema: title, start/end datetime with timezone, venue name and place_id, price/currency, ticket URL, poster URL (stored as a link only), category, age limit, source URL, a short evidence quote per field.
4. De-duplicate: normalise venue (place_id), start time within a window, fuzzy title match, embedding similarity; keep one canonical event with all source URLs as "also seen on".
5. Confidence score: weighted from field completeness, source reliability, whether the ticket URL resolves, agreement across sources, and whether the venue is known and verified.

### Auto-publish vs human check (suggested starting thresholds)
- Auto-publish: structured feed/markup data from a verified source, or LLM extraction with confidence above about 0.9 and a ticket URL that returns 200 and mentions the event.
- Human queue: 0.6-0.9, new venues, new sources, anything with a price of zero or "free entry" for a new venue, all events needing an identity decision (e.g. is this the same party).
- Reject: below 0.6, no date, or past.
- Freshness checks: re-fetch the ticket URL each day for events within 7 days; detect "sold out", "cancelled", "postponed" strings and 404s; hide on cancel; show "may be sold out".
- Always display "Info from [source], check with the organiser" and a one-tap "Report wrong or remove" button.

### Cost per 1,000 events processed
Prices from the [official pricing page](https://platform.claude.com/docs/en/about-claude/pricing): Haiku 5.5 $0.10 in / $0.50 out per million tokens (prompts under 100k), batch half; Sonnet 5.5 $2 / $10, batch $1 / $5. Assume about 4,000 input tokens (cleaned page plus schema prompt, about 30% heavier with the newer tokenizer) and 400 output tokens per event.

| Step | Cost per 1,000 events |
|---|---|
| Extraction with Haiku 5.5 | about $0.60 (about $0.30 in batch) |
| Extraction with Sonnet 5.5 | about $12 (about $6 in batch) |
| Optional second-opinion pass by Sonnet on the 25% hardest | about $3 |
| Poster/vision input (about 1,500 extra tokens each) | add about $0.15 with Haiku |
| Dedup embeddings | cents |
| Likely total LLM cost per 1,000 events | $1-4 |

The LLM is not the main cost. Crawling infrastructure (headless browsers, proxies if you ever use them, which I advise against), the Places API, and above all the human reviewers will dominate. A raw, unstripped 50,000-token HTML page would cost about $5 per 1,000 on Haiku, so stripping first matters. If Haiku accuracy on messy Nairobi flyers is poor, Sonnet is still only about $12 per 1,000.

### Human workload per city per week (estimate, my assumptions)
Assume Nairobi has 600-1,000 distinct live events a week once sourced widely.
- Auto-publish takes 60-70%; the review queue is about 250-300 items at about 45 seconds each, roughly 3-4 hours.
- Source onboarding and checks: new venue verification, calls and WhatsApp with promoters: 6-10 hours.
- Takedown requests, "report wrong" tickets, partner outreach: 4-6 hours.
- Total roughly 15-20 hours a week, a part-time reviewer plus the founder's outreach time in month one. Expect more in week one (backlog of venues) and less once partners self-submit.

---

## 6. Recommendation

### The safest version that keeps the value proposition
Keep "the app is the one hub for tonight and keeps updating itself". Change where the facts come from and what you store:

1. Store facts, not copies. Title, date, time, venue (place_id), price, ticket URL, category, age limit. Write your own one-line summary. No stored posters unless supplied by the promoter or venue.
2. Credit and link back on every event card ("via Quicket", "via venue website") and send the user to the original ticket or venue page. This is also your affiliate and trust story.
3. Source in tiers. Lean first on opt-in and structured sources (promoter submissions, schema.org markup, partner feeds, Google Places API), then public venue and ticketing pages, and treat Instagram/Facebook as human-assisted or API-based only.
4. Logged-out only. No fake accounts, no captcha bypass, no circumvention of blocks, polite rates, honour robots.txt and venue "no bots" notices.
5. Clear takedown and opt-out: a visible "remove or correct my event/venue" link, a monitored email, removal within 24 hours, venues can claim and edit their page.
6. Minimise personal data: business contacts only, no photos of people, a privacy notice, and check ODPC registration with a lawyer.
7. Convert fast. Every venue and promoter you list gets a message: "you are on Tonightly, claim it free". Partner conversion turns your biggest legal risk into your distribution.

### Month one in Nairobi
- Week 1: build 150-300 venues (clubs, lounges, restaurants with live nights, theatres, event spaces) from Google Places API and venue sites; claim intake through WhatsApp and a simple form; build the pipeline for Tier A and B only; set up deep links with UTM.
- Week 2: add event extraction from venue sites and ticketing listing pages; start the human queue; add the 24h takedown flow and "report wrong" button.
- Week 3: launch to a small private group of testers (a few hundred people); human team manually adds Instagram-only events from flyers sent to them (this is you reading a public post and typing facts, with a credit link, which is the lowest-risk way to cover Instagram-only events).
- Week 4: approach Quicket, Mookh, Ticketsasa and Hustlesasa for a feed or tracked-link partnership; approach Bolt for a "ride home" link; sign the first 10 venues to "claimed" pages.
- Metrics: events live tonight, share auto-published, correction rate per 100 events, click-outs per active user, takedown requests per week, number of claimed venues.

### What to avoid entirely
- Logging into Instagram, Facebook or any ticketing site with a Tonightly (or burner) account to collect data.
- Bypassing captchas, login walls, rate limits or IP blocks, or buying proxy-rotation "unblocker" services. This is what Google is suing SerpApi over and what turns a grey area into a clear breach.
- Scraping Google Maps or Google Search pages directly, or caching Places content beyond `place_id`; or using Places data on a non-Google map.
- Republishing posters, photos, reviews or full descriptions without permission.
- Collecting personal phone numbers or faces of individuals.
- Copying a single ticketer's whole catalogue and sending users to a competing channel, or showing prices in a way that undermines a ticketer; and selling tickets yourself until you have agreements (you already plan this).
- Launching in Europe on this model: database right and contract exposure are higher there.

### Decision points for the founder
- Accept that a letter or a block is plausible within the first year, and decide up front what you do (remove, offer a partnership, move on).
- Decide whether Instagram-only events are worth a human-assisted route at the cost of lower freshness. My view: yes, because that is where Nairobi nightlife lives and the human route is the safest.
- Get a short Kenyan legal review of: Computer Misuse Act exposure for Tier B crawling, the Copyright Act position on factual listings plus links, and ODPC registration. A one-hour review of the final design is cheap relative to the risk.

---

## Sources (all linked inline above)
Key dated sources: Google v. SerpApi [10 Nov 2026](https://seroundtable.com/google-loses-again-against-serpapi-42508.html); [Dec 2025 filing](https://ipwatchdog.com/2025/12/26/google-sues-serpapi-parasitic-scraping-circumvention-protection-measures/); Meta v. Bright Data [Jan 2024](https://techcrunch.com/2024/01/24/court-rules-in-favor-of-a-web-scraper-bright-data-which-meta-had-used-and-then-sued) and [Feb 2024](https://techcrunch.com/2024/02/26/meta-drops-lawsuit-against-web-scraping-firm-bright-data-that-sold-millions-of-instagram-records/); Quicket Kenya [26 Aug 2026](https://allafrica.com/stories/202608260457.html); Claude [pricing page](https://platform.claude.com/docs/en/about-claude/pricing) (fetched 29 Nov 2026); Kenya ODPC [Jan 2026](https://www.capitalfm.co.ke/business/2026/01/odpc-issues-184-compensation-orders-to-data-protection-complainants).
