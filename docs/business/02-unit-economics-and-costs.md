# Plansy: unit economics and running costs

Version 1, 29 Nov 2026; AI lines redone on open models on 30 Nov 2026 (founder decision #33, `plan/03`, sections 1 and 7); venue income removed and break-even redone as a user count on 30 Nov 2026 (founder decision #37). Marks: **[S]** sourced, **[A]** assumed, **[C]** calculated. KES 129 = $1 [A]. MAU = monthly active user.

The questions this file answers: what does it cost to serve 1,000 monthly users, what does the always-fresh hub cost per city, what stops costs running away, and how many monthly users cover the bills? (Venues pay nothing: founder decision #37, 30 Nov 2026.)

Research used: `knowledge/research/2026-11-29-market-data-booking-research.md`, `2026-11-29-review-data-vendors.md`, `2026-11-29-always-fresh-hub-research.md`, `2026-11-29-ask-anything-finder-research.md`, `2026-11-29-venues-hospitality-business-discovery.md` (all read 29 Nov 2026; many of their figures are from secondary sources and say so).

---

## 1. Usage assumptions per monthly user

All [A]. These drive both cost (this file) and fees (file 03). Replace them with real figures after the beta.

| Driver | Per MAU per month | Per 1,000 MAU |
| --- | --- | --- |
| Place and event pages opened | 20 | 20,000 |
| Share of opens where Google rating/reviews are fetched in-app through the official API (rest use our data or a free "Open in Google Maps" link) | 2% | 400 calls |
| AI concierge turns (suggest, re-plan, review drafting) answered from our own database | 15 | 15,000 |
| "Find me anything" requests that need a live web search | 3 | 3,000 |
| Group plans made or joined | 0.6, average 4 people | 600 plans |
| Table bookings through Plansy | 0.15 | 150 |
| Of which: WhatsApp to venue / AI phone call / link-out to a partner booking system (earns the booking affiliate fee) | 55% / 10% / 35% | 83 / 15 / 52 |
| Note | AI calls and partner booking systems are V1 (from Jul 2027, `docs/product/14`); before then the 45% share goes to WhatsApp, "call it yourself" and the human desk. The mix above is the V1 mix. | |
| Seated (not cancelled, not no-show) | 80% of bookings | 120 |
| M-Pesa deposits | 0.05, average KES 2,500 | 50 |
| Ticket buyers via link-out | 0.03, 2.5 tickets each, average KES 1,500 a ticket | 30 buyers |
| Hotel or staycation bookings via link-out | 0.01, average KES 15,000 | 10 |
| Experience bookings via link-out (spa, tour, getaway) | 0.01, average KES 5,000 | 10 |
| WhatsApp messages Plansy sends: reminders to plan members (opt-in) + booking messages to venues | 2.4 + 0.25 | 2,650 |
| SMS (login codes, fallback reminders) | 0.7 | 700 |

## 2. Unit prices

| Item | Price | Mark |
| --- | --- | --- |
| Google Place Details Enterprise + Atmosphere (ratings, reviews) | $25 per 1,000; 1,000 free a month | [S] Google Maps Platform pricing, https://developers.google.com/maps/billing-and-pricing/pricing |
| Google Place Details Essentials | $5 per 1,000; 10,000 free a month | [S] same |
| Map tiles: MapLibre with open (OpenStreetMap-based) tiles | about $0 at our scale | [A] |
| AI, small fast open model, tier S (concierge, extraction) | $0.08 per million input tokens, $0.35 per million output (planning price; cheapest default host $0.07 / $0.34) | [S] host price pages seen 30 Nov 2026, `plan/03` section 1a. Was $0.10 / $0.50 on a closed model |
| AI, stronger open model, tier L (booking replies, hard extraction cases) | $0.20 per million input, $0.60 per million output (planning price) | [S] same. Was $2 / $10 on a closed model |
| Speech-to-text, open Whisper large-v3-turbo, hosted | $0.04 an hour (about $0.0007 a minute) | [S] host price page, 30 Nov 2026 |
| "Find me" live request: one web search ($0.005) + 3 pages we read ourselves + open-model parse, extraction and compose ($0.0016) | about $0.0066 per request, no cache credit | [C] `plan/03` section 7; search price from `plan/10`. Was about $0.02 |
| AI extraction of events | $1–4 per 1,000 events including a second-opinion pass; about $0.60 per 1,000 for the first pass alone | [S/A] always-fresh hub research, section 5 |
| Instagram and Facebook public-post collection (logged out) via a third-party data vendor | about $1.50–2.30 per 1,000 results | [S] ask-anything finder research, section 3 (Apify listings) |
| WhatsApp utility and reply message, Kenya | about KES 0.52 per message after the first 1,000 replies a month per number (Meta, from 1 Oct 2026) | [S] Tech-ish and Nation reports, Aug–Oct 2026, unverified; check Meta's rate card |
| WhatsApp marketing template, Kenya | about KES 3 ($0.0225) | [S] Kenyans.co.ke. **We send none without opt-in.** |
| SMS, Kenya bulk | about KES 0.8 | [A] check provider quotes |
| AI voice call incl. phone line | $0.15–0.30 a minute; we use $0.20 | [S] Voiceflow blog (vendor), research 3 |
| M-Pesa Buy Goods (merchant) | free up to KES 500; 0.55% above, capped at KES 200 | [S] Standard, Aug 2026, research 3 |
| Push notifications (Firebase / Apple) | $0 | [A] |
| Hosting (API, database, storage, CDN) | about $50 a month base + $5 per 1,000 MAU | [A] |
| Places and reviews data vendor (Apify, founder's choice) | about $75 one-off for 10,000 Nairobi venues with 20 reviews each, then about $15 a month to refresh ratings and counts | [S] review-data-vendors research, prices as seen 29 Nov 2026 |
| App stores | Apple $99 a year; Google Play $25 once | [S] public store prices, not re-read; check |

## 3. Running cost per 1,000 monthly users

| Line | Formula | USD per 1,000 MAU | KES | Mark |
| --- | --- | --- | --- | --- |
| Hosting (marginal) | $5 per 1,000 MAU | 5.00 | 645 | [A] |
| Maps and places API | 400 calls × $25 / 1,000 (above the free 1,000 a month) | 10.00 | 1,290 | [C] |
| AI concierge (own database) | 12,000 turns on S × (3,000 input × $0.08/M + 400 output × $0.35/M = $0.00038) + 3,000 turns on L × $0.00084 | 7.08 | 913 | [C] |
| "Find me" live search | 3,000 requests × $0.0066 | 19.80 | 2,554 | [C] |
| AI booking agent | 98 agent bookings (WhatsApp + voice) × 6 turns × (4,000 × $0.20/M + 500 × $0.60/M = $0.0011) | 0.65 | 84 | [C] |
| WhatsApp messages | 2,650 × KES 0.52 | 10.68 | 1,378 | [C] |
| SMS | 700 × KES 0.8 | 4.34 | 560 | [C] |
| Voice minutes | 15 calls × 3 min × $0.20 | 9.00 | 1,161 | [C] |
| M-Pesa fees | Deposits and splits go straight to the venue's till; the venue pays its own tariff | 0.00 | 0 | [A] design choice |
| (M-Pesa if Plansy collected the money instead) | 50 × KES 2,500 × 0.55% | (5.33) | (688) | [C] not in total |
| Push notifications | free | 0.00 | 0 | [A] |
| **Total** | | **66.55** | **8,585** | [C] |
| **Per MAU per month** | | **$0.067** | **KES 8.6** | [C] |
| **Planning figure (total + 25% buffer for support tools, monitoring, retries, overruns)** | | **$0.083** | **KES 11** | [A] for 2027; KES 9 in 2028 and KES 8 in 2029 as caching and the database answer more requests. Was KES 18 / 15 / 13 before decision #33. WhatsApp re-priced to KES 0.52 a message (was 0.6) on 30 Nov 2026. File 03 re-run with these on 30 Nov 2026 |

AI is now about 40% of the user cost; WhatsApp, voice and the Google API are the rest. Live web search is the biggest AI line, and three quarters of it is the search itself, not the model. Every answer the hub already holds is about 17 times cheaper than a live search [C: $0.00038 vs $0.0066]. So the hub lowers user cost as it grows. With the answer cache and the search engine's free allowance, Tilly alone comes to about $0.012–0.015 a user at 1,000 to 100,000 users (`plan/03`, section 7).

At small scale much of this is free (the first 1,000 Google Enterprise calls a month, the vendor's $5 monthly credit, cloud free tiers). A 1,000-user beta costs about $55–70 a month in user-linked costs [C] (was about $100).

**Venues:** they pay nothing (founder decision #37), so there is no cost to serve or sign a paying venue. Free venues' WhatsApp booking messages are already in the user cost above. **Free 1:1 WhatsApp Plan mode** (founder decision #36) adds about KES 2.5 a user a month on top (section 6).

## 4. Cost of the always-fresh hub (per city, fixed)

The hub is a fixed cost per city, not per user: the same venues, events, openings, hotel offers and business events must be checked whether 100 or 100,000 people look.

**AI extraction and crawling, one city** [A drivers, C totals]. Model lines on open models (tier S $0.08 / $0.35, tier L $0.20 / $0.60 per million tokens, decision #33); the "before" column is the closed-model basis of 29 Nov:

| Line | Formula | USD a month | KES | Before |
| --- | --- | --- | --- | --- |
| Venue re-checks | 10,000 venues × weekly (4.3) = 43,000 checks × (5,000 input × $0.08/M + 300 output × $0.35/M = $0.0005) | 22 | 2,840 | 28 |
| Event extraction | 20,000 source items a month × (3,000 / 300 tokens on S = $0.00035, plus a second opinion on L for 3%) = about $0.37 per 1,000 | 7 | 900 | 50 |
| Instagram and event-page collection | 20,000 results × $2 per 1,000 (vendor; not a model) | 40 | 5,160 | 40 |
| Hospitality offers, new openings, business events (weekly diff checks) | assumed; the model share falls | 25 | 3,230 | 40 |
| Hourly "tonight and tomorrow" re-checks for sold-out and cancelled signals | assumed; the model share falls | 25 | 3,230 | 40 |
| Crawling platform, headless browsers, storage | assumed (not a model) | 50 | 6,450 | 50 |
| Buffer | about 10% | 16 | 2,060 | 52 |
| **AI extraction per city** | | **about 185** | **about 24,000** | **about 300 (KES 39,000)** |

This is the full-schedule case. The cheap discovery path in `plan/10` (change checks first, our own server for fetching, official social APIs, no vendor collection) needs only about **$4–8 a month of model calls** on open models (was $10–20), plus a few dollars of search. Either way the model is now a small part of the hub; people and collection are the big parts.

**Places and reviews data vendor** [S]: about $75 (KES 9,700) one-off for 10,000 Nairobi venues with 20 reviews each, then about $15 (KES 1,900) a month per city.

**Human verification team** [S hours, A pay]:

| Item | Value | Mark |
| --- | --- | --- |
| Human work needed in Nairobi | Venues, openings, hospitality offers, business events, source upkeep and partner outreach: about 31 hours a week at launch, about 47 by month 6 (of which outreach 8–15) [S, hospitality research estimate]. Events, takedowns and "this is wrong" reports: about 15–20 hours more [S, hub research estimate]. With overlap, plan for about 45 hours a week at launch and about 60 by month 6 | [S/A] |
| Steady case | 2 verifiers (about 80 hours a week), who also share the Thu–Sat night booking desk | [A] |
| Fun-project case | 1 verifier about 30 hours a week; the founder covers the gap (about 15 hours a week at launch, about 30 by month 6) and outreach | [A] |
| Pay per full-time verifier | KES 60,000 a month ($465) in 2027; KES 70,000 in 2028; KES 75,000 in 2029 | [A] |
| Fun-project verifier | KES 45,000 a month | [A] |

**Hub cost per city a month** [C]: steady case 2027: AI extraction KES 24,000 + vendor refresh KES 1,900 + 2 verifiers KES 120,000 = **about KES 146,000 ($1,130)** (was KES 161,000). Fun-project case: about KES 71,000 ($550) (was KES 86,000).

## 5. Cost guardrails

| Guardrail | Rule | Why |
| --- | --- | --- |
| Google Places | Call only when a user taps for Google reviews; narrow field masks; default to our data and a free "Open in Google Maps" link; hard monthly budget cap (start $50), after which only the free link shows | Showing Google reviews on every open would cost about $500 per 1,000 MAU (20,000 × $25 / 1,000) [C] |
| Live search | Answer from the hub first; live search only when fewer than 3 good results; deep search for at most 5% of requests; cache answers for the night; free users get 5 live "find me" requests a day at beta (founder decision #18, review after 4 weeks) inside a hard $0.50 a month of Tilly spend per user | Live search is the biggest AI line |
| AI model choice | Open-weight models for every tier (decision #33); small model by default; stronger model only for booking replies and low-confidence extraction; a closed model only where tests show open ones fail a hard rule, and only with the founder's yes; prompt caching for place context; batch mode for nightly extraction | Keeps AI near KES 3–4 per user a month |
| AI extraction | Re-check stable venues weekly, events daily in the 7 days before they happen, hourly only for tonight and tomorrow; strip pages before sending them to a model; monthly crawl budget cap per city | Crawl cost grows with how often, not how many users |
| Verification | People check only what the AI flags as new, unclear or popular; auto-publish only above about 0.9 confidence with a working ticket link (hub research section 5) | Keeps the team at 2 per city |
| WhatsApp | Utility templates only, to people who opted in; no marketing broadcasts; free push first, WhatsApp only for day-of reminders; friends share links through their own WhatsApp (free) | Per-message pricing adds up across group members |
| SMS | WhatsApp or app sign-in first; SMS only as fallback | |
| Voice | AI calls only after WhatsApp gets no reply in 15 minutes; max 2 calls per booking; human desk for groups of 10+ | About $0.60 a call |
| Money | Never hold diners' money; route to venue tills | Avoids float, fees and licensing |
| Alerts | Daily spend dashboard; alert at 80% of each monthly budget; stop non-essential calls at 100% | |
| Unit test | If cost per MAU goes above KES 25 for two months, cut features before adding users | |

## 6. Revenue per 1,000 monthly users (consumer income only)

2027 prices (file 06). [C] from [A] drivers. Venues pay nothing (founder decision #37, 30 Nov 2026): no booking fee, deposit fee, deal fee or venue plan. Affiliate rates are thin and mostly unverified: abroad, ticket affiliates pay about 1–8% [S, hub research 4]; Kenyan ticket sites have no public affiliate programmes, so we need direct deals [S, hub research 4]; Booking.com is reported at about 4% via CJ and GetYourGuide at about 8%, both unverified [S, hospitality research].

| Income | Formula | Starts | KES per 1,000 MAU a month |
| --- | --- | --- | --- |
| Hotel and staycation affiliate | 10 bookings × KES 15,000 × 4% | month 6 | 6,000 |
| Experience affiliate | 10 bookings × KES 5,000 × 8% | month 6 | 4,000 |
| Ride referrals | KES 1.5 per MAU | month 6 | 1,500 |
| Other affiliate | KES 0.5 per MAU | month 6 | 500 |
| Ticket affiliate (direct deals) | 30 buyers × 2.5 tickets × KES 1,500 × 2.5% | month 7 | 2,813 |
| Booking affiliate (paid by partner booking systems, not venues) | 52 link-out bookings × about KES 40 | month 7 | 2,000 |
| **Total, from month 7 (2027)** | | | **16,813 (about $130)** |
| Promoted placements | KES 1 per MAU in Dec 2027, 3 in 2028, 6 in 2029 | V2, Dec 2027 (founder decision #20) | 1,000 → 6,000 |
| Plus, Plus Group, Plan passes (net of 10% payment and store fees and their extra cost to serve) | section 7 | 2028 | 4,340 in 2028; 6,820 in 2029 |

In 2028 the same lines give about KES 28,700 per 1,000 MAU before the paid tiers' costs, and about KES 38,000 in 2029 (file 03, section 1.2). Featured event listings are counted per item, not per user (file 03). Version 1 had KES 29,563 from month 7 in 2027; KES 12,750 of that was venue fees, now parked (file 06, section 7).

Against KES 11,000 per 1,000 MAU of user cost (planning figure) plus about KES 2,500 for the free 1:1 WhatsApp Plan mode (5% of users organise a crew there at about KES 50 a month, audit `docs/product/audits/2026-11-30-group-flow-and-whatsapp-group-mode.md`, section 5.1), link-outs cover the user cost from month 7 with only about **KES 3,300 per 1,000 MAU to spare** in 2027. Hotels and experiences are the richest link-outs per transaction [S, hospitality research]. **Until there is scale, the founder's own time, featured listings from Dec 2027 and outside money pay for the hub and the team.**

## 7. Contribution per paying user

| Item | Plus | Plus Group (a crew of up to 8) | Plan pass (one plan) | Mark |
| --- | --- | --- | --- | --- |
| Price | KES 299 a month | KES 799 a month | KES 99 once | [A] file 06 |
| Payment and store fees (web checkout with M-Pesa first; some in-app) | KES 30 | KES 80 | KES 10 | [A] 10% blended |
| Extra cost to serve (more live searches; Plan group WhatsApp fees and model calls) | KES 40 | KES 120 | KES 40 | [A]; audit section 5.1–5.2 |
| **Contribution** | **KES 229 ($1.78) a month** | **KES 599 ($4.64) a month** | **KES 49 ($0.38) a plan** | [C] |

All start in 2028 (audit decision B-13: not brought forward yet). File 03 assumes 1% / 1.5% of users on Plus, 0.3% / 0.5% on Plus Group and 0.5% / 0.8% buying a Plan pass each month in 2028 / 2029 [A].

## 8. Break-even user count

Venues pay nothing, so break-even is a user count, not a venue count.

**Formula:**

> Monthly users needed = (monthly fixed cost − featured listing income) ÷ contribution per user
>
> where contribution per user = income per user (section 6) − user cost (section 3) − KES 2.5 for the free WhatsApp Plan mode + paid tiers' contribution (section 7), and fixed cost includes the hub (section 4) and the team

| Year | Income per user (link-outs + promoted) | Cost per user (incl. WhatsApp Plan mode) | Paid tiers, net per user | **Contribution per user** |
| --- | --- | --- | --- | --- |
| 2027, from month 7 | KES 16.8 | KES 13.5 | 0 | **KES 3.3** (KES 4.3 in Dec with promoted) |
| 2028 | KES 22.8 | KES 11.5 | KES 4.3 | **KES 15.6** |
| 2029 | KES 28.7 | KES 10.5 | KES 6.8 | **KES 25.1** |

| Case and stage | Fixed cost a month | Featured listings | Contribution per user | **Users to break even** | Users there in the plan |
| --- | --- | --- | --- | --- | --- |
| Low, Dec 2027 (1 verifier, cheap discovery) | KES 118,000 [A] (verifier 45k, marketing 20k, tech 40k, hub 8k, legal 5k) | 2.5 × 7,000 = KES 17,500 | KES 4.3 | **about 23,000** [C] | 5,000 |
| Low, 2028 | KES 166,000 [A] (hub on the full schedule from 2028) | 8 × 7,000 = KES 56,000 | KES 15.6 | **about 7,000** [C] | 5,000 → 15,000 (break-even Jun 2028, file 03) |
| Base, Dec 2027 (engineer, partnerships lead, community lead, 2 verifiers) | KES 808,000 [A] | 10 × 7,000 = KES 70,000 | KES 4.3 | **about 171,000** [C] | 30,000 |
| Base, 2028 (about 11 people, 2 cities) | KES 2,637,000 [A] | 60 × 7,000 = KES 420,000 | KES 15.6 | **about 142,000** [C] | 30,000 → 120,000 |
| Base, 2029 (about 25 people, 4 cities) | KES 7,554,000 [A] | 200 × 7,000 = KES 1,400,000 | KES 25.1 | **about 246,000** [C] | 120,000 → 400,000 (break-even Aug 2029, file 03) |

**Reading (re-run 30 Nov 2026, decisions #20, #33, #36 and #37):** a paid team cannot break even in 2027 or 2028 on consumer income. In 2027 each user leaves only about KES 3 after their own cost. The paid tiers and promoted placements, which start in 2028 and Dec 2027, are what make each user worth KES 15–25. So the paid-team cases depend on scale and on the 2028 tiers. The low case breaks even in Jun 2028 at about 9,000 users; the base case in Aug 2029 at about 270,000 users across four cities. Every input is [A] until the pilot. **Link-out income per user** (do people click out and buy?) is the number to measure first; the Plan group hand-run test is the second.
