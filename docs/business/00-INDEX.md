# Plansy business plan: index

Written 29 Nov 2026. Working name: Plansy. Launch city: Nairobi.

Plansy is one hub for everything on tonight in a city, kept fresh every day by AI agents and a small verification team: restaurants, bars, events, parties, new openings, hospitality and business events. Friends decide together, see where their friends go, and an AI concierge books the table or links out to tickets, and runs the night: reminders, M-Pesa deposits and bill split, the ride home, the review afterwards.

The founder is building it for fun and to see what happens. So this plan is lean and honest: get a working app and real users cheaply first, then earn money from venues, then scale.

## Files

| File | What it holds |
| --- | --- |
| [01-business-plan.md](01-business-plan.md) | The full plan: the always-fresh hub, problem, solution, market, competitors and moats, model and tiers, go-to-market, operations, team, 12-month milestones, risks |
| [02-unit-economics-and-costs.md](02-unit-economics-and-costs.md) | Running cost per 1,000 monthly users, the hub's cost per city (AI extraction and the verification team), cost guardrails, break-even venue count, with formulas |
| [03-financial-projection.md](03-financial-projection.md) | Three cases (fun project, steady, breakout): 2027 month by month, 2028 and 2029 yearly, sensitivity |
| [04-go-to-market-nairobi.md](04-go-to-market-nairobi.md) | The Nairobi launch playbook, week by week for 12 weeks |
| [05-pitch-narrative.md](05-pitch-narrative.md) | The story for a 12-slide deck, one paragraph and one key number per slide |
| [06-tiers-and-pricing.md](06-tiers-and-pricing.md) | User tiers (Free, Plus, Plus Group), venue tiers (Free claim, Pro, Premium), events organiser, corporate and teams: prices in KES and USD, what each includes, why |
| [07-defensibility.md](07-defensibility.md) | Why this is not just "an app an AI can copy": each moat rated strong or weak, time to build, what Google, Meta or a local rival could still do |
| [08-business-model.md](08-business-model.md) | The current business model (8 Dec 2026): who pays and from when, prices in KES, unit economics on free AI hosts and free data, break-even, a three-year view with a venue-income scenario, and the free and paid tiers decision row for Nilay. Replaces conflicting figures in 01 to 06 |

## How numbers are marked

- **[S]** sourced: a link and the date it was read. Most sources come from `knowledge/research/2026-11-29-market-data-booking-research.md` and `knowledge/research/2026-11-29-review-data-vendors.md` (both read 29 Nov 2026). Many of those are secondary sources (vendor blogs, news); the research file says which.
- **[A]** assumed: our own estimate, to be tested. Every [A] number is a guess until a pilot or survey replaces it.
- **[C]** calculated from [S] and [A] numbers in the same file, with the formula shown.

Exchange rate used everywhere: **KES 129 = USD 1 [A]** (rounded; check the Central Bank of Kenya rate before using any figure externally).

## Headline numbers (steady case, from file 03)

| | 2027 | 2029 |
| --- | --- | --- |
| Monthly users at year end | 30,000 | 400,000 |
| Paying venues at year end | 140 | 1,800 |
| Revenue | KES 5.0M (about $38,500) | KES 227.6M (about $1.76M) |
| Net result | KES -6.8M (about -$53,000) | KES +86.3M (about +$669,000) |

Deepest cash point: about KES 8.5M ($66,000) before the first profitable month (May 2028); about KES 13M ($100,000) with a buffer. All [C] from [A] drivers.

**Revenue model in one line:** free for users; we earn from link-outs (hotel, experience, ticket and booking affiliates, ride referrals), clearly marked promoted placements, event organiser listings and corporate outings, and from July 2027 venue plans plus per-booking and deposit fees, with paid user tiers from 2028.

## Fixes to the old Respia plan (2020–21)

The old plan (`knowledge/respia-2020/B-business-record.md`) had these problems. This plan fixes them:

1. **Paid reviewers vs fake reviews.** Old: pay people per review. New: no cash for reviews, ever. Rewards are badges and perks only.
2. **"Fair platform" vs pay-to-win ads.** Old: token prices that rise with buying. New: promoted cards are always labelled, capped, and never change ratings, reviews or the organic order.
3. **US market and mixed figures.** Old: $899B vs $228.8B, two Yelp revenue figures. New: Nairobi built bottom-up, every assumption stated.
4. **Too many products.** Old: consultancy, POS, ads, car-pool, profit share. New: one consumer app; venues get a free claim page at launch and a paid dashboard from July 2027. No consultancy.
5. **Blank financials.** New: three cases with costs, revenue and cash.

## Founder decisions recorded here (29 Nov 2026)

- The hub is filled from three kinds of source: (1) a paid third-party data vendor (Apify-type) for Google Maps places, ratings and reviews, bought at the founder's own risk; (2) logged-out reading of public pages (Instagram and Facebook business pages, event pages, ticket sites, venue websites); (3) lawful sources (Overture Maps, OpenStreetMap, venue claims, partner feeds, our own reviews). We never build a scraper that gets around bot protection, captchas, logins or rate limits, and never collect logged in. This matches hard rule 1 in the repo rules file (`CLAUDE.md`) and `docs/product/08-places-data-plan.md`; the risks and limits are in file 01, section 12.
- No venue app at launch: venues are booked by WhatsApp and get a light web page to claim listings. The paid venue dashboard comes in V1 (July 2027) and V2 (December 2027).
