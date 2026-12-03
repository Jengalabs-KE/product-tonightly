# 05. Feeds and ranking

Builds on the Respia 2020 personal feed and restaurant feed (`App_Specs_` items 7 and 8), the preference-bubble note (`User_Preference_Bubbles`), the circles whiteboard (1730), the CaaS board (1747), and the research ideas RS-16, 17, 31.

## The feeds

| Feed | Where | What it shows | Priority |
| --- | --- | --- | --- |
| Friends | Home, tab 1 | Visits, reviews, saves, public plans and lists from people you follow. | MVP |
| For You | Home, tab 2 | Places, events, reviews and lists picked for your taste and context. | MVP |
| Nearby | Explore | Places and reviews around you, sorted by fit and distance. | MVP |
| Trending | Explore | Places and events rising this week in your city. | MVP |
| Occasion collections | Explore | "Places for Good Dates", "Big group friendly", "Sunday brunch", "Late night eats", "Rooftops", "Live music". | MVP |
| Right Now | Home shortcut | Open now, walk-in friendly, reachable soon, with space or queue signals. | MVP |
| Events tonight | Home shortcut and Explore | Every event on tonight and this weekend, found by the discovery agents (`16`), each linking to its ticket or source page. | MVP |
| New this week | Explore and a badge on cards | Newly opened venues, new menus, chef moves, and events added in the last 7 days (confidence 0.8 and above). | MVP |
| Opening soon | Explore | Dated future openings, human-checked, with "Notify me". | MVP |
| This weekend | Home and Explore | Events, brunches, parties and short getaway deals for Friday to Sunday. | MVP |
| Business this month | Explore (and Home for business personas) | Conferences, expos, networking and meetups, tagged by sector. | MVP |
| Deals and staycations | Explore | Time-limited hotel and venue offers, soonest-expiring first. | MVP |
| Last chance | Explore | Offers ending soon, last nights of a run, venues closing (verified). | V1 |
| Creators' lists | Explore | Followable lists from creators and users. | MVP (seeded) |
| Group memory | Groups tab | Your crews' past nights, favourites, and "try next". | V1 |
| Story reels | Explore | Short video and photo reels. | V2 |

The 2020 order rule stays: the backend decides what goes in each feed and in what order.

## Shared ranking inputs

| Signal | What it is | Source |
| --- | --- | --- |
| Taste match | How well the item fits the user's taste profile (cuisine, vibe, venue type, music, price). | Onboarding, history (A6, A9) |
| Social closeness | How close the user is to the author or the people who engaged: mutual follow, went out together, follows. | Follows, plans |
| Bubble relay | A preference-bubble link (below). | Interactions |
| Context | Time of day, day of week, current location, active plan, weather. | Device (with consent), plan |
| Hard limits | Allergies, diet, faith, age. Items that break them are hidden or flagged. | Profile |
| Quality | Trust-weighted rating, review quality, verified visits. | Reviews |
| Freshness | How new the item is; how fresh the place data is. | Timestamps, data plan |
| Momentum | Growth in saves, plans, visits and reviews this week compared with the usual. | Events |
| Buzz (shown, not ranked in v1) | Mentions this week across lawful outside sources and Plansy (`19`). A label only; weight 0 in every feed until an A/B test says otherwise. | `ranking.buzz` |
| Distance and travel | Minutes to get there at this time. | Maps |
| Bookability | Can the group book it tonight? | Booking routes |
| Novelty | New to the user, not seen recently. | Impressions |
| Negative feedback | "Not for me", hides, mutes. | User actions |

## Preference bubbles (the 2020 idea, made concrete)

The 2020 note: users sit in "bubbles" of shared preference or follows. A review becomes meaningful to user A when someone in A's bubble (B) reacted well to it, even if the author (D) is outside A's bubble. Example from the note: A wants "good for dates"; B liked D's date-night review; A sees "B liked D's review of this place".

