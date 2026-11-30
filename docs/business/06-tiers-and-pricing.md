# Tonightly: tiers and pricing

Version 1, 29 Nov 2026. Marks: **[S]** sourced, **[A]** assumed, **[C]** calculated. KES 129 = $1 [A]. Every price here is [A]: a starting point to test with real users and venues, not a decision.

Principles behind every tier:

1. **Diners never pay to use the core app.** Seeing what's on, planning with friends, voting, booking, splitting the bill and reviewing are free. Paid user tiers add convenience, not access.
2. **Money never buys trust.** No tier changes star ratings, review order, the organic list, "checked today" status or the AI's group pick. Paid placement is always marked "Promoted".
3. **Venues start free and pay when we send them customers.** The free claim page plus a per-booking fee lets any venue try us with no risk; the monthly plan is cheaper once bookings pass about 25 a month.
4. **Priced for Nairobi first.** Far below US tools (Resy about $249–$899 a month, OpenTable about $1–1.50 per seated diner [S, research 1.2]), close to the old ETA plan's $50 a month [S, Respia record C] at the top tier. Prices in other countries will be set per market.

---

## 1. User tiers

| | **Free** | **Plus** | **Plus Group** |
| --- | --- | --- | --- |
| Price a month | KES 0 | **KES 299 ($2.30)**; or KES 2,500 ($19) a year | **KES 799 ($6.20)**; or KES 6,900 ($53) a year |
| Who it is for | Everyone | People who go out every week | The friend who always organises (birthdays, Friday crew, chama nights, office socials) |
| Tonight hub, map, events, openings, hospitality, business events | Yes | Yes | Yes |
| Group plans, voting, swipe | Yes, unlimited | Yes | Yes, plus up to 10 members get Plus perks inside the organiser's plans |
| AI concierge turns from our database | Up to 40 a month (soft cap) | Up to 200 | Up to 400, shared across the crew's plans |
| Live "find me anything" searches (finder levels 2 and 3, `docs/product/17`) | 5 a day at beta (founder decision #18; cost reviewed after 4 weeks) | 60 a month | 120 a month |
| Bookings by WhatsApp, deposits, bill split | Yes | Yes | Yes |
| Priority booking (our booking desk and AI try your request first on busy nights) | No | Yes | Yes |
| Early access to event tickets and venue launch nights (where partners offer it) | No | Yes | Yes |
| Group perks: partner venues' crew offers (a free round, a dessert, a reserved area for 8+) | No | No | Yes |
| Group memory: year-in-review, "our top 10", saved templates (birthday for 12, date night) | Basic | Full | Full, for every crew |
| Ads | Promoted cards (marked) | Fewer promoted cards | Fewer promoted cards |
| Starts | Launch (Apr 2027) | 2028 | 2028 |

**Reasoning.**
- KES 299 is under the price of one soda and a samosa a week [A]; the ask is small because willingness to pay for consumer apps in Kenya is low (research 7: "low willingness to pay in Kenya; start free, charge venues").
- Plus pays for the costliest features (live search costs about $0.02 a request, file 02), so heavy users fund their own cost.
- Plus Group targets the one person who already does the work for a group. Group perks are paid for by venues (they want groups of 8+), so Plus Group costs us little. (Named "Crew" until 30 Nov 2026; renamed Plus Group, founder decision #19, because Crew is the word for a group of friends.)
- The model (file 03) counts only Plus at 1% of users in 2028 and 1.5% in 2029. Plus Group is upside, not modelled.

## 2. Venue tiers

| | **Free claim** | **Pro** | **Premium** |
| --- | --- | --- | --- |
| Price a month | KES 0 | **KES 2,500 ($19)** | **KES 7,500 ($58)** |
| Per-booking fee | KES 100 ($0.78) per seated booking from Tonightly | None | None |
| Deposit fee | 3% of deposits and prepaid packages (min KES 10) | 3% | 2% |
| Who it is for | Any venue; small places; trying us out | Restaurants, bars, lounges, clubs taking 25+ bookings a month from us | Busy venues, hotels, venues with events and big groups |
| Light web page to claim and edit the listing (hours, menu, photos, diet info, parking, safety and vibe tags) | Yes | Yes | Yes |
| Receive bookings as clear WhatsApp messages | Yes | Yes | Yes |
| Reply to reviews; report fakes | Yes | Yes | Yes |
| Booking inbox (all Tonightly bookings in one list, confirm in one tap) | No | Yes | Yes |
| Waitlist with live wait time for party size (from the ETA idea) | No | Yes | Yes |
| Deposits and no-show protection | Per-booking only | Yes | Yes |
| Deals for quiet nights | KES 50 per redeemed deal | Unlimited | Unlimited |
| Insights (views, saves, bookings, group sizes, busy times, review themes) | Basic counts | Full | Full, plus area benchmarks |
| **Venue AI agent**: answers and books on the venue's own WhatsApp number, 24 hours a day | No | No | Yes |
| Table plan, guest list, group and party packages | No | No | Yes |
| Promoted placement credit | No | No | KES 2,000 a month included |
| Multi-site | No | No | KES 4,000 ($31) per extra site |
| Starts | Launch (Apr 2027) | Month 7 (V1, Jul 2027) | Month 12 (V2, Dec 2027) |

**Founding offer:** first 100 paying venues get 25% off for 12 months [A].

**Reasoning.**
- **Break-even for the venue between Free and Pro:** 25 seated bookings × KES 100 = KES 2,500. Above 25 a month, Pro is cheaper; that is a clear, honest upgrade line.
- **Premium is priced against staff time,** not features: an AI agent that answers WhatsApp all day replaces hours of a host's time. Restaurant-side AI voice agents sell for about $99–$499 a month per location abroad [S, research 3]; KES 7,500 ($58) sits well below.
- **Average revenue per paying venue** used in file 03: KES 2,000 in 2027 (Pro at founding price), KES 3,800 in 2028, KES 4,300 in 2029. Full-price mix of 75% Pro and 25% Premium = 0.75 × 2,500 + 0.25 × 7,500 = **KES 3,750 ($29)** [C]; multi-site and price reviews take it to about KES 4,300.

## 3. Events organiser tiers

For promoters, party hosts, expo and conference organisers, networking groups.

| | **Free listing** | **Featured event** | **Expo / conference package** | **Organiser Pro** |
| --- | --- | --- | --- | --- |
| Price | KES 0 | **KES 3,000 ($23) per event** | **KES 15,000 ($116) per event** | **KES 7,500 ($58) a month** |
| Listed in the hub (after verification) | Yes | Yes | Yes | Yes |
| Submit by form or WhatsApp; edit and cancel | Yes | Yes | Yes | Yes |
| Link out to your ticket page, credited | Yes | Yes | Yes | Yes |
| "Promoted" placement in the tonight feed and area for set days | No | 3 days | 7 days, plus the business-events section | 4 featured events a month |
| Push to users who saved similar events (opt-in users only) | No | No | Yes | Yes |
| Exhibitor and speaker pages; agenda; "who's going from my network" | No | No | Yes | No |
| Group ticket and team-outing links | No | No | Yes | Yes |
| Insights (views, saves, clicks to tickets) | Basic | Yes | Yes | Yes |
| Starts | Launch | V2, Dec 2027 | V2, Dec 2027 | 2028 |

Featured events are promoted placement, so they start with it in V2 (Dec 2027) (founder decision #20, 30 Nov 2026). The financial model (file 03) needs a re-run for this.

**Reasoning.**
- Business events are the easiest items to verify and the best business-to-business revenue: organisers have budgets and want attendees [S, hospitality research].
- Free listing keeps the hub complete: we list every real event whether or not it pays.
- File 03 uses an average of **KES 7,000 per paid listing** (mix of featured events and expo packages) [A].

## 4. Corporate and teams

| | **Corporate outing** | **Teams account** |
| --- | --- | --- |
| Price | **8% of the event bill, paid by the venue** (average bill KES 120,000 → KES 9,600) | **KES 5,000 ($39) a month** per company |
| What the company gets | We plan and book the team dinner, office party or offsite: shortlist, group vote, booking, deposit, invoice | Team plans with a budget per head, approval by a manager, one monthly invoice, group perks at partner venues, attendance list |
| Starts | Month 6 (Jun 2027) | 2028 |

**Reasoning.** Companies spend more per head and book ahead; venues already pay event agents a commission [A: typical agent commission assumed about 10%]. Teams accounts are upside, not modelled in file 03.

## 5. Link-out and transaction fees (no tier needed)

| Stream | Price | Mark |
| --- | --- | --- |
| Hotel and staycation affiliate (Booking.com, Expedia, direct hotel deals) | about 4% of booking value | [A]; Booking.com via CJ reported about 4%, unverified [S, hospitality research] |
| Experience affiliate (GetYourGuide, Viator style) | about 8% | [A]; reported about 8%, some say 5–7% [S, hospitality research] |
| Ticket affiliate (direct deals with Kenyan sellers; programmes abroad) | about 2.5% of face value | [A]; 1–8% abroad; no public Kenyan programmes [S, hub research] |
| Table-booking affiliate | about KES 40 ($0.31) per seated booking | [A] |
| Ride-hailing referrals | per partner deal | [A] |
| Promoted placements (venues, hotels, organisers) | KES 15 ($0.12) per tap or KES 1,500 ($11.60) per day per area slot | [A] |

## 6. What we will test first

| Question | How | When |
| --- | --- | --- |
| Will venues pay KES 100 per seated booking? | Ask the first 50 WhatsApp-booking venues at month 6, before fees start | Jun 2027 |
| Will 15+ venues pay KES 2,500 for Pro? | Founding offer to the venues sending us the most bookings | Jul 2027 |
| Do organisers pay KES 3,000 for featured events? | Offer to 20 promoters and 5 expo organisers | May 2027 |
| Will users pay KES 299 for Plus? | A "join the waitlist" button with the price shown, then a small paid test | early 2028 |
