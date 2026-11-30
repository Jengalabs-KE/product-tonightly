# 10. Venue side

## Phasing (founder decisions 29 Nov 2026 and #37, 30 Nov 2026)

**Venues pay Plansy nothing.** Founder decision #37: no venue fees, tiers, deal or deposit fees for now ("that will be very diffcult to manage and hasnt worked in kenya"). Claiming the page and fixing it stay free for every venue.

| Phase | What venues get | Price |
| --- | --- | --- |
| **MVP** | **No venue app.** The concierge books by WhatsApp message and the venue simply replies yes, no or another time. A **light venue page inside the web app** (K0) to claim the listing, fix hours, menu, photos and allergy info, and see the bookings that came from Plansy. | Free |
| **V1** (months 3–6) | Deposits by M-Pesa straight to the venue's own till, for the guests who book through Plansy (K10). | Free (no Plansy fee) |
| **V2** (months 6–12) | Promoted placement (K14), only if the venue chooses to buy it, prepaid and self-serve. | By choice |
| **Parked** | The full venue dashboard and the venue AI agent below. They were planned as the paid Pro and Premium products. | Parked with the venue fees |

The free page exists so data stays fresh and venues have a reason to claim. Whether any part of the parked dashboard is built later, free, to win more bookings is open for the founder.

## MVP: the light venue page (K0)

### Claim a listing (K1)
1. The venue owner finds the place on the web app ("Is this your venue? Claim it free") or follows a link we send ("You're on Plansy").
2. Verify by one of:
   - a one-time code sent to the phone or WhatsApp number on the listing;
   - a link from the venue's official Instagram bio or website;
   - documents (business permit or liquor licence) checked by the ops team.
3. Accept the venue terms: **ads and payments never change reviews**; no paying or rewarding guests for reviews; listing data must be true.
4. The listing gets the **Claimed** badge (C12).
5. Claiming also asks: "May Plansy send booking requests to this WhatsApp number?" A yes is the opt-in the booking agent needs (`07`).

### Fix the listing (K2, K3)
- Hours (including special hours and temporary closures), phone and WhatsApp, booking method (WhatsApp request, call, walk-in, partner system), price band, description, photos (upload), tags, parking and security notes.
- **Menu:** upload photos or a PDF, or paste a link. The AI extracts dishes and prices; the venue checks them.
- **Allergy info:** for each dish, the venue confirms allergens and diet labels (vegetarian, vegan, halal, Jain). Only venue-confirmed allergens are shown as facts; anything else is "not confirmed".
- Every edit publishes at once, is logged and resets the freshness date.

### See bookings from Plansy
- A read-only list of booking requests sent to the venue, with status (pending, confirmed, declined), party size and time, so staff can see what came from us.
- At MVP, staff reply on WhatsApp as they do today. No app to install.

### Reply to reviews (K8)
One public reply per review (`06`).

### Takedown and correction
"This isn't my venue", "remove this event", "stop reading my page": handled within 24 hours (`16`).

## Parked: the full venue dashboard (was V1, paid)

Parked with the venue fees (founder decision #37). Kept as a design record. Deposits (K10) still come in V1 as a free guest feature: money goes to the venue's own till and Plansy takes no fee.

Web, phone-friendly, tablet-first at the host stand.

| Module | What it does | Origin |
| --- | --- | --- |
| Bookings inbox (K4) | All requests in one list, linked to the venue's WhatsApp Business number through the official platform: accept, decline, offer another time, note, mark arrived or no-show. Auto-confirm rules (for example parties under 6 before 7pm). | RS-23 |
| Waitlist (K5) | ETA reuse: guests join by QR at the door or from the app, choose party size, see the quoted wait, get a message 5–10 minutes before their table is ready, and have a link to check their place. Staff see a floor map with table states (vacant, seated, ordered, bill), as in the 2021 ETA design, and get suggested tables for waiting parties. Wait quotes start from staff estimates and learn from seating times (`18`). | ETA |
| Deposits and no-show protection (K10) | Deposit rules by party size and day; guests pay by M-Pesa to the venue's own till through a licensed partner; refund rules shown up front. | RS-9 |
| Deals (K6) | Happy hours, group deals for quiet nights, set menus for big groups; shown as offers in feeds and group suggestions, always labelled. | RS-21 |
| Insights (K7) | Views, saves, appearances in group plans, wins and losses in group votes (and the top reasons), bookings and no-shows, review trends and common words, demand in the area (anonymous, `18`). Self-serve, replacing the 2020 consultancy idea. | R20 (changed) |
| Review replies with drafts | AI drafts a reply; staff edit and post. | New |
| Staff accounts (K12) | Owner, manager, host roles. | New |
| Credential mark (C13) and Night Safe (C14) | Checklists to earn the badges. | R20 |

## V2

The venue AI agent was the main part of the paid Premium tier and is parked with it (founder decision #37). Promoted placement (K14) stays in V2 (founder decision #20). Polls, venue stories and partner integrations stay as planned, free for venues.

| Module | What it does |
| --- | --- |
| Venue AI agent (K9, I7) (parked) | Answers the venue's WhatsApp booking messages and questions from the venue's own data; puts bookings in the inbox; hands over to staff when unsure (`07`). |
| Promoted placement (K14) | Fixed-price (per day per area slot, or per tap; no bidding; prices in `docs/business/06`), clearly labelled "Promoted" slots in feeds. Never in reviews, ratings, group scoring, Trending or collections. |
| Polls and Q&A (K11) | Ask regulars about a new menu; answer common questions. |
| Venue stories (C15) | One post a day: dish stories, chef notes, ingredient origins. |
| Partner integrations (F1) | Eat App and other reservation systems, POS for table states. |

## Pricing

Venues pay nothing (founder decision #37, 30 Nov 2026). The venue tiers once proposed here (KES 100 per seated booking, Pro KES 2,500 a month, Premium KES 7,500 a month, KES 50 per redeemed deal, 3% deposit fee, a founding offer) are parked in `docs/business/06-tiers-and-pricing.md`, section 7, "Venue income: later, if ever". The only paid product a venue can choose is promoted placement from V2 (prices in `docs/business/06`, section 5).

## Venue onboarding plan

Numbers follow the launch playbook (`docs/business/04-go-to-market-nairobi.md`).
- Before launch (Feb 2027): verify the top 300 venues by week 4 (500 by week 12); message them "You're on Plansy, claim it free"; 100 claims and 60 venues on WhatsApp booking by the end of week 4.
- Beta and first weeks: test-book each venue; measure reply time and confirmation rate; 150 venues on WhatsApp booking by week 12.
- V1 (Jul 2027): offer free M-Pesa deposits to the venues that get the most group bookings from us. No fees.
- A part-time venue partnerships person signs venues for WhatsApp booking (free for them) and also covers hotels and promoters.

## Rules for venues

- No reviews of your own venue or close competitors by owners or staff.
- No offers in return for reviews or star levels.
- True data only; repeated false data (fake hours, fake deals) removes the Claimed badge.
- Guests' personal data from bookings is used only for that booking and deleted on the venue side after 90 days unless the guest opts in to the venue's list.
