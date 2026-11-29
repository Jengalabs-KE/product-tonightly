# 01. Vision and goals

Date: 29 Nov 2026. Status: draft for the founder's review.

## The two promises (the centre of the product)

**1. Everything on tonight, in one place, always fresh.**
Tonightly is the one hub for what is on: every restaurant, bar, café, club, event, night out and party in the city, kept up to date by itself. AI discovery agents keep finding new venues and events from Google Maps data bought from a paid third-party vendor, public Instagram and Facebook pages read logged out, venue websites, event pages, ticketing sites and open data (`08`, `16`). An AI check plus a small human team verify each one before it goes live. The app shows the facts, credits the source, and links people to the original ticket or venue page. At first we sell no tickets; we link out, with affiliate links where they exist. Spec: `16-discovery-and-freshness-agents.md`.

**2. Ask for anything, and the agent finds it.**
Type or send a voice note: "Afrobeats party this Saturday", "best biryani near Parklands", "a venue for a 30th for 25 people with a DJ", "events in Kenya over Christmas". The finder agent searches our database first, then the live web and public social media pages, and returns verified options with links and a Book or Get tickets button. Every new place or event it finds goes into the verification queue, so the database grows with every search. It works in the app and web; on a Tonightly WhatsApp number it is a narrow plans-and-bookings service that also takes forwarded posters (Meta's terms bar open AI assistants there). We never read private WhatsApp groups, and read WhatsApp Channels only through an official route or a partnership (`17`). Spec: `17-ask-anything-finder.md`.

**Why it gets better every day: the data flywheel.** Everything the agents find and everything people search, save, vote, book and review lands in a warehouse we own, trains our taste and ranking models, steers what the agents look for next, and drives alerts that bring people back ("a new rooftop opened near you", "3 ideas for Saturday"). Spec: `18-data-flywheel-and-warehouse.md`.

It covers the whole of going out, not only nightlife: food, drinks, nightlife, events, hospitality, business events, family, culture, wellness and getaways (taxonomy in `03`, section P).

On top of the two promises sits the reason groups stay: **deciding together** (fair suggest-and-vote, `04`), the **concierge that books and runs the night** (`07`), and **friends' reviews you can trust** (`06`).

## The problem

Every week, millions of friend groups ask the same question: "What are we doing tonight?"

The answer takes too long and goes badly:

- **The group stalls.** A WhatsApp thread fills with "anything is fine" and "you choose". Nobody wants to pick, because the person who picks is blamed if the night is bad. The 2020 Respia spec named this directly: the stress and the *unfairness* of deciding as a group.
- **Information is scattered.** Ratings are on Google, menus on Instagram, events on a promoter's story, bookings on a phone call. Nobody has the full picture.
- **Reviews are hard to trust.** Fake and paid reviews are common. Platforms like Yelp have been accused of letting advertising shape which reviews are shown. Ratings from strangers mean less than one word from a friend.
- **Booking is manual.** In Nairobi most venues take bookings by phone or WhatsApp. Someone has to call, wait, chase, and then tell everyone.
- **The night itself is messy.** Who is coming, who is late, how to split the bill, how everyone gets home.
- **Allergies, diets and faith rules are an afterthought.** In a mixed city like Nairobi (halal, Jain, Hindu vegetarian, vegan, no alcohol) one person's needs can rule out half the list, and apps rarely know.

## Who it is for

First: friend groups of 2 to 12 people in Nairobi, aged about 20 to 40, who go out at least twice a month. Then couples, office teams, birthday organisers, visitors to the city, and the venues and promoters who want them. Full personas are in `02-users-and-jobs.md`.

## The promise

**Tonightly knows everything on tonight, finds anything you ask for, gets your group from "what are we doing?" to a booked plan in minutes, fairly, and runs the night for you.**

In practice (the group loop):

1. Start a plan, share one link on WhatsApp. Friends join without installing anything.
2. Everyone says when they are free, what they feel like and their budget (privately).
3. The concierge suggests places that fit the whole group. Friends add their own picks, then vote or swipe.
4. At the deadline the plan locks. The best fair choice wins.
5. The concierge books the table or the tickets, and tells everyone.
6. On the night: reminders, directions, "running late", bill split by M-Pesa or card, a safe ride home.
7. After: a quick review (a voice note is enough), and the night joins the group's memory.

## What "winning" looks like

| Horizon | Winning means |
| --- | --- |
| 3 months after launch | 95% of venues and 90% of public events on tonight in central Nairobi are in the app (checked against a weekly hand sample), with listings no older than 7 days; 60% of "ask anything" requests get at least one good answer; 1,000 groups have made a plan; 40% of plans end with a confirmed booking or a "we went" check-in; 100 claimed venues. |
| 12 months | Tonightly is the default answer in a Nairobi friend group's WhatsApp ("just make a Tonightly"). Steady case in the business plan (`docs/business/03`): 30,000 monthly active users and 140 paying venues by Dec 2027, 120,000 and 600 by Dec 2028 (launch is April 2027), and a second city (Mombasa first) from Dec 2027. |
| 3 years | The going-out app for groups in African cities and a credible player worldwide; a review base that people trust more than anonymous star ratings. |

The north star metric is **nights out planned and confirmed through Tonightly per month**. See `13-metrics.md`.

## Principles

0. **Fresh and complete beats pretty and stale.** If it is on tonight, it should be in Tonightly, with a date that says when we last checked it. Every listing credits and links to its source; any venue, promoter or creator can ask us to remove their content and we do it within 24 hours.
1. **The group is the unit.** Every screen asks "does this help the group decide and enjoy the night?" Solo search exists, but the group is the reason to come.
2. **Fair by design.** No one person carries the blame. Suggestions and votes are anonymous by default. The scoring rule is public and simple. Nobody's needs are quietly outvoted (allergies, diet, faith and budget are hard limits, not votes).
3. **Ads never change reviews.** From the 2020 Yelp critique: "advertising and reviews ... are 2 independent variables." Paying us never hides a review, moves a review, changes a rating or removes a bad review. Promoted places are always labelled. This is written into the venue terms.
4. **Friends first, then trusted strangers.** A friend's visit beats a stranger's five stars. Trust is earned (verified visits, history), not bought.
5. **The AI does the work; the user keeps control.** The concierge suggests, drafts, chases and books. It never books, pays or messages a venue on the user's behalf without the user's tap.
6. **Honest data.** Every fact shows where it came from and how fresh it is. Third-party ratings and reviews are always labelled with their source and never blended into our own score. We never build our own scraper that gets around a site's bot protection, and never read private groups or logged-in pages. Bought data from third-party vendors is the founder's decision at his own risk (see `08`); the long-term asset is our own reviews and venue-claimed data.
7. **WhatsApp-native and low-data.** Kenya runs on WhatsApp and M-Pesa, often on low-end Android and patchy data. The app must work there first.
8. **Fun, not homework.** Reviewing should feel like telling a friend about your night. Deciding should feel like a game, not a form.
9. **Built for the world.** Nairobi first, but currency, language, payments, place data and booking routes are all pluggable from day one.
10. **Privacy by default.** Contacts and location only with clear consent at the moment of use. Private parties stay private.

## What changed since 2020, and why now

Respia (2020–21) had the right thesis: group decisions plus credible reviews. It stalled on things that are now much easier.

| In 2020 | In 2026 |
| --- | --- |
| Building a recommendation engine and a booking back office needed a large team. | Large language models and agents can read menus, write review drafts, run a booking conversation on WhatsApp and plan a night. A small team can ship it. |
| Reviewing was boring and hard ("users have to introspect"). | A 20-second voice note becomes a clean review in English, Swahili or Sheng. |
| Restaurant data had to come from each restaurant. | Open global place data (Overture Maps, OpenStreetMap) is free; Google Places can be shown live by place ID; AI can extract menus and hours from venues' own websites. |
| Booking needed an API from each restaurant. | Booking agents can send a structured WhatsApp request or place a call, and confirm back to the group. |
| Payments were card-first (US launch plan). | Kenya: M-Pesa STK Push lets every friend pay their own share from their phone. |
| US market, crowded with Yelp and OpenTable. | Nairobi: no one owns the group decision and booking loop. EatOut is a guide; delivery apps own ordering in, not going out. |
| COVID made safety a key concern. | Safety is still a concern at night, now about getting home, security and venue conduct. The 2020 safety emblem becomes a "Night Safe" mark. |

**Why now:** the big platforms (Google Ask Maps, ChatGPT with OpenTable and Yelp) added AI booking in 2025–26, mainly in the US and Europe, and none of them are group-first. Their AI layer is not a moat for them or for us. Ours is the group loop, the friend graph, local supply (WhatsApp-only venues), M-Pesa, and trust. That window is open in Nairobi now and will not stay open for long.

## What we reuse from Respia

The old team's work is credited throughout these docs as "Respia 2020". We keep:

- The group flow: occasion and time, "works for me / different time / can't make it", suggestion limits, voting in parallel, reminders, the decision screen, booking or a waitlist fallback.
- Allergy and preference onboarding with animated pictures.
- The tag vocabulary, tags as filters, multi-criteria rating, quick reviews, long-review templates.
- Preference bubbles for feed ranking.
- The credential mark for venues that share menu and allergy data.
- Right Now mode, the time-range slider, the always-available "can't make it", the web link for people without the app.
- Comment rules (only the author replies), reactions, story reels.
- The ETA waitlist as the fallback when a place takes no bookings.

We drop or change:

- **Paying reviewers per review or per impression** (Respia business plan). It rewards fake reviews, which is the problem we exist to fix. Rewards are perks and status, never cash per review.
- **Token-priced ads that rise with spend.** Replaced by flat, labelled promotion that never touches reviews.
- **Restaurant consultancy as a service.** Replaced by self-serve venue analytics.
- **A 3–5 second splash on every launch.** Too slow on low-end phones. A short brand moment on first open only.