How we build it:
1. **Bubble = a set of people with similar taste vectors** (for example top 50 nearest neighbours in the same city), plus everyone the user follows or has gone out with.
2. **Relay:** a review by D reaches A when someone in A's bubble reacted to it with a positive reaction, saved the place after it, or went there after it, *and* the review's tags match what A is looking for (the "preference constraint": the occasion, the active plan, or a search).
3. **Display:** "Brian found this place through Achieng's review" or "2 people with your taste liked this". Names are shown only where the people allow it (privacy setting L2).
4. **Contradiction in the 2020 note:** one line says reviews "are not exposed to people sharing the same preference", which conflicts with the rest. We read it as a typo and use the bubble model above (see `15-open-questions.md`, Q14).

## Ranking per feed

Each feed score is a weighted sum of normalised signals (0 to 1), then multiplied by filters. Weights are configuration and are tuned with tests.

### Friends feed
```
score = 0.40 × social_closeness + 0.20 × freshness + 0.15 × taste_match
      + 0.15 × quality + 0.10 × engagement_from_friends
```
- Mostly recent first: items older than 14 days drop off unless friends keep engaging.
- One author can fill at most 3 of every 10 cards.
- Private plans never appear. Public "we went" posts appear only if every tagged person allowed it.

### For You
```
score = 0.30 × taste_match + 0.20 × bubble_relay + 0.15 × context
      + 0.15 × quality + 0.10 × novelty + 0.10 × momentum
```
- Mix rule: in every 10 cards, at least 2 new-to-you places, at most 2 events, at most 1 list, at most 1 promoted card (V2, labelled).
- Respects hard limits always.

### Nearby
```
score = 0.35 × distance_score + 0.25 × taste_match + 0.20 × quality
      + 0.10 × open_now + 0.10 × freshness_of_data
```

### Trending
```
momentum = (this_week_actions − expected_actions) / sqrt(expected_actions + 10)
```
Actions are weighted: plan win 5, booking 4, verified review 3, save 2, page view 0.2. Only actions from users with a normal trust score count. A place needs actions from at least 15 different users to trend. Show the words people use most this week (the 2020 "trending with keywords" idea, V1).

### Buzz label (not a feed)
The social buzz label (H15, full spec in `19`) is a separate score from Trending. Trending asks "is this rising on Plansy?"; buzz asks "is this talked about this week, here and outside?" Buzz counts mentions from lawful outside sources (Instagram Business Discovery once approved, connected venue accounts, ticket pages, press, forwarded posters) and Plansy's own saves, Takes, shares and searches. It shows on cards as "120+ mentions this week · Instagram, Plansy", "Selling fast · Mookh" or "Saved by 40+ people on Plansy this week", and shows nothing when data is thin. In v1 it does not change any feed order (`ranking.buzz.feed_weight` is 0), never changes a rating and never enters group scoring. The label, the detail line and the "Where this buzz comes from" sheet are built in both UI kits. The labels are rebuilt every hour by the warehouse worker (`19`, step 3).

### Occasion collections
- Places tagged for the occasion by reviewers (tags such as "Good for dates", "With friends", "Course meal").
- Ranked by: 0.4 × tag strength (share of reviews using the tag, with a minimum count) + 0.3 × quality + 0.2 × taste_match + 0.1 × momentum.
- Each card shows one short review quote that uses the tag, as in the 2020 "Places for Good Dates" example.
- MVP: 12 collections curated by the team with data support; V1: generated automatically per city.

### Right Now
- Filter: open for at least the next 90 minutes; walk-in friendly or bookable within the hour; travel under 30 minutes (user can change).
- Score: 0.35 × space_now (queue estimate, venue "space now" flag, busy signal) + 0.25 × travel + 0.25 × taste_match + 0.15 × quality.
- Where we do not know space, say so ("No live info, usually easy on weekdays").

### Events tonight
- Coverage first: the goal is that every public event on tonight in the city is here (`16`). Ranking decides order, never whether an event exists in the list.
- Filter: starts tonight or this weekend; status not cancelled; sold-out events shown last with "Sold out (checked 2h ago)"; age gate; verified (published by the queue in `16`).
- Score: 0.30 × taste_match (genre, artists, venue) + 0.25 × social (friends going or interested) + 0.20 × travel + 0.15 × momentum + 0.10 × price fit.

