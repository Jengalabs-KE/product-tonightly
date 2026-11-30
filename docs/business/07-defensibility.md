# Tonightly: defensibility

Version 1, 29 Nov 2026. Marks: **[S]** sourced, **[A]** assumed, **[C]** calculated.

The question: if anyone can tell an AI to build an app like Tonightly in a few weeks, why would Tonightly last?

The honest short answer: **the app itself is not defensible.** Screens, voting, a concierge chat and a booking flow can be copied quickly. What is hard to copy is what the app collects and does every day in one city: fresh verified listings with history, our users' reviews and friend links, groups that plan together, venues that answer our bookings, and a team on the ground. None of this exists on day one. Each piece grows with time and use, and each can still be beaten by a copier with enough money and focus. This file rates each one.

---

## 1. Ratings at a glance

| # | Moat | Strength today | Strength at 24 months, if we execute | Time to build | Main threat |
| --- | --- | --- | --- | --- | --- |
| 1 | Data warehouse: fresh, verified places and events with history | Weak | Strong (in our cities) | 6–18 months per city | Google or Meta staffing the same job |
| 2 | Our own reviews and the friend graph | None | Strong (where dense) | 12–24 months | Big apps growing their own faster |
| 3 | Group network effects | None | Medium to strong | 6–12 months per cluster | WhatsApp, Snapchat adding group planning |
| 4 | Trained ranking models and taste profiles | None | Medium | 12+ months of data | Google, Meta have far more data |
| 5 | Venue relationships and WhatsApp booking supply | None | Medium | 6–12 months for 300–500 venues | Funded local rival with a sales team |
| 6 | Ticketing and affiliate partnerships | None | Weak | 3–9 months | Anyone can sign the same programmes |
| 7 | Local operations: verification team, city launch playbook | None | Medium | 3–6 months per city | Copyable with money |
| 8 | Brand and community | None | Medium | 12+ months | Marketing spend |
| 9 | Switching costs: group memory, loyalty | None | Weak to medium | 6–12 months of use | Low by nature for consumer apps |

## 2. Each moat in detail

### 2.1 The data warehouse (strongest we can build, if we keep at it)

**What it is.** Every venue, event, opening, hotel offer and business event in the city, checked by AI agents every day and by people where it matters, with its history: when it opened, when it was busy, what it cost, which nights sell out, which promoters' events actually happen, which venues answer bookings fast. Built from Google Maps data bought from a third-party vendor, public Instagram and Facebook pages read logged out, event pages, ticket sites, venue and promoter submissions, open data (Overture, OpenStreetMap) and our own users' reports.

**Why it is hard to copy.** A copier can scrape today's listings. It cannot scrape last year's: the history only exists if you were collecting it. Accuracy comes from the verification team and user reports, which take months to tune. Per the research, AI extraction is cheap (about $1–4 per 1,000 events [S, hub research]) but human checking and outreach take about 45–60 hours a week in Nairobi alone [S/A, hub and hospitality research estimates]; the cost is people and habit, not code.

**Weak points.**
- Much of today's raw material is bought from a data vendor (which scrapes Google Maps) or read logged out from public social pages. The founder accepts that risk (file 01, section 12); we never build our own scraper that bypasses bot protection and never collect logged in. The same raw material is open to any rival who buys or collects it, and could be cut off by Google or Meta. The defensible part is what we add: verification, history, our own reviews and venue-submitted data. Moving sources to licensed feeds and direct submissions makes this stronger over time.
- Google Maps and Ask Maps already hold the biggest place dataset in the world [S, research 1.1]. If Google chooses to verify Nairobi nightlife events daily, it can. Our bet is that it will not staff one city's nightlife at this depth soon.

**Time to build:** 6 months to be clearly better than anything else in Nairobi; 18 months for history that matters (a full year of seasons, festive peaks, openings and closures).

### 2.2 Our own reviews and the friend graph (strong, slow)

**What it is.** Reviews written in Tonightly (one tap or voice note after a booked night), "verified visit" badges matched to bookings or M-Pesa receipts, and who goes out with whom.

