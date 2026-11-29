# Tonightly: "Ask for anything, the agent finds it, live" (research, 29 Nov 2026)

Scope: the founder's second promise. The sister report on the always-fresh hub (scheduled discovery agents) is not repeated here; this report assumes that database exists and asks what happens when a user asks something it cannot answer.

How to read the evidence: figures marked "reported" come from secondary sites (price aggregators, news) and conflict with each other in places. Check the vendor's own page before signing anything. Items I could not verify are flagged "unverified". Cost model figures are my own estimates built on those prices; nothing here was bought or tested.

---

## 0. The short version

1. The promise is achievable if "finds it" means "answers from our database first, then searches live, and says how sure it is". It is not achievable as "the agent knows everything in Kenya", and a launch claim that says so will be judged against Google and ChatGPT and lose.
2. The general-purpose giants are already good at "find me a restaurant and book it" in the US, UK and Canada. They are weak where the data is not on the open web: Instagram-only events, WhatsApp-forwarded posters, Nairobi pricing and door policy. That gap is Tonightly's.
3. WhatsApp: Meta did restrict general-purpose AI assistants on the Business API from 15 Jan 2026. Task-specific business bots are still allowed. A Tonightly WhatsApp number that does plans, polls and venue enquiries is on the permitted side if it stays "ancillary to a business service" and does not behave as an open-domain chatbot. Details and a grey zone in section 4.
4. Live search per request costs roughly 3 to 5 US cents with web search, and 10 to 25 cents if it also hits social scrapers and a browser. That is only viable if most social data is pre-collected on a schedule and cached, and if every live find feeds the database.
5. The legal risk the founder accepts is real but uneven: scraping public pages is the lowest risk, logged-in or account-based Instagram collection is the highest, and the most likely consequence for a startup is account and IP bans and vendor cut-offs, not lawsuits. Personal data (people in photos and comments) is the part that can actually hurt in Kenya.

---

## 1. Value proposition

### What the competition does now

