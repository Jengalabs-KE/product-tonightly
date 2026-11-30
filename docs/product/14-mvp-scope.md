# 14. MVP scope

A fun, working MVP in Nairobi. The founder's brief: build it for fun and see what happens, on iOS, Android and web. The MVP must prove the two promises (always fresh, finds anything) and the group loop, with the fewest moving parts.

## The MVP in three lines

1. **Everything on in Nairobi, always fresh:** food, drinks, nightlife and events, plus food openings, 20–30 partner hotels (brunch, day passes, staycations) and a curated business feed, kept fresh by discovery agents and a human check, each listing linking to its ticket or venue page.
2. **Ask for anything:** an Ask bar (text or voice) that searches our database and the live web and answers with verified cards; a narrow Plansy WhatsApp number for plans, votes, reminders and forwarded posters.
3. **Decide and go together:** a WhatsApp-shareable group plan that works without install (suggest, vote or swipe, fair auto-lock), a concierge that books by WhatsApp message to opted-in venues, and the night handled (reminders, directions, ride home, bill split calculator, voice-note review).

## In the MVP

| Area | In | Features |
| --- | --- | --- |
| Platforms | iOS, Android, web (consumer); light venue page in the web app; admin console | N1, N2, N4, M1 |
| Onboarding | Phone sign-in, guest browsing, 3-tap persona start, allergies, diet and faith, taste picks, consents in context | A1–A7, P1, L1 |
| Hub | Discovery agents (Tier A–B sources, vendor Google Maps data, curated social accounts), extraction, de-dup, confidence, human queue, cancelled/sold-out checks, credit and link back, 24-hour takedowns, new-venue detection, recurring events table, poster to event | O1–O8, O12, O15–O21 |
| Categories at launch | Food, Drinks, Nightlife, Events; Hospitality via partner hotels; Business (curated) | P |
| Finder | Ask bar levels 1 and 2 (database, Brave or Serper, Firecrawl), voice input, labels, write-back to the queue, per-user caps and budget breaker | O9, O11, `17` |
| WhatsApp | Narrow service: start a plan, vote link, reminders, booking status, forwarded posters | O10 |
| Feeds | Friends, For You (basic), Nearby, Events tonight, New this week, Opening soon, This weekend, Business this month, Deals and staycations, Right Now, 12 curated collections, seeded creators' lists | H1–H8, `05` |
| Search | Search, quick chips, filters, tags, map | B1–B7, B9, B12 |
| Place and event pages | Core info, ratings by source, freshness line, menu (where available), my-allergy flags, booking options, report a problem | C1–C3, C5, C6, C8–C12, C16, C17 |
| Group decision | The full flow in `04`: invites with WhatsApp link and no install, occasion and time slider, private budget, suggestion limits, concierge picks, vote and swipe, anonymous, deadline and auto-lock, scoring with travel fairness (distance-based), decided screen, re-plan | D1–D17, D19, D21, D22 |
| Booking | WhatsApp request to opted-in venues, wa.me "message the venue" fallback, call yourself, walk-in guidance, human concierge for big groups, ticket link-out with affiliate tags | F2, F3, F5, F7, F8, F9, O14 |
| The night | Plan card, reminders and calendar, share my plan, ride link and home-safe check, bill split calculator (pay the organiser), offline plan card, review nudge | E1, E2, E4, E5, E6 (basic), E9, E12 |
| Reviews | Quick review, multi-criteria, custom tags, voice-note review, photos, verified by booking or location, reactions, comment rules, venue replies, fake-review basics, moderation | G1–G5, G8 (partial), G9–G14, G16 |
| Parties | Basic private party page, RSVP without app, hidden address until RSVP, age gate | J4, J10 |
| Venue side | Light venue page: claim, fix hours, menu, photos, allergens, see Plansy bookings, reply to reviews, WhatsApp booking opt-in | K0–K3, K8 |
| Data and retention | Overture + OSM base, vendor bulk fill with per-market review-text switch and kill switch, Google live on tap (if Q2 says yes), warehouse with history, tracking plan, basic taste profiles, demand signals to discovery; alerts for favourite places and new openings, Thursday weekend plan, notification limits | `08`, `18`, Q1–Q6, Q8, Q10 |
| Safety and privacy | Consents, privacy settings, data rights, block and report, age gates, payment rules | L1–L4, L6, `12` |
| Ops | Admin console, agent log and pause, data quality and cost dashboards, support inbox | M1–M5 |