**Why it is hard to copy.** Nobody else has these. "Your friends went here and loved it" beats a stranger's 4.3 stars, and only exists inside our app. Respia's core idea (friend trust over strangers' ratings, record A section 4) is right; it just needs density.

**Weak points.** Worth little until a user has 5+ active friends on the app. Meta (Instagram, WhatsApp) and Google have far bigger social and review graphs; if they point them at going out in Nairobi, they start ahead. Beli shows friend rankings can grow fast (about 1.1M monthly users by Oct 2025 [S, research 1.1, approximate]).

**Time to build:** 12–24 months, campus by campus and office by office.

### 2.3 Group network effects (medium to strong)

**What it is.** Every plan invites 3–10 people, many of whom have not used Tonightly. The plan, the vote, the result card and the review card are made to be shared on WhatsApp. A group that plans together keeps planning together.

**Why it is hard to copy.** Groups move together, so once a friend group's plans, history and perks live in Tonightly, moving means convincing the whole group. Big AI assistants (Google, ChatGPT) serve one person at a time.

**Weak points.** WhatsApp itself is where groups already are; if Meta adds "plan a night" with venue booking inside WhatsApp, our loop weakens badly. Snapchat launched event planning in Sep 2026 [S, research 1.1]. Invite links work for anyone.

**Time to build:** 6–12 months to reach density in one cluster (a campus, a set of offices, a neighbourhood).

### 2.4 Trained ranking models and taste profiles (weak early)

**What it is.** Rankings and suggestions trained on which options groups pick, book, attend and rate, by area, budget, diet and group size; taste profiles per user and per crew.

**Honest view.** Early on this is a weak moat. Models are cheap; the edge is the data behind them (moats 1–3). Google and Meta have far more behavioural data. Our models only win on the narrow questions their data lacks: "which Westlands place takes a halal group of 12 at KES 1,500 a head on a Friday and actually answers WhatsApp?"

**Time to build:** 12+ months of bookings and outcomes.

### 2.5 Venue relationships and WhatsApp booking supply (medium)

**What it is.** 300–500 Nairobi venues that have claimed their page, take our bookings by WhatsApp, honour deposits and group perks, and later run our venue tools.

**Why it is hard to copy.** Most Nairobi bookings run on phone and WhatsApp, and only a minority of venues use a booking system [S, research 3]. Signing venues takes visits, trust and follow-up; global players do not send people door to door in Kilimani.

**Weak points.** A funded local rival (or EatOut, which already has supply and Restaurant Week [S, research 1.4]) can hire a sales team. Venues will happily take bookings from several apps. Supply is not exclusive.

**Time to build:** 6–12 months for 300–500 venues.

### 2.6 Ticketing and affiliate partnerships (weak)

**What it is.** Deals with Mookh, Ticketsasa, Quicket, Hustlesasa, Booking.com, GetYourGuide, Bolt and others.

**Honest view.** Weak. Affiliate programmes are open to anyone, rates are thin (about 1–8% for tickets abroad [S, hub research]), and Kenyan ticket sites have no public programmes, so each deal is negotiated [S, hub research]. A direct feed deal (ticket stock, sold-out signals) is worth more than the commission, and only goes to whoever sends real buyers, which comes back to moats 2 and 3.

**Time to build:** 3–9 months.

### 2.7 Local operations: verification team and city launch playbook (medium)

**What it is.** A trained verification team, the check lists and tools they use, and a written playbook to launch a city in 12 weeks (file 04): seed venues, sign WhatsApp bookings, recruit ambassadors and creators, run launch nights.

**Why it helps.** Operations are dull, local and slow, which is why big platforms avoid them. Each new city gets cheaper: the AI pipeline costs about $300 a month per city (file 02) and the playbook is reused.

**Weak points.** Anyone with money can hire people and copy the playbook. It buys time, not a wall.

**Time to build:** 3–6 months for the first city; then about 12 weeks each.

### 2.8 Brand and community (medium)

**What it is.** "Tonightly" as the default answer to "what are we doing tonight?" in Nairobi; creators' lists; campus ambassadors; Tonightly Tuesdays and launch nights.

**Weak points.** Brands in consumer apps are fragile; a well-funded rival can outspend us on creators and events. The name still needs trademark and domain checks (`brand/NAME.md`).

**Time to build:** 12+ months.

### 2.9 Switching costs: group memory and loyalty (weak to medium)

**What it is.** A crew's history (top 10, year in review, saved templates), loyalty perks at partner venues, Plus and Plus Group perks, saved plans.

**Honest view.** Switching costs in consumer apps are low; people install a second app in seconds. Group memory and venue perks raise them a little, and they rise with each month a group uses us.

**Time to build:** 6–12 months of use per group.

## 3. What a well-funded copier could still do

| Copier | What they could do | How likely soon | What we do about it |
| --- | --- | --- | --- |
| **Google** (Maps, Ask Maps, AI Mode) | Add verified nightlife events and group planning in Nairobi; book through partners; use its review base | Medium: it already has lists, group voting and AI itineraries in 200+ countries [S, research 1.1], but booking depth is thin in Africa | Do not compete on place data or AI. Win on events, groups, WhatsApp bookings, M-Pesa and verification depth. Link to Google for its reviews; later offer our verified events to AI assistants as a channel. |
| **Meta** (WhatsApp, Instagram) | "Plan a night" inside WhatsApp groups; event listings from Instagram; payments | Medium to low in Kenya in 2027, but the most dangerous because it owns the channel | Be useful inside WhatsApp (links, voting, bookings), not a rival to it. Keep our own data (reviews, history, venue supply) so we are not just a WhatsApp feature. |
| **OpenAI / Perplexity** | "Find me something tonight in Nairobi" answers with booking links | High for answers, low for bookings in Nairobi | Our verified, dated data is what their answers lack; consider supplying it to them on our terms. |
| **A local rival with money** (EatOut, a ticketing company, a funded start-up) | Copy the app in weeks; hire a sales team; outspend us on creators | Medium: the most realistic threat | Speed and density in one city; partner with EatOut and ticketing companies early rather than fight them; make the group and reviews the product, not the listings. |
| **Uber / Bolt / Glovo** | Add going-out and table booking to apps that already have restaurant relationships and payments (Uber agreed to buy Delivery Hero in Jul 2026 [S, research 1.4]) | Low to medium | Partner for rides; stay focused on the group decision and the night, not delivery. |

## 4. What this means for the plan

1. **Pick density over coverage.** One city, then one campus and office cluster at a time, until friend groups use us weekly. Moats 2 and 3 only work when dense.
2. **Start the history clock now.** Moat 1 depends on time. Collect and keep dated, verified records from the first month.
3. **Own the first-party data.** Grow our reviews and venue-submitted data and move vendor and collected sources to licensed ones, so the warehouse is ours to keep.
4. **Partner with the giants' gaps, not against their strengths.** Link to Google, live inside WhatsApp, supply AI assistants later.
5. **Measure the moats.** Track: share of listings verified in the last 24 hours; months of history per venue; reviews per venue; share of users with 5+ active friends; share of plans that bring a new user; venues answering bookings within 30 minutes.