- **Google AI Mode and Ask Maps.** AI Mode added agentic restaurant booking (US first, Aug 2025), then moved to UK and Canada in April 2026, and Google says event tickets and local appointments follow ([TechCrunch, Aug 2025](https://techcrunch.com/2025/08/21/googles-ai-mode-expands-globally-adds-new-agentic-features/); [Google, Canada](https://blog.google/intl/en-ca/products/explore-get-answers/booking-restaurants-in-canada-just-got-easier-with-ai/)). "Ask Maps" (Gemini in Google Maps, reported Aug 2026) finds restaurants, compares hotels and surfaces events, but hands off the final booking ([TechRepublic](https://www.techrepublic.com/article/news-google-maps-agentic-ai-ability-ask-maps/)). I found no evidence of booking integrations for Nairobi. Google's strength is Maps data (hours, ratings, "open now") and it will be good at "nyama choma near Karen open now".
- **ChatGPT search/agents, Perplexity.** Strong general web synthesis with citations. They read the open web and some ticketing sites; they cannot read Instagram posts and stories, and they do not hold a verified, dated event database for Nairobi. They are also barred from a WhatsApp business number as a general assistant (section 4).
- **Meta AI in WhatsApp and Instagram.** Meta is the only general-purpose assistant left on WhatsApp in most markets ([TechCrunch, Oct 2025](https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform)). It sits inside the app where Nairobi plans are made, so it is the most dangerous competitor on distribution. Its weakness: it is a generalist, not accountable for whether the club actually has a night on Friday.

### Where a local specialist can win

| Edge | Why the giants struggle | What Tonightly must do to own it |
| --- | --- | --- |
| Nairobi depth (areas, venues, prices in KES, door policy, "is it safe/how do I get home") | Thin and stale local data; prices rarely listed | Own database with human-verified fields and dates |
| Instagram-only venues and events | Closed platform; general crawlers cannot read most of it | Scheduled social collection plus poster reading (section 3) |
| WhatsApp-native | Giants cannot run a general assistant there | A task-specific Tonightly number (section 4a) |
| Group context | Single-user chat products | Shared plan, vote, split, "8 people Saturday" as first-class objects |
| Verified freshness | Answers carry no "checked on" date | Show "confirmed 2 hours ago by the venue" or "found on Instagram, unconfirmed" |
| Booking follow-through | Google books in few markets; none in Nairobi | Agent messages the venue and reports back (section 4b) |

### Positioning statement

For people in Nairobi planning a night out, Tonightly is the plans app that answers exactly what you asked ("salsa, Friday, under KES 1,000"), including places and events that only exist on Instagram, tells you how fresh each answer is, and then handles the group and the booking, unlike general AI assistants that guess from the open web.

### Three alternative taglines

1. "Ask for the night. We'll find it."
2. "If it's happening in Nairobi, Tonightly knows. Or finds out."
3. "Tell us the vibe. Bring the group."

Guardrail on wording: avoid "finds anything" in store copy and ads. Use "ask for what you want" so a miss is an ordinary result, not a broken promise.

---

## 2. Live search architecture

### Request flow

1. **Understand.** Cheap model turns free text into a structured query: intent (event, venue, food), area, date window, budget, party size, "open now", vibe. It also decides which sources are worth trying.
2. **Own database first.** Structured filter plus semantic search (vector) over events and venues. If there are enough high-confidence, fresh results, stop here. This is the free, fast path and should serve most requests once the hub is full.
3. **Live fallback, in escalating steps** (stop as soon as there are enough good results):
   a. Pre-collected social cache (posts from followed venue and promoter accounts, scraped on a schedule, section 3). This is a database query, not a live call.
   b. Web search API for the specific query ("salsa night Nairobi Friday") returning 5 to 10 links with snippets.
   c. Fetch and extract the best 2 to 4 pages into structured events.
   d. Headless browser only for pages that need JavaScript, logins or interaction (a venue's booking widget). Rare and slow.
4. **Rank and compose.** A stronger model ranks against the user's constraints, writes a short answer, and labels each result: verified (venue or organiser confirmed), found (extracted from a source, date shown), or unconfirmed.
5. **Write back.** Every new venue or event found goes to the verification queue with its source URL, extracted fields and the confidence score. The user is shown it as "unconfirmed" immediately; it is promoted after automated checks (second source, venue confirmation, matching an existing record) or a human spot check. Answered requests with zero results are logged as demand signals ("people asked for kids' birthday venues in Westlands and we have none"), which feeds the always-fresh hub's discovery priorities.

### Search and extraction providers (reported 2026 prices)

All prices are secondary-source and unverified against vendor pages unless stated. Treat as +/- 30%.

| Provider | What it is | Reported price | Notes for Tonightly |
| --- | --- | --- | --- |
| Serper | Google results via API (snippets only) | about $1 per 1,000 on the smallest pack ([comparison](https://dev.to/team_metabees_4b5127db951/7-cheapest-web-search-apis-for-ai-agents-in-2026-ranked-76m)) | Cheapest; returns Google's ranking, which is what we want for local; needs a separate fetch for page text. Terms-of-service grey area (it scrapes Google). |
| Brave Search API | Independent index | about $5 per 1,000; free tier disputed between sources ([Activepieces](https://www.activepieces.com/blog/brave-search-api-pricing-plans-limits-cost-2026), [Implicator](https://www.implicator.ai/brave-drops-free-search-api-tier-puts-all-developers-on-metered-billing.md)) | Clean licence for AI use; Nairobi coverage weaker than Google. Best "official" default. |
| Exa | Neural/semantic search | about $7 per 1,000 standard, about $12 deeper ([cost comparison](https://apicostcalc.com/blog/exa-vs-tavily-vs-serper-vs-brave-web-search-api-cost.html)) | Good at "find pages like this", useful for discovering new venues; pricier. |
| Tavily | Search plus extract for agents | 1,000 free credits/month then about $0.008 per credit; extraction costs extra credits | Convenient single call; cost creeps when extraction is on. |
| SerpApi | Google SERP scraper | subscriptions from about $25/month; about $0.0055 per search at large volume ([review](https://scrapegraphai.com/blog/serpapi-pricing)) | Rich local-pack and Maps results (useful for "open now"); costlier than Serper. |
| Google Programmable Search | Official Google | about $5 per 1,000, reported closed to new customers and shutting 1 Jan 2027 (unverified; check Google's page) | Do not build on it. |
| Bing Search API | Retired by Microsoft in 2025 (from memory; not re-verified this session) | n/a | Use Brave or a SERP vendor instead. |
| Firecrawl | Scrape, crawl, extract | about 1 credit per page, JSON/LLM extraction +4 credits, search 2 credits per 10 results; Hobby about $19/month for 5,000 credits ([pricing](https://www.firecrawl.dev/pricing), [teardown](https://dev.to/beton/firecrawl-pricing-teardown-2026)) | Roughly $0.004 per plain page, about $0.02 with extraction. Good default for page to markdown. |
| Jina Reader | URL to clean markdown | token-billed, reported about $0.02 per 1M tokens; 10M free tokens for new keys (unverified) ([Jina](https://jina.ai/reader)) | Cheapest page reader; fine for simple pages. |
| Browserbase and similar | Hosted headless browsers | Developer plan about $20/month for 100 browser hours, then about $0.12 per hour ([docs](https://docs.browserbase.com/guides/plans-and-pricing)) | Pennies per session; real cost is engineering and flakiness. Cloudflare and others also sell browser rendering. |

Recommendation: Brave as the licensed baseline, Serper (or SerpApi) as a cheaper Google-quality option behind a switch so we can drop it if its terms become a problem, Firecrawl or Jina for page reading, Browserbase only for specific flows.

### Latency (my estimate, not measured)

- Database only: 1 to 3 seconds (two small model calls plus a query).
- Plus web search and extraction: 6 to 15 seconds. Search 0.5 to 1.5 s, page fetch 1 to 4 s each in parallel, extraction 2 to 4 s, ranking 2 to 4 s.
- Plus social and browser: 20 to 60 seconds. Treat it as an asynchronous job: show database results immediately, say "checking Instagram and the web, I'll ping you", and push the answer (in-app, or WhatsApp). This also matches how WhatsApp 24-hour windows work.

### Caching

- **Answer cache:** key on normalised intent plus area plus date plus budget band. Event answers expire in hours; venue facts in days. Many users ask the same Friday questions.
- **Page cache:** store fetched page text with its fetch time for 6 to 24 hours.
- **Search cache:** same query within an hour reuses results.
- **Negative cache:** "no salsa nights found for Thursday in Karen" for a few hours so repeated asks do not re-spend.
- **Prompt caching** for the long system prompt and schema.

---

## 3. Social media sources

### What official APIs allow

- **Instagram Graph API.** Hashtag search exists but is limited: a business or creator account can query at most 30 unique hashtags in a rolling 7 days, it needs App Review for Instagram Public Content Access, and `top_media` changes from 16 Feb 2027 with a 200-result cap ([Meta docs](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/hashtag-search)). Hashtag results do not include location or reliably include event details. Business Discovery lets an app read public data of other business and creator accounts (profile, recent media and captions) when you hold a connected business account; I did not find current rate-limit numbers this session, so treat it as limited and verify. This is the one fully permitted way to read venue and promoter posts, and it works well for accounts we have already identified. It cannot do open-ended search ("who has a jazz night").
- **Venue-authorised access.** If a venue or promoter connects their Instagram to Tonightly (a "claim your page" step), we may read their posts under their consent. This is the cleanest long-term source and doubles as the verification signal.
- **TikTok.** The Research API is for non-profit, independent researchers and needs institutional ethics approval ([TikTok](https://developers.tiktok.com/doc/research-api-faq)); a commercial app will not qualify. The Display API only shows a logged-in user's own content. Practically: no official discovery route on TikTok for Tonightly. Embeds of a specific TikTok URL are allowed and are a legitimate way to show a video the user or venue shares.
- **Facebook events.** Meta removed most public event search from the Graph API years ago (from memory, not re-verified). Page events for pages you manage are available; arbitrary discovery is not.
- **X.** Paid API tiers exist and are expensive for search at volume (not re-verified this session). Low value in Nairobi for venues versus Instagram; use selectively for promoters and news.

### Third-party vendors (Apify and similar)

- Apify has many Instagram actors. Listed prices vary widely by actor and snapshot: roughly $0.40 to $2.70 per 1,000 results, with the official `apify/instagram-scraper` listed around $1.50 to $2.30 per 1,000 ([Apify pricing](https://apify.com/apify/instagram-scraper/pricing), [alternative actor](https://apify.com/perfectscrape/mass-instagram-profile-posts-scraper-results-based)). TikTok and Facebook page/event actors exist at the same order of magnitude (check each actor; I did not verify TikTok and Facebook prices this session).
- Reliability is the real cost: actors break when the platform changes, and marketplace actors disappear. Budget for two vendors and a monitor that alerts when yield drops.
- 1,000 results is roughly 80 accounts times 12 recent posts, so a daily refresh of 300 key Nairobi accounts costs about $0.5 to $1 a day, on the order of $15 to $30 a month. That is cheap enough that scheduled collection, not per-request scraping, should be the default for social.

### Legal and terms risk (laid out plainly)

- **Terms of service.** Instagram, TikTok and Facebook terms prohibit automated collection. In the US, Meta v. Bright Data (N.D. Cal., Jan 2024) held that Meta's terms did not bind a logged-out scraper collecting public data, and Meta dropped the remaining claim ([TechCrunch](https://techcrunch.com/2024/01/24/court-rules-in-favor-of-a-web-scraper-bright-data-which-meta-had-used-and-then-sued), [law-firm summary](https://www.fbm.com/technology/publications/major-decision-affects-law-of-scraping-and-online-data-collection-meta-platforms-v-bright-data/)). That is a first-instance US ruling, not binding in Kenya, and does not cover logged-in scraping or fake accounts, where terms clearly apply and the risk is highest. I found no 2025 to 2026 Meta suits against small scrapers in this search, which is weak evidence of low enforcement against small users, not a guarantee.
- **Likelihood for a small startup (my judgement).** Lawsuit: low. Account or IP blocks and vendor shutdowns: high and recurring. Cease-and-desist or app suspension if we use a Meta developer app alongside scraping: medium; keep the official app clean and separate from scraper infrastructure. Reputational risk with venues if we republish their posters wrongly: medium.
- **Data protection in Kenya.** The Data Protection Act 2019 applies to anyone processing personal data of people in Kenya, and the ODPC is an active regulator (357 determinations, 20 penalty notices and 184 compensation orders reported by Jan 2026, [Allafrica](https://allafrica.com/stories/202601260168.html); [Act](https://www.odpc.go.ke/wp-content/uploads/2024/02/TheDataProtectionAct__No24of2019.pdf)). Public availability does not remove obligations. Registration as a data controller and a lawful basis for processing apply. Take Kenyan legal advice; I could not verify scraping-specific guidance.
- **Copyright.** Posters and photos belong to their creators. Extract facts (name, date, price, place) and link to the source; show a thumbnail or embed rather than re-hosting full posters until the venue has opted in.

### Ways to reduce the risk

1. Collect only what the product needs: accounts that are venues, promoters, collectives and media, not private individuals.
2. Facts, not content: store event fields and a link to the original post; do not copy captions wholesale or comments.
3. Never use logged-in or fake accounts to scrape; use public pages and vendors that run logged-out only; keep vendor contracts that put scraping conduct on the vendor.
4. Strip faces and personal handles from stored images; do not run face recognition.
5. Honour takedowns within a day; offer "claim your venue" so owners control their listing. A venue that benefits rarely complains.
6. Separate infrastructure: scraping on its own accounts and IPs, never linked to the app's official Meta developer app or the WhatsApp number.
7. Keep a source log (URL, fetch time, what was extracted) so any dispute can be answered and data deleted.
8. Document the founder's risk acceptance and get a short opinion from a Kenyan data-protection lawyer before launch in Kenya, and again before each new country.

### Turning posters and captions into events

- Pipeline: image to a vision model with a strict JSON schema (event name, venue, area, start and end time with timezone, price tiers in KES, age limit, dress code, ticket link, performers, confidence per field). Pass the caption and post date as context ("this Friday" depends on the post date).
- Use a cheap vision-capable model for first pass, escalate to a stronger one when confidence is low or the poster is stylised and the date is ambiguous. Always validate: date in the future and within a plausible range, venue matches a known venue (fuzzy match), price in a sane range.
- Cost estimate: a poster is roughly 1,000 to 2,000 input tokens; at cheap-model rates that is under one US cent each (my estimate).
- Store the original post URL and the extraction side by side, so a human can verify in one click. Never publish low-confidence extractions as fact.
- Stories vanish in 24 hours and are hard to collect; treat them as a stretch goal. Reels often announce events in speech and on-screen text; transcribe audio only for key accounts.

---

## 4. WhatsApp agents

### 4.0 Pricing (Kenya, 2026)

- Since 1 July 2025 Meta bills per delivered template message, by category (marketing, utility, authentication), and the user-to-business messages are free ([Meta pricing docs](https://developers.facebook.com/docs/whatsapp/pricing)). Kenya has no rate of its own; it is charged the "Rest of Africa" rate.
- Reported rates, not confirmed from Meta's rate card (I could not open the rate CSV): utility about $0.004 (about KES 0.52) per delivered message, marketing about $0.0248 (about KES 3.2 to 3.3) ([Kenyans.co.ke](https://kenyans.co.ke/news/127393-how-much-kenyan-businesses-will-pay-send-whatsapp-messages-october-1), [Tech-ish](https://tech-ish.com/2026/08/29/kenyan-businesses-to-pay-sh0-52-per-whatsapp-reply-from-october/)). One source gives $0.0044 for utility. Authentication Kenya rate not found.
- Service messages (replies inside the 24-hour window after the user writes): each number gets 1,000 free per month; reported charging above that from 1 Oct 2026 at about the utility rate. Replies to a click-to-WhatsApp ad are free for up to 7 days.
- Meta Business Agent (Meta's own AI for businesses) launched 1 July 2026 as a separate category priced per token (reported, [Zernio](https://zernio.com/blog/meta-business-agent-pricing)).
- Practical meaning: a user-initiated conversation is almost free (about half a shilling per reply beyond the free tier). Pushing "your plan is tonight" to many users is marketing and costs about KES 3 each. Design for user-initiated chats and utility-class notifications on plans the user created.

### 4.1 What Meta banned, and what is allowed (the policy question)

Findings:

- **The rule.** In its WhatsApp Business Solution Terms (announced 15 Oct 2025, effective for all users 15 Jan 2026) Meta barred "AI Providers", meaning developers of large language models, generative AI platforms and general-purpose AI assistants, from using the Business API when those technologies are the primary functionality offered ([TechCrunch](https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform), [respond.io summary](https://respond.io/blog/whatsapp-general-purpose-chatbots-ban)). It hit ChatGPT, Perplexity, Copilot, Luzia and Poke.
- **What stays allowed.** Businesses using AI for their own customer service, sales, order updates, appointment reminders and similar structured tasks. The test, as vendors summarise it, is that the AI is ancillary to a legitimate business service and not an open-domain assistant. Internal AI aids (suggested replies, summaries) are fine. Note: the respond.io wording is a vendor summary; Meta's own terms text is what governs.
- **Meta's current developer page** says AI Providers may offer general-purpose assistants only where Meta is legally required to allow it ([Meta, AI providers pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers)). That page was updated 15 Oct 2026.
- **Regulatory pushback (EU/Italy, not Kenya).** Italy's competition authority ordered a suspension in Dec 2025 and Meta exempted Italian numbers, then charged AI providers a per-reply fee there ([TechCrunch](https://techcrunch.com/2026/01/28/whatsapp-will-now-charge-ai-chatbots-to-operate-in-italy/)). The European Commission opened a case on 4 Dec 2025, sent a statement of objections 9 Feb 2026, and on 15 April 2026 signalled interim measures because Meta's 4 March revised pricing policy had the same exclusionary effect ([Eunews](https://www.eunews.it/en/2026/04/15/the-eu-calls-on-meta-to-reinstate-third-party-ai-assistants-on-whatsapp/)). Meta's fee list on the developer page covers Italy, Brazil, EU/EEA countries and Turkey; it does not list Kenya. I could not confirm whether the Commission's interim order has since been finalised. For Kenya the January 2026 ban is the operative rule.

Where Tonightly sits: a bot that answers "what's on tonight" questions about Nairobi venues is a business service built around our own database with a narrow job, not a general assistant, so it should be on the allowed side. The grey zone: if the WhatsApp number would answer anything ("who won the match", "write my CV"), it becomes an open-domain assistant and risks number suspension. Mitigations: system prompt and a classifier that refuse off-topic requests and redirect to going-out topics; present the product as "Tonightly plans", not as "an AI you can ask anything"; get written confirmation from Meta or a Business Solution Provider (BSP) on the use case before launch; keep the bot's answers grounded in our database and search results rather than free-form model knowledge. Treat a ban on the number as a likely risk to plan around: the app must work fully without WhatsApp.

### 4a. A Tonightly WhatsApp number for plans and voting

- Entry: click-to-WhatsApp from the app or a share link; QR at partner venues. Users message first, so replies are service messages.
- Flow: "Salsa Friday under 1,000 for 6" leads to 3 options as list messages with buttons; "Share with group" creates a plan link; friends vote through a link to the web app or reply buttons if they message the number. The group chat itself stays private (the bot cannot be in a group chat unless added by members, and the Cloud API does not support normal groups the way the consumer app does; verify against current API docs, Meta has been rolling out a Groups API for some businesses).
- Notifications ("the plan is locked", "doors at 9") use utility templates, about KES 0.5 each.
- Keep it deterministic where possible: buttons and structured replies cost less and reduce the general-assistant risk.

### 4b. An agent that messages venues to check availability and book

- This is business-to-business messaging: Tonightly (as a business) writes to venues. A venue that has not messaged us first is outside the 24-hour window, so the first message needs an approved template, billed as utility if it is a transactional enquiry, but Meta may classify cold outreach as marketing (about KES 3). Expect the category to be reviewed on any template that reads like promotion.
- Only message venues that have opted in (claim-your-venue flow, or a recorded consent from a phone call or email). Cold-messaging the public numbers of venues is allowed for them but risks quality-rating drops and blocks.
- Design: the agent sends a structured enquiry ("Saturday, 8 people, 8pm, rooftop table"), parses the reply, and returns "confirmed / waitlist / no" with the venue's words to the user. A human at the venue replies; the agent does not need to do voice or negotiation.
- Always keep a human-readable log and a fallback "call this number" button. Do not auto-confirm a booking on an ambiguous reply.
- Fallback for venues that never opt in: show a "message the venue" deep link (wa.me) that opens in the user's own WhatsApp. No API, no cost, no policy risk.

### 4c. WhatsApp Channels and Communities as a source

- **Channels** are one-to-many broadcast feeds; public ones are findable in the directory and viewable on the web by anyone. Readable in principle by a person; there is no official API to read Channel content programmatically, so automated reading is scraping with the same terms issue. Channel owners can also be asked to add Tonightly as a subscriber or send a feed we may use. Treat Channels as a manual-curation and partnership source, not an automated one.
- **Communities and groups** are private by design and end-to-end encrypted. Reading them is not possible via any official route. Reading private groups without every member's consent, for example by using a personal number to join and forward messages, breaches WhatsApp's terms, is a likely breach of the Data Protection Act (members' personal data, no lawful basis), and members would reasonably consider it a betrayal. Do not do it. The legitimate version: group members who invite Tonightly to their own group, or forward a poster to our number (user-submitted tips), with a clear notice of what we do with it.
- **WhatsApp Status** is visible only to a person's contacts; it is not accessible.
- **User-forwarded posters** are the practical way to tap WhatsApp-native event info: a "forward the poster to Tonightly" feature feeds the same poster-to-event pipeline, with consent from the person forwarding. Pair with venue or promoter claim for reuse of the poster.

---

## 5. Kenya specifics (how things are announced)

Evidence from this round is thin: no source lists the account handles that matter. Recent coverage and venue guides confirm the pattern below but I could not verify the handles. Do this as fieldwork, not desk research.

- **Instagram** is the primary shop window for clubs, lounges, rooftops and promoters (feed posters, Stories and highlights for "this weekend"). A recent nightlife guide tells readers to check a venue's Instagram for the live-music schedule ([Helen in Wonderlust, Mar 2026](https://www.heleninwonderlust.co.uk/?p=47986)).
- **WhatsApp forwards and broadcast lists** carry many informal events; a local site describes learning about an event by forward three days late ([Biznakenya on Myjiji](https://biznakenya.com/why-nairobis-best-events-are-all-on-myjiji/), promotional source).
- **TikTok** for vibe and trends and Gen Z outings ([K24, May 2026](https://k24.digital/entertainment/events/from-clubs-to-chill-vibes-how-gen-zs-are-redefining-nairobi-nightlife/amp)); useful as a signal, rarely as the only announcement.
- **Ticketing and listing platforms:** Eventbrite, Luma Nairobi ([Luma](https://luma.com/nairobi?k=p)), local ticketing (Mookh, Hustle Sasa and others, from memory, verify), Myjiji. These are the easiest sources because they give structured data and ticket links.
- **X** for promoters, news and festival announcements; **Facebook** for older audiences and pages like church and family events.
- **Posters and flyers** reposted across all of the above; the poster is the unit of information, so poster reading matters more than caption reading.
- **Source priority for Tonightly:** (1) ticketing platforms and venue websites (structured, low risk), (2) Instagram of venues and promoters via claim or Business Discovery, then scheduled scraping of a curated list of 200 to 500 accounts, (3) user-forwarded WhatsApp posters, (4) TikTok and X as signals, (5) Facebook pages.
- **Fieldwork to do:** list the top 100 Nairobi venues and 50 promoters by area, record which channel each uses for announcements and how far ahead; this one spreadsheet defines the collection budget.

---

## 6. Cost model per 1,000 "find me" requests

Assumptions (mine, to be replaced by measurement): cheap model about $0.30 per million input and $1.50 per million output tokens; mid model about $1 and $5; strong model about $3 and $15; prices of search and extraction tools as in section 2; Apify about $2 per 1,000 results. LLM prices change fast; recheck.

| Level | What happens | Main cost lines per request | Cost per 1,000 requests (uncached) | With caching and pre-scraped social |
| --- | --- | --- | --- | --- |
| 1. Database only | parse (cheap), retrieve, rank (mid), compose | parse about $0.001, rank and answer about $0.006 | about $5 to $10 | about $3 to $6 |
| 2. Plus web search | level 1 plus 1 to 2 searches, 3 pages fetched and extracted | searches $0.005 to $0.014, page fetch $0.01 to $0.06, extraction $0.003 to $0.01 | about $30 to $90 (central $40) | about $15 to $40 |
| 3. Plus social and browser | level 2 plus live social pull, 5 to 10 posters read, a browser session | live Apify pull of 5 accounts x 12 posts about $0.12, poster vision $0.02 to $0.08, browser $0.005 to $0.02, extra ranking tokens | about $150 to $300 | about $60 to $120 if social comes mostly from the scheduled cache |

Reading the table: a level 3 request costs 10 to 20 US cents; with 1 shilling about 0.8 US cents that is KES 12 to 25 per request. Level 1 is under KES 1. The business model must keep level 3 rare.

### Guardrails

- **Router first.** Always start at level 1; escalate only when fewer than N results meet the constraints with sufficient confidence. Target mix: 70 percent level 1, 25 percent level 2, 5 percent level 3. Blended cost at those mixes: roughly $15 to $25 per 1,000 requests, so about 2 US cents each.
- **Per-user limits.** Free users: 10 requests a day, 2 live-search requests a day, 0 level-3 ("deep search") unless signed in and verified; Plus tier more. Deep search can be a visible premium or credit feature.
- **Global budget breaker.** Daily spend cap per level; when hit, degrade to database and cache with an honest message.
- **Caching** as in section 2; also pre-warm common queries on Thursday and Friday afternoons using the scheduled hub.
- **Model tiers.** Cheap model for parsing, classification, extraction and dedupe; mid model for ranking and answers; strongest model only for hard cases (ambiguous posters, multi-constraint group plans) and for offline quality evaluation.
- **Hard limits per request:** max pages fetched, max tokens read per page, max browser seconds, a wall-clock timeout.
- **Abuse controls:** rate limit by account and device; refuse off-topic requests (also helps the WhatsApp policy position); block prompt injection by treating fetched page text as untrusted data and never giving the extraction step tool access.
- **Measure:** cost per answered request, hit rate per level, percent of live finds that were verified later, and user-reported wrong answers. Revisit prices monthly.

---

## 7. Recommendation

### Where it appears in the app

- A single "Ask" bar on the home screen (text and voice), above the curated feed, plus the same input on each tab (Events, Places, Food) pre-scoped to that tab.
- Answers appear as normal cards with a freshness badge (verified / found / unconfirmed, plus "checked 2h ago"), not as a chat essay. A "Plan this" action carries the result into the group plan, which is the stickiness.
- A WhatsApp entry point for the same engine (click-to-WhatsApp), with the web app as the fallback and the place where voting lives.

### MVP (about 8 to 10 weeks of work, my estimate)

1. Structured query understanding and own-database search (levels 1) with honest "no match" and "nearest options" answers, and a demand log.
2. Level 2 with one search API (Brave) plus Firecrawl or Jina, extraction into the verification queue, answer and page cache, per-user limits.
3. Poster-to-event pipeline for user uploads and forwarded posters (consent clear), with human verification for the first months.
4. WhatsApp number limited to "find, share, vote link" with a topic classifier; click-to-WhatsApp entry. Written confirmation from Meta or a BSP before launch.
5. Venue claim flow (also gives consented Instagram access via Business Discovery and a verification signal).

### Later

- Scheduled social collection of a curated account list through a vendor, then live social pulls (level 3) as a premium "deep search".
- Venue-availability agent over WhatsApp for opted-in venues, then booking follow-through and group payment.
- Browser agent for booking widgets, voice search, multi-city rollout with per-country legal checks.
- Stories and Reels reading for key accounts.

### Biggest risks and mitigations

| Risk | Likelihood and impact | Mitigation |
| --- | --- | --- |
| Wrong or stale answers destroy trust ("the event wasn't on") | High and severe | Freshness badges, source links, confidence labels, "report wrong" button, never present unconfirmed as confirmed, prefer fewer better results |
| WhatsApp number suspended as a "general-purpose assistant" | Medium, high impact | Narrow topic scope, classifier, buttons, written Meta/BSP check, app works without WhatsApp, keep a second compliant number ready |
| Social scraping blocked, vendor breaks, or a cease-and-desist | High that it breaks, low to medium legal | Two vendors, monitoring, curated accounts only, public logged-out collection, separate infrastructure, claim-your-venue consented access as the long-term path |
| Kenyan data-protection exposure (people in posts, user chats) | Medium, medium to high | Register as controller, privacy notice, store facts not people, delete on request, legal review before launch |
| Costs spiral from deep searches | Medium | Router, per-user caps, daily budget breaker, cache, cheap models for bulk, measure weekly |
| Prompt injection from scraped pages (a poster or page that tells the agent to do something) | Medium | Treat web text as data; extraction step has no tools; validate output schema; never let page content trigger WhatsApp messages |
| Giants close the gap (Meta AI inside WhatsApp and Instagram, Google Ask Maps in Nairobi) | Medium over 12 months | Own verified data and venue relationships, group planning and booking follow-through, not just search |
| Overpromising "finds anything" | High if marketed that way | Marketing line "ask for what you want"; report misses honestly; log them as demand |

---

## Open items I could not settle

- Exact Kenya (Rest of Africa) USD rates for marketing, utility and authentication, and service-message charges after 1 Oct 2026: need the Meta rate card CSV.
- Whether the EU's April 2026 interim measures became final, and whether Meta has changed its position outside Europe since 15 Oct 2026.
- Instagram Business Discovery rate limits and any new Graph API restrictions for 2027.
- Current TikTok and Facebook scraper actor prices, Jina's official price, Bing's retirement details, Google Programmable Search shutdown date.
- Names and handles of the key Nairobi venues and promoters (fieldwork).
- Whether WhatsApp's Cloud API now supports bot participation in groups for our region.
