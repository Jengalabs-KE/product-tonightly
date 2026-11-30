# Plansy: business plan

Version 1, 29 Nov 2026; venue income removed on 30 Nov 2026 (founder decision #37: venues pay nothing; income is consumer-side only). Number marks: **[S]** sourced, **[A]** assumed, **[C]** calculated (see `00-INDEX.md`). KES 129 = $1 [A].

---

## 1. Executive summary

**The headline: one hub for everything on tonight, and it keeps itself up to date.** Open Plansy and see every restaurant, bar, club, gig, party, pop-up and deal on tonight in your city, checked today. It also covers new restaurant openings, hospitality (hotel brunches, day passes, spas at partner hotels, staycations; weekend getaways from V1) and business events (expos, conferences, networking nights). AI agents find events and venue news from bought Google Maps data (a paid third-party vendor), public Instagram and Facebook pages read logged out, event pages, ticket sites and venue submissions. AI and a small human team verify each item. The app then links you straight to the ticket page or the venue, or books the table for you.

**Ask for anything.** Type or send a voice note ("Afrobeats party this Saturday", "venue for a 30th for 25 people") and the finder searches our database, then the live web and public social pages, and answers with checked options and a Book or Get tickets button (`docs/product/17-ask-anything-finder.md`). It works in the app and, as a narrow plans-and-bookings service, on a Plansy WhatsApp number. Every new find goes to the verification queue, so the hub grows with every search.

**Then it does the group part.** Friends suggest, vote and swipe until the group agrees. A feed shows where friends went and what they thought. An AI concierge books the table by WhatsApp, links out for tickets, and runs the night: reminders, M-Pesa deposits and bill split, the ride home, and a review afterwards.

**Where.** Nairobi first, then Mombasa, Kisumu and Nakuru, then other African cities (Kampala, Kigali, Dar es Salaam, Lagos, Accra, Johannesburg), then anywhere. The app is built to work in any city from day one (currency, language, payments and data sources are settings); place data is loaded country by country, Kenya first. iOS, Android and web (the web link lets friends vote without installing the app).

**Why now.** AI agents can now read an Instagram flyer, an event page or a ticket listing and turn it into a clean, dated listing at a cost of cents. They can hold a booking conversation with a venue on WhatsApp. M-Pesa lets every friend pay their share with one tap. Nobody joins these into one always-fresh hub plus a group loop, and no product does it well in Nairobi.

**How we make money.** Free for diners and free for venues. Venues pay nothing (founder decision #37: charging venues is hard to manage and has not worked in Kenya). From launch we earn from link-outs: hotel and experience affiliates (the richest per booking), ticket and table-booking affiliates (the booking affiliate is paid by partner booking systems, not venues), and ride-hailing referrals. From V2 (Dec 2027, founder decision #20), clearly marked promoted placements and featured event listings. From 2028, paid user tiers: Plus (KES 299 a month), Plus Group (KES 799 a month, with WhatsApp Plan groups) and a KES 99 Plan pass for one plan (founder decision #36). All tiers are in `06-tiers-and-pricing.md`; the parked venue tiers are in its section 7.

**Venue side: free, no venue app.** We book venues by WhatsApp, the way they already work, and each venue gets a free light web page to claim and correct its listing. The paid venue dashboard planned for V1 and V2 is parked with the venue fees (`docs/product/10`).

**What we know and what we do not.** The gap is real: nobody owns fresh discovery + group decision + booking + payment + review, and none of the big players is strong in Nairobi [S, research section 0]. AI booking alone is no moat: Google, ChatGPT, Perplexity and Yelp all added it in 2025–26 [S, research 1.5]. Our moat must be freshness for one city at a time, the group, the friend graph and their reviews, WhatsApp and M-Pesa built in, and venue supply we verify by hand (section 6 and `07-defensibility.md`: honest about which of these are strong and which are weak). Market size, affiliate rates, willingness to pay for Plus Group and user activity are all [A] until the pilot.

**The plan.** Build cheaply with a tiny team and AI tools (low case, the fun project: about KES 1.5M / $11,600 of spend before it pays for itself in Jun 2028). Seed 300–500 Nairobi venues and every event we can find, launch through campus and office groups, creators and WhatsApp sharing. If people come back weekly and click out to book, grow to the base case: 30,000 monthly users by Dec 2027, 400,000 by Dec 2029 across Kenya and two more African cities, with revenue of about KES 123M ($953,000) in 2029 [C, file 03]. Without venue fees the base case needs about KES 40M ($307,000) before it pays for itself in Aug 2029, or about KES 59M ($461,000) with a buffer (was KES 8.5M and May 2028 with venue fees). That is a founder decision: file 03, section 6 recommends staying in the low case until the month-10 gate shows real link-out income per user.

---

## 2. Problem

For friends (from the old Respia record and the 2026 research; no survey yet):

1. **Groups cannot decide.** Someone posts "where tonight?" in the WhatsApp group, twenty messages follow, and the loudest person picks, or nobody does. The one who picks carries the blame if it is bad (Respia record A, section 4).
2. **Nobody knows what's on tonight.** Events and parties are announced on Instagram flyers, promoters' WhatsApp groups and a handful of ticket sites. Listings go stale: wrong hours, cancelled nights, closed venues. Then it is Google Maps for the place, a phone call for the table and M-Pesa messages to settle up. Five apps for one night.
3. **Trust in reviews is low.** Strangers' star ratings are easy to game. People trust what their friends say. No app in Nairobi shows "your friends went here".
4. **Booking in Nairobi is manual.** Most venues take bookings by phone or WhatsApp; only a minority run a booking system (EatOut resells Eat App) [S, research 0 and 3].
5. **Money is awkward.** Deposits for big tables, splitting the bill, who owes whom.
6. **Getting home safely matters,** especially for women and late nights, and no going-out app handles it (research feature 12).

For venues:

1. **No-shows and vague group bookings** cost tables on the best nights. Deposits fix this but are a hassle by hand.
2. **Bookings arrive as messy WhatsApp messages and calls,** often when staff are busy.
3. **Small and new venues are not seen.** Exposure goes to whoever pays most or has the most reviews.
4. **Quiet nights.** Venues want to fill Tuesday, not only Saturday.

## 3. Why now

| Change | What it means for us | Mark |
| --- | --- | --- |
| AI models can read a flyer, an event page or a ticket listing and turn it into a clean, dated listing for a fraction of a cent | An always-fresh city hub can be run by a small team (about $300 a month of AI and crawling per city, file 02) | [A] |
| AI agents can book: Google AI Mode, ChatGPT with Yelp/OpenTable/Resy, Perplexity, Yelp Host, Google Maps calling businesses | An AI can carry a booking conversation, but these all depend on booking systems that barely exist in Kenya. A WhatsApp-first agent fits Nairobi. | [S] research 1.5 |
| Agent booking was still slow and unreliable in a 2025 test | Reliability and the human group loop are still open | [S] PCWorld, research 1.5 |
| WhatsApp Business Platform: official API, per-message pricing | Venues can be reached the way they already work; friends can vote from a WhatsApp link | [S] research 3 |
| M-Pesa STK Push via Daraja; merchant fees cut Aug 2026 (Buy Goods free up to KES 500, then 0.55% capped at KES 200) | Each friend pays a share with one tap; deposits become cheap | [S] Standard, research 3 |
| About 52.3M smartphone connections in Kenya by June 2026; about 23–27M unique internet users | Large smartphone base, but plan for low-end Android and costly data | [S] research 5 |
| Snapchat launched event planning (Sep 2026); Google Maps lists with group voting (2023) and Ask Maps itineraries (Nov 2026) | Big players see the same need. We must win on local depth and the group, not features alone. | [S] research 1.1 |

## 4. Solution

One app (and web link) that takes a group from "what's on?" to "everyone got home":

1. **See what's on, always fresh.** A tonight feed and map of every venue, event, party, gig, deal and pop-up in the city, plus new openings, hospitality (brunches, day passes, spas, staycations; getaways from V1) and business events (expos, conferences, networking). AI agents collect it every day from bought Google Maps data (third-party vendor), public Instagram and Facebook pages read logged out, event pages, ticket sites, venue websites and submissions. AI checks each item (date, time, price, place, still on?) and a small human team verifies anything new, unclear or popular. Every item shows "checked today" or its last-checked date. Tapping links out to the ticket page or venue page, or starts a booking.
2. **Decide.** Start a plan, invite friends (in app or WhatsApp link, no install needed). Everyone adds constraints: budget, area, diet (halal, vegetarian, Jain, vegan, alcohol-free), time. The AI proposes three options that fit everyone. Friends swipe or vote; a deadline auto-locks the choice. Respia's old flow (suggest, vote, "can't make it" always available) is kept.
2a. **Ask for anything.** The Ask bar (text or voice) finds what the feeds do not show: our database first, then the live web and public social pages, with every result labelled Verified, Found or Unconfirmed (`docs/product/17`). Free users get a monthly allowance of live searches (file 06).
3. **Book.** Tickets: link out to the ticket seller (affiliate link where we have one). Tables: the concierge books by a structured WhatsApp message to the venue (most Nairobi venues), through a partner booking system where one exists, or by AI phone call or a human as the last fallback. If no table, it offers three alternatives nearby, or from V1 a live wait time (from the old ETA idea).
4. **Pay.** At launch, a bill-split calculator and each friend pays the organiser from their own M-Pesa. From V1 (Jul 2027): deposits by M-Pesa and an STK Push to each friend for their share, through a licensed partner.
5. **Go.** Reminders on WhatsApp, directions, Bolt/Uber referral link, "everyone home" check.
6. **Remember.** Next day, a one-tap or voice-note review (English, Swahili, Sheng; the AI tidies it). It goes to the friends' feed and the venue's page.

**For venues, by stage:**

| Stage | What venues get | Price |
| --- | --- | --- |
| MVP (launch, month 4) | No venue app. Bookings arrive as clear WhatsApp messages. A light web page (no install) to claim the listing, fix hours, menu, photos and diet info, and submit events | free |
| V1 (month 7) | M-Pesa deposits paid straight to the venue's own till (no Plansy fee) | free |
| V2 (month 12 onwards) | Promoted placements, if a venue chooses to buy them, always marked "Promoted" | prepaid, by choice |
| Parked | The paid venue dashboard (booking inbox, waitlist, deals, insights) and the venue AI agent were planned as Pro and Premium. Parked with the venue fees (founder decision #37) | — |

## 5. Market

### 5.1 Nairobi, bottom-up

No clean figure exists for Nairobi's going-out market [S, research 5]. So we build one from stated assumptions. Each line is a guess to test with a survey and venue counts.

| Line | Value | Mark | Note |
| --- | --- | --- | --- |
| Nairobi population, 2019 census | 4,397,073 | [S] KNBS 2019 Census, https://www.knbs.or.ke/2019-kenya-population-and-housing-census-results/ (published census figure; the page was not re-read on 29 Nov 2026, so re-check) | |
| Nairobi population, 2026 | about 5.0M | [A] | about 2% a year growth |
| Share aged 18–39 | 45% → 2.25M | [A] | Nairobi skews young |
| Of those, go out to paid venues at least monthly, with a smartphone | 25% → about 560,000 | [A] | the core users ("young urban adults") |
| Paid outings per person per month | 3 | [A] | restaurant, bar, event, club |
| Outings per month | about 1.7M | [C] 560,000 × 3 | |
| Share of outings in a group of 3+ | 60% | [A] | |
| Spend per head per outing | KES 2,000 ($15.50) | [A] | range KES 800 (casual) to KES 5,000+ (fine dining, clubs) |
| Going-out spend, core users, per year | about KES 40B ($310M) | [C] 560,000 × 3 × 2,000 × 12 | excludes tourists and over-40s |
| Food, drink and night venues in Nairobi | about 6,000 | [A] | count still owed: pull Overture + OSM for Nairobi (research next step 1). The vendor pull scenario uses 10,000 records including cafes and small outlets |
| Of those, bookable mid- to upper-market venues (the venue-tool target) | about 1,500 | [A] | |
| Public events, parties, openings, hospitality offers and business events listed per month | about 1,500 | [A] | ticketing is crowded: Mookh 1,000+ merchants [S], Ticketsasa, Quicket (Ticketmaster, Aug 2026) [S] |

**What Plansy can earn in Nairobi** (serviceable, at maturity) [C]:

| Pool | Formula | KES per year | USD |
| --- | --- | --- | --- |
| Link-out (hotels, experiences, tickets, bookings, rides), promoted placements, Plus, Plus Group and Plan passes | 20% of core users active (112,000) × KES 30 a month × 12 | 40.3M | 312,000 |
| Event organiser and expo listings | 30 a month × KES 7,000 × 12 | 2.5M | 19,500 |
| **Total Nairobi at maturity** | | **about 43M** | **about 332,000** |

KES 30 per active user a month is the 2028 income per user, rounded up from KES 28.7 (file 03, section 1.2). Venue tools (was KES 31.0M) and corporate outings (was KES 3.5M) are parked (founder decision #37); the old total was about KES 91M. Honest reading: **Nairobi alone is a good small business, not a venture-scale one.** Scale needs more cities. The hub model helps here: the AI collection pipeline copies to a new city for about $300 a month plus a local verification team (file 02).

### 5.2 Kenya, Africa, world

| Area | Assumption | Core going-out users | Mark |
| --- | --- | --- | --- |
| Kenya | Nairobi × 1.6 (adds Mombasa, Kisumu, Nakuru, Eldoret) | about 900,000 | [A] |
| Africa, 10 target cities | Lagos, Johannesburg, Cape Town, Accra, Kampala, Kigali, Dar es Salaam, Addis Ababa, Cairo, Casablanca; average 2× Nairobi core | about 11M | [A] |
| World | Not sized. We do not use a top-down world number in the pitch. | n/a | |

A proof point that a going-out app can be big in an emerging market: Zomato's District (India) launched with dining-out at about $500M a year of order value [S, research 1.3, Eternal / Business Today]. District owns payments and offers, which is the lesson for us.

## 6. Competitors and our edge

| Who | Strong at | Weak for our job | Mark |
| --- | --- | --- | --- |
| Google Maps (lists, group voting, Ask Maps, AI Mode booking) | Biggest place data; AI itineraries in 200+ countries | Weak on tonight's events and parties in Nairobi; not a friends' network; no bill split; booking thin in Africa | [S] research 1.1 |
| ChatGPT, Perplexity (with Yelp, OpenTable, Resy) | AI search and booking | Need booking systems Nairobi lacks; no verified local event list; not a group tool | [S] research 1.5 |
| Instagram, WhatsApp groups, promoters | Where Nairobi events are announced today | Scattered, unsearchable, often out of date | [A] |
| Beli | Friends' restaurant rankings (about 1.1M monthly users, Oct 2025) | Solo, not group; US-focused | [S] CB Insights, approximate |
| Partiful, Snapchat events | Invites and RSVPs | No venue choice or booking | [S] research 1.1 |
| EatOut Kenya (Eat App reservations, Restaurant Week 70+ restaurants) | Local guide and booking supply | Guide-style; no group decision or AI | [S] research 1.4. Possible partner. |
| Mookh, Ticketsasa, Quicket | Ticketing | One seller's events each; not the whole night | [S] research 1.4. Affiliate partners. |
| Glovo / Uber Eats / Bolt Food | Food delivery habit, venue relationships | Delivery, not going out | [S] research 1.4 |

**State plainly: AI booking alone is no moat.** Google, OpenAI, Perplexity and Yelp already have it and will get better. AI extraction alone is no moat either: anyone can point a model at Instagram. If Plansy is only "an AI that books" or "an AI that scrapes", it loses.

Our edge, honestly rated (full version in `07-defensibility.md`):

| Moat | Strength | Time to build | What a well-funded copier could still do |
| --- | --- | --- | --- |
| Fresh, verified places and events with history (the data warehouse, built daily by agents and people) | Medium, grows to strong | 6–18 months per city | Google or Meta could match it in a city if they chose to staff it; a local rival can copy the method |
| Our own reviews and the friend graph | Strong once dense | 12–24 months | Cannot copy our data; can grow their own faster with more users |
| Group network effects (each plan invites new people; groups stay together) | Medium to strong | 6–12 months in a campus or office cluster | WhatsApp or Snapchat could add group planning inside their apps |
| Venue relationships and WhatsApp booking supply | Medium | 6–12 months for 300–500 venues | A funded local rival can hire a sales team |
| Ticketing and affiliate partnerships | Weak | 3–9 months | Anyone can sign the same programmes |
| Local operations (verification team, city launch playbook) | Medium | 3–6 months per city | Copyable with money; slow for global players |
| Ranking models and taste profiles | Weak early, medium later | 12+ months of data | Google and Meta have far more data |
| Brand and community (creators, campus, events) | Medium | 12+ months | Copyable with marketing spend |
| Switching costs (group memory, loyalty, saved plans) | Weak, then medium | 6–12 months of use | Low today; grows with each group's history |

The plain answer to "why can't someone just tell an AI to copy the app?": they can copy the app in weeks. They cannot copy a year of verified, dated listings, the reviews and friend links of Nairobi users, 500 venues that answer our WhatsApp bookings, and a team that checks tonight's feed every day. None of these is strong on day one; all of them grow with time and use. A well-funded copier can still win if we are slow, so speed and density of use in one city matter more than features.

What we should not claim: better AI than Google or OpenAI; a unique feature set; that our listings are licensed when some are not (section 12).

## 7. Business model and tiers

**Rule for every stream: diners use the app free; money never buys a better rating, a hidden bad review, or a place in the organic order.** Full tiers, inclusions and reasons are in `06-tiers-and-pricing.md`. Summary:

**Link-out and transaction revenue**

| # | Stream | Who pays | Price | Starts | Mark |
| --- | --- | --- | --- | --- | --- |
| 1 | **Hotel and staycation affiliate** (Booking.com, Expedia, direct hotel deals) | travel platform or hotel | about 4% of booking value | month 6 | [A]; Booking.com via CJ reported about 4%, sources conflict, unverified [S, hospitality research] |
| 2 | **Experience affiliate** (GetYourGuide, Viator style: tours, spas, getaways) | experience platform | about 8% | month 6 | [A]; GetYourGuide about 8% reported, some say 5–7% [S, hospitality research] |
| 3 | **Ticket affiliate** (Mookh, Ticketsasa, Quicket, Hustlesasa; global sellers abroad) | ticket seller | about 2.5% of face value | month 7 | [A]; rates found abroad about 1–8%; Kenyan sites have no public affiliate programmes, so direct deals are needed [S, hub research 4] |
| 4 | **Table-booking affiliate** (partner booking systems: EatOut / Eat App; OpenTable and others abroad) | booking platform | about KES 40 ($0.31) per seated booking | month 7 | [A] |
| 5 | **Ride-hailing referrals** (Bolt, Uber) | ride partner | modelled at KES 1.5 per user a month | month 6 | [A]; Bolt already partners with Mookh for event rides [S, hub research] |
| 6 | **Other affiliate** (cake, drinks, decor, delivery for parties) | partner | modelled at KES 0.5 per user a month | month 6 | [A] |
| 7 | **Promoted placements and featured events**, always marked "Promoted"; prepaid and self-serve | venue, hotel, organiser (by choice) | KES 15 ($0.12) per tap, or KES 1,500 ($11.60) per day per area slot; featured event KES 3,000–15,000 | V2, Dec 2027 (founder decision #20; file 03 re-run 30 Nov 2026) | [A] |

No venue fees (founder decision #37): the WhatsApp booking fee, deposit fee, deal fee, venue plans and the corporate outing fee are parked in file 06, section 7.

**Tiers** (file 06)

| Tier | For | Price (KES / USD) | Starts |
| --- | --- | --- | --- |
| Free | everyone | 0 | launch |
| Plus | frequent planners | 299 / 2.30 a month (or 2,500 / 19 a year) | 2028 |
| Plus Group | group organisers (covers up to 10 members; 4 WhatsApp Plan groups a month if the test passes) | 799 / 6.20 a month | 2028 |
| Plan pass | one Plan group for a birthday or office outing | 99 / 0.77 once | 2028 |
| Venues | any venue: claim and fix the page, bookings by WhatsApp | 0 | launch |
| Events organiser | promoters, expo and conference organisers | free listing; featured 3,000 / 23 per event; expo package 15,000 / 116 per event; Organiser Pro 7,500 / 58 a month | free listing at launch; featured in V2, Dec 2027 (founder decision #20) |
| Teams | companies (the company pays, not the venue) | 5,000 / 39 a month; not modelled | 2028 |

**Business events are the easiest to verify and the best B2B revenue** (featured listings and promoted placement) [S, hospitality research]. **Hotels are the richest link-out per transaction** (a KES 15,000 two-night stay at 4% earns KES 600) [S, hospitality research estimate].

**Trust rules:**
- Every paid card says "Promoted". At most 1 in 10 cards (product rule, `docs/product/05`). Never inside a friend's feed post.
- Promotion and affiliate deals never change star ratings, review order, the organic list, the "checked today" status or the AI's group pick. An event with no affiliate deal appears exactly as one with a deal. Affiliate links are disclosed.
- No paid reviews, no pay-to-remove, no review gating. Reviewers get badges and perks, never cash (fixes Respia's old contradiction).
- Venues can reply to reviews and report fakes; a person decides, not the venue.

**Not doing:** consultancy (Respia idea), own POS, selling personal data. Own ticketing for small hosts may come in 2028 (not modelled).

## 8. Go-to-market (Nairobi)

The full 12-week playbook is in `04-go-to-market-nairobi.md`. The parts:

1. **Fill the hub before launch.** Load the open place base (Overture + OpenStreetMap) and the founder's vendor pull of about 10,000 Nairobi venues (section 12). AI agents collect two weeks of events ahead from Instagram, event pages and ticket sites, plus hotel offers, new openings and business events. The verification team checks the top 500 venues by visit or call and every event in the first two weeks' feed.
2. **Sign venues for WhatsApp booking.** Target 100 claimed venue pages and 50 venues agreeing to take Plansy bookings by WhatsApp by launch week: Westlands, Kilimani, Karen, CBD, Lavington, Kileleshwa, Gigiri, Parklands, South B/C.
3. **Campus and office groups.** Ambassadors at Strathmore, USIU-Africa, University of Nairobi, KU, JKUAT [A, no partnership agreed]. Office "Friday plan" pilots with 10 companies; they lead to Teams accounts in 2028 (the company pays; no venue fee).
4. **Creators and promoters.** 20 Nairobi food, nightlife and lifestyle creators publish lists in the app. Promoters submit events directly (faster than our agents find them). Creators are paid in perks, small fees and affiliate share, never for reviews.
5. **WhatsApp loops.** Every plan creates a WhatsApp link; friends vote without the app; the "tonight in Nairobi" card and the result card are made to be shared. Target: each plan brings 1.5 new people [A].
6. **Launch events.** "Plansy Tuesdays" with partner venues (quiet-night deals), one launch party, Nairobi Restaurant Week tie-in if EatOut agrees [A].

## 9. Operations

| Area | How it runs | Mark |
| --- | --- | --- |
| Hub pipeline | AI agents re-check top venues weekly (the rest monthly) and collect new events daily from the vendor's Google Maps data, public Instagram and Facebook pages read logged out, event pages, ticket sites and submissions; each item gets a source, a confidence score and a "last checked" date (`docs/product/16`) | [A] |
| Verification team | Two verifiers in year 1 (Nairobi): a daily day shift plus Thu–Sat evenings. Human work needed: about 31 hours a week at launch, rising to about 47 by month 6, for venues, openings, hospitality and business events, of which about 8–15 hours is partner outreach [S, hospitality research estimate]; plus about 15–20 hours for events [S, hub research estimate]. With some overlap, plan for about 45 hours a week at launch and about 60 by month 6. They check items the AI marks new, unclear or popular (confidence 0.6–0.9, `docs/product/16`), by call, WhatsApp or visit, and handle "this is wrong" reports. Target: queued items for events in the next 48 hours checked within 2 hours during shifts, otherwise the same day | [A] |
| Venue supply | Partnerships lead signs venues for WhatsApp booking (free for them) and closes hotel, experience and ticket deals; venues self-serve on their claim page | [A] |
| Booking desk | AI agent handles WhatsApp bookings; a person on shift Thu–Sat 5pm–midnight catches failed or slow confirmations (first year). In the steady case the verifiers share this shift | [A] |
| Payments | M-Pesa STK Push goes straight to the venue's till where possible, so Plansy does not hold diners' money. Venues pay Plansy nothing. Plus, Plus Group and Plan passes are sold on the web with M-Pesa first; a licensed gateway (Pesapal, Flutterwave) for cards | [A]; payments rules in section 12 |
| Support | In-app chat and WhatsApp; AI first line; ops lead second | [A] |
| Trust and safety | Review moderation (AI flag + human decision), fake review checks (booking or M-Pesa receipt match), takedown process, private party locations shown only after RSVP | [A] |
| Tech | Small cloud footprint, open map tiles, Google Places only on tap, small AI models by default (file 02) | [A] |

## 10. Team needs

| Role | Fun-project case | Steady case, year 1 | Steady, year 2 |
| --- | --- | --- | --- |
| Founder (product, partnerships) | yes, unpaid | yes, unpaid | paid |
| Engineering | founder + AI coding tools | 1 contract full-stack engineer from month 1 | 2 engineers |
| Verification team | 1 verifier, about 30 hours a week, from month 3 | 2 verifiers from month 2 | 4 (Nairobi + Mombasa) |
| Venue supply and partnerships (WhatsApp booking venues, hotels, ticket sellers) | founder, evenings | 1 lead from month 3 | 3 people |
| Community, creators, promoters | volunteers, ambassadors | 1 lead from month 4 | 2 people |
| Design | founder + design tools | contract, as needed | contract |
| Legal (data protection, payments, terms, data sources) | one-off review | one-off review + retainer | retainer |

Monthly cost assumptions for each role are in file 03 [A].

## 11. Milestones, 12 months (steady case)

Month 1 = Jan 2027 [A].

| Month | Milestone | Measure |
| --- | --- | --- |
| Dec 2026 (prep) | Product docs and build plan done; lawyer questions written | docs in repo |
| 1 (Jan) | First build: tonight feed, venue and event pages, plan, invite by link, vote | internal use |
| 2 (Feb) | Hub pipeline running (vendor pull loaded, AI event collection daily); verifiers start; WhatsApp booking tested with 10 venues; ODPC registration started | 80% of a 200-item sample correct before human check, 98% after |
| 3 (Mar) | Closed beta, 300 users; 300 venues verified; 100 claimed | 40% of beta users open the tonight feed 2+ times in week 2 |
| 4 (Apr) | Public launch in Nairobi (iOS, Android, web); link-outs live with tracking (most unpaid until deals sign); Booking.com application filed | 1,500 monthly users |
| 5 (May) | Tune the launch features (bill-split calculator, reviews, friends' feed, basic private parties all ship at launch, `docs/product/14`) | WhatsApp booking confirm rate ≥ 80% within 30 min |
| 6 (Jun) | Office outings planned through the human concierge desk (no venue fee); hotel and experience affiliates; ride referrals | 5,000 users |
| 7 (Jul) | **V1**: STK Push bill split and deposits to venue tills (no Plansy fee); first direct ticket deals; Plan groups built only if the hand-run test passed | link-out income per user measured monthly |
| 8 (Aug) | More ticket partners | 10,000 users |
| 9 (Sep) | Campus term launch wave | 13,000 users |
| 10 (Oct) | Decide: stay fun project, steady, or raise for breakout (gates below) | gate review |
| 11 (Nov) | Festive season packages (office parties) | 22,000 users |
| 12 (Dec) | **V2**: promoted placements and featured events (always marked); second-city plan (Mombasa) | 30,000 users; monthly loss about KES 600,000 in the base case [C, file 03] |

**Decision gates [A]** (month 10): go to steady or breakout only if (1) at least 40% of monthly users open the tonight feed weekly, (2) at least 25% make or join a plan each month, (3) 4-week retention of plan makers ≥ 30%, (4) link-out income of at least KES 13 per monthly user a month (about 80% of the KES 16.8 in file 03; at half, the base case does not break even by 2029) [A, new gate replacing "50 venues paying", decision #37; founder to confirm], (5) WhatsApp booking confirm rate ≥ 80%, (6) listing error rate reported by users below 2%. If not, stay in the fun-project cost line and keep learning.

## 12. Risks and how we handle them

| Risk | What could happen | How we handle it |
| --- | --- | --- |
| **Scraping and data terms (accepted by the founder)** | **Founder decision, 29 Nov 2026, at his own risk: (1) Google Maps places, ratings and reviews are bought from a paid third-party data vendor (Apify: about $75 one-off for about 10,000 Nairobi venues with 20 reviews each, then about $15 a month to refresh [S, vendor research]); (2) AI agents read public pages logged out (Instagram and Facebook business pages, event pages, ticket sites, venue websites); (3) lawful sources alongside (Overture, OpenStreetMap, venue claims, partner feeds, our own reviews). We never build our own scraper that gets around bot protection, captchas, logins or rate limits, and never collect logged in (repo hard rule 1; `docs/product/08` and `16`).** Plainly: the vendor gets its data by scraping Google Maps, which breaks Google's terms, and buying it does not make it licensed; Google's Places policies say not to copy and save names, addresses or reviews; Google sued SerpApi in Dec 2025 (DMCA claims dismissed with leave to amend in 2026) [S, research 2.2–2.3]. Meta's terms forbid automated collection even of logged-out public pages [S, research 4]. Ticket and event sites have their own terms. The research advised a lawful-only plan; the founder chose otherwise. Possible results: blocked accounts and keys, cease-and-desist letters, contract claims, forced deletion of data, partners or investors walking away in due diligence. | Recorded as an accepted risk, not a solved one. To limit it: keep vendor and collected data in a separate store tagged by source, never blended into our own score; link out and credit the source instead of copying whole posts; do not store reviewer names or photos; prefer promoter and venue submissions, official APIs (Instagram Graph API for accounts that connect) and affiliate feeds wherever they exist, and move each source to a licensed one as soon as we can; aim to replace vendor reviews with our own within 12–18 months; be able to delete any source within a day; take down on request; get a lawyer's view before any investor or partner diligence. |
| **Open-data licences** | Breaking attribution or share-alike terms | Overture Maps (Apache 2.0 / CDLA, keep Foursquare credit) and OpenStreetMap (ODbL, credit and share-alike) [S, research 2.4]; lawyer's read on mixing. |
| **Wrong listings** | An event is cancelled, a venue closed; the group arrives to nothing | "Last checked" on every item; human check for anything on the tonight feed; one-tap "this is wrong"; auto re-plan with alternatives. |
| **Trust** | Users think rankings are bought, or reviews are fake | Promotion and affiliate rules (section 7); receipt-matched "verified visit" badge; no paid reviews; source labels on every rating. |
| **Affiliate income does not exist at our size** | Ticket sellers or ride apps will not sign, or pay little. With no venue fees (decision #37), link-outs are most of our income | Start with the partners most likely to sign (local ticketing, EatOut, hotels); measure link-out income per user from launch (month-10 gate). If link-out and promoted income come in at half, the base case is not profitable by Dec 2029 and needs about KES 90M by then; the low case still breaks even, in Mar 2029 (file 03, section 6). |
| **Payments rules** | Holding diners' money may need Central Bank of Kenya payment service provider authorisation; Safaricom Daraja terms | Route M-Pesa straight to venue tills; invoice our fees; use a licensed gateway for cards; lawyer review before handling any funds ourselves. [A: legal position to confirm] |
| **Data protection (Kenya DPA 2019)** | Fines, complaints; ODPC fines have included KES 2.9M [S, research 5]. Vendor-sourced reviews carry reviewers' names: personal data | Register with ODPC; drop reviewer identities from vendor data on import; consent asked at the moment of use for location and contacts; hashed contact matching, unmatched deleted; invite-by-link as the default; data impact assessment for location; 72-hour breach plan; takedown process; GDPR/POPIA/NDPA checklists before each new country. |
| **Competition from Google and ChatGPT** | They add fresh local events, group planning and booking in Kenya | Do not compete on AI; compete on verified freshness, the group, friends' reviews, WhatsApp/M-Pesa and local venue supply. Offer our verified listings to AI assistants later as a channel, not a rival. |
| **Local rivals** (EatOut, ticketing apps) | Price war or blocked supply | Partner first: EatOut for Restaurant Week and Eat App bookings; ticketing partners as affiliates, not rivals. |
| **WhatsApp platform** | Number ban for unsolicited messages; price rises (utility messages chargeable from Oct 2026 [S, unverified]) | Venues opt in; templates only; message cost guardrails (file 02). |
| **AI booking errors** | Wrong time or size; group arrives to no table | Every booking needs a venue's explicit confirm; human desk on busy nights; auto re-plan with alternatives. |
| **Cold start** | Empty feed, few venues | The hub is full on day one (agents + vendor pull + verifiers), so the app is useful alone before the friends' feed fills. |
| **Founder time** | A fun project stalls | The fun-project case needs one verifier (about 30 hours a week) and no other hires; decision gates in month 10. |