## Waits (V1, about months 3–6)

- Deposits by M-Pesa to the venue's own till (free for venues; no Plansy fee).
- Full venue dashboard (bookings inbox, ETA waitlist, deals, insights, staff accounts): **parked**. It was the paid venue product; venues pay nothing (founder decision #37). Whether any part is built later, free, is open.
- Partner booking APIs (Eat App if a deal is reached); AI voice calls (pilot with human backup).
- STK Push bill split and deposits to partner venues; chip-in; group tickets.
- Finder deep search (live social, level 3) and "watch this for me" alerts.
- Getaways, Family, Culture, Wellness categories; venue and organiser self-serve submission; promoter accounts.
- Learned taste profiles and preference-bubble relay; fairness memory; multi-stop nights; recurring crews; plan templates; date finder.
- Long-review templates, tagging friends and dishes, receipt verification, quick recommendations, badges, streaks.
- Swahili UI, visitor mode, accessibility filters, busy-now signals, live traffic in travel fairness.
- Full party tools (co-hosts, hidden guest of honour, plus-ones, waitlist).

## Later (V2 and beyond)

Promoted placement (founder decision #20), story reels, venue stories, own ticketing, shared rides, corporate accounts and invoicing, loyalty across venues, year in review, more cities (Mombasa and Kisumu first), profile magazine, party add-ons, demand insights for venues. The venue AI agent is parked with the venue tiers (decision #37).

## Out of scope for the MVP, on purpose

- A separate venue app.
- Selling tickets ourselves.
- Holding customer money.
- Our own Google review scraper, logged-in social collection, or reading private WhatsApp groups (never).
- Open "ask anything" on WhatsApp (not allowed by Meta's terms).
- Paying reviewers.

## Launch plan (Nairobi)

| Step | What |
| --- | --- |
| Weeks −8 to −4 | Load Overture, OSM and vendor data; verify the top venues (300 by week −4, 500 by about 3 weeks after launch, `docs/business/04` week 12); fieldwork list of top 150 venues and 50 promoters and their channels; sign 20–30 partner hotels; set up the recurring-events table and business sources. |
| Weeks −4 to 0 | Closed beta with about 300 testers (friend groups, a few offices); 60 to 100 venues on WhatsApp booking; human queue running daily. |
| Launch | Public launch in Nairobi on the weekend of Fri 2 Apr 2027 (Easter; `docs/business/04`, week 9), with creators' lists, a launch party and "You're on Plansy, claim it free" messages to every listed venue. The weeks above map to Feb–Mar 2027 in the business playbook. |

## Assumptions to test

| # | Assumption | How we test it | Pass mark |
| --- | --- | --- | --- |
| H1 | Groups will make plans in an app if the invite works in WhatsApp without install | Beta: plans created, invite open rate, web guest participation | 60% invites opened, 70% plans lock |
| H2 | Our hub can be "complete and fresh" at a cost we can carry | Weekly hand sample of tonight's true list; cost and human hours per week | 90% coverage; human hours within the plan (about 45 a week at launch, `16`) |
| H3 | People will use the Ask bar and it answers well | Answer rate, repeat use | 60% answer rate; 30% of weekly users ask weekly |
| H4 | Venues reply to structured WhatsApp booking requests quickly | Beta venues (60 or more) | 75% confirmed, median reply under 15 min |
| H5 | The fairness rules make groups happier than WhatsApp threads | Post-plan survey and group ratings | 80% say "easier than usual" |
| H6 | Voice-note reviews lift review rates | Review rate with and without voice | 2× text-only rate |
| H7 | Vendor data plus Overture/OSM covers Nairobi well enough | Spot-check 200 random venues | 90% exist and are correct |
| H8 | Venues will claim and keep data fresh for free | Claims and edits | 100 claims, 50% edit monthly |
| H9 | People click out and book through Plansy's links (venue fees are parked, decision #37, so link-outs carry the income) | Tracked link-outs and affiliate income from launch | Link-out income of at least KES 13 per monthly user a month by month 10 (`docs/business/01`, section 11) |
| H10 | Partner hotels and the business feed bring a second audience | Use by persona | 15% of weekly users open Business or Hospitality feeds |
| H11 | Discovery risk stays manageable | Blocks, letters, takedowns per month | No unresolved legal notice; takedowns all within 24 h |
| H12 | AI and data costs stay small per user | Cost dashboard | Under KES 25 (about US$0.19) per monthly active user all in; planning figure KES 18 (`docs/business/02`) |