- Low-confidence or stale events (source not re-checked in 48 hours for an event in the next 3 days) drop down and show "Not re-checked yet".

### New this week
- Filter: first seen, opened or reopened in the last 7 days, and verified.
- Score: 0.35 × taste_match + 0.25 × confidence (from `16`) + 0.20 × momentum + 0.20 × travel.
- Each card says how we found it ("New on Instagram 2 days ago, confirmed by our team").

### Opening soon, This weekend, Business this month, Deals and staycations
- **Opening soon:** only human-checked items; ordered by opening date, then taste match; each card shows the source and "date may change".
- **This weekend:** same scoring as Events tonight, over Friday 5pm to Sunday night, mixing categories by the user's interest weights (P2).
- **Business this month:** score = 0.35 × sector and interest match + 0.25 × organiser reliability + 0.20 × date proximity + 0.20 × travel. Paid registration events from unknown organisers are shown only after a human check.
- **Deals and staycations:** soonest expiry first among deals that fit budget and interests; affiliate links never change order.

### Personalisation by interest
Each user has weights over the 10 categories (`03`, section P), set by the 3-tap persona start (P1) and learned from saves, clicks, plans and calendar adds. Feeds that mix categories (For You, This weekend) allocate cards in proportion to these weights, with at least 1 in 10 cards from outside the user's top 3 categories so tastes can grow.

### Creators' lists
- Score: 0.35 × list quality (saves per view, places' quality) + 0.30 × taste_match + 0.20 × social + 0.15 × freshness (list updated in last 60 days).
- Lists must have at least 5 places with a note on each.

### Group memory (V1)
- Per group: past plans newest first, the group's top places by its own ratings, and "try next" (places close in taste to the group's favourites that the group has not been to).

## Cold start

| Who is new | What we do |
| --- | --- |
| A new user | Onboarding picks (A4–A7) give the first taste vector. Show curated collections and city-wide quality first. Ask to follow 5 creators or friends. After 3 actions, For You starts to personalise. |
| A new user with no friends on the app | Friends feed shows "People with your taste" (creators and trusted local reviewers) until they follow someone, and a prompt to start a plan (the fastest way to bring friends in). |
| A new place | Gets a "New" tag and a fair share of impressions in For You and Nearby for 30 days (exploration slots: 1 in 10 cards), with quality from the city average. |
| A new city | Team-curated collections, invited creators, claimed venues, open place data and live Google ratings (`08`) carry the first months. |
| A new group | Merged taste of members; if all are new, the occasion collection for that occasion. |

## Anti-gaming

| Risk | Defence |
| --- | --- |
| Fake reviews and ratings to push a place | Trust score weighting; verified visits weigh 3× unverified; new accounts weigh little for 30 days; patterns (many reviews from one device or area cluster, bursts after a promotion) cut weight and go to review. |
| Venues paying for placement | Promotion only in labelled slots (V2), never in reviews, ratings, group scoring, Trending or collections. |
| Engagement farming (reaction rings) | Reactions from the same small cluster count once; reactions from low-trust accounts count little. |
| Trending manipulation | Minimum distinct users; trust filter; momentum capped per day; manual review when a place jumps 10× in a day. |
| Buzz manipulation (bought likes, self-posts, paid influencers, one loud source) | Self-posts and paid partnerships weigh 0.2 and are never counted; bot patterns dropped and a 30% suspect share holds the item; per-source caps; two independent sources needed; a 10× day is held for a person; paying Plansy buys nothing (`19`). |
| Creators taking money for lists | Paid placements must be disclosed with a "Paid partnership" label; undisclosed paid lists lead to removal. |
| Group-score gaming (all-Love from fake members) | Only members who joined via the link with a verified phone count; plans with many brand-new accounts are flagged; one Love per member. |
| Bots | Phone verification; rate limits on posts, follows and reactions; device checks. |

## Fairness to small venues

The 2020 team wanted small and local places to be heard without needing many reviews. So:
- Quality uses a shrunk average, so a new place with three great reviews is not buried by a famous place, nor pushed above it unfairly.
- Exploration slots for new places.
- No feed lets money buy a review position.
