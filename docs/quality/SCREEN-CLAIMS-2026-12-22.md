# Screen claims: where every number and "open now" comes from

22 December 2026. Row PF20. Report only: no code was changed.

## The short answer

**207 claims checked: 82 supported, 107 unsupported, 18 only on made-up data.** The unsupported ones come down to 89 fixes, many of them only a change of words.

- **In the app, no made-up place, price or rating reaches a real user with the default settings.** Four sets of made-up data are one switch or one line away (M1 to M4, below the table). Plus prices are undecided and shown to everyone, but marked "Example". The public site does show invented listings with no visible "Example" (U59).
- **Some fixed numbers do reach people as if they were facts:** a 30-minute trip (U9), leaving 45 minutes before (U21, U49) and a 3-hour night (U51).
- **"Open now" is the claim most likely to waste someone's evening.** No screen checks how old the hours are, and three readers skip the days a place told us it is closed.
- **Plans say things the app does not know:** that a cancelled event is on, that everyone can get there in 30 minutes, that the price fits everyone's budget, and how many people are coming.
- **Two privacy promises are not kept:** deleting the taste profile, and deleting visit checks after 7 days.

## How to read this

- **Supported:** the value comes from a real source and the screen does not say more than the source does.
- **Unsupported:** the source, the date or the words do not hold up. The number (U1, U2 ...) points to the fix.
- **Only on made-up data:** the value comes from a made-up file or script.
- Read from the code at commit 3c23e900 (`main` at 8bc1b019). `main` has moved since, so line numbers in files changed later that day can be a few lines out.
- Short names for folders, used in the table only: `web:` = `apps/web/app/(consumer)/`, `src:` = `apps/web/src/consumer/`, `ph:` = `apps/mobile/src/features/`, `api:` = `apps/api/src/modules/`, `sql:` = `supabase/migrations/`, `guest:` = `apps/web/app/(guest)/`, `venue:` = `apps/web/app/(venue)/`, `site:` = `apps/site/src/`, `notify:` = `services/notify/src/`, `wa:` = `services/whatsapp/src/`, `ag:` = `services/agents/src/`.
- "Age checked?" means: does the code look at how old the value is before it shows it.

## Every claim

| # | Claim on screen | Where | Comes from | Age checked? | When missing or old | Can a made-up value reach a real user? | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | **Finding places and events.** Home and Today: "87% match" on a card | `src:components/TodayRows.tsx:17`, `ph:tonight/today/model.ts:17` | Engine score, 0 to 1 (`packages/contracts/src/discovery.ts:144`) | Not needed (worked out per call) | No line without a score | No, but it is wrong: a live card reads "0% match" or "1% match" (proved by running the engine) | **Unsupported** (U33) |
| 2 | Home and Today: the reason beside it ("near you", "0.8 km away", "3 friends saved it", "starts 20:00") | `packages/ranking/src/engine/suggest.ts:283` | Distance from the phone's own point only; the person's friends' saves; the event row | Not needed | Left out | No | Supported. The "open now" bit is under opening hours below |
| 3 | Home and Today: row "Open right now" | `packages/ranking/src/today.ts:23` | Feed right_now, `sql:20261212091000_ps25_freshness.sql:575` | No. Also keeps places whose hours nobody knows | Says nothing on the card | No | **Unsupported** (U7) |
| 4 | Home and Today: rows "Trending near you" and "What's on nearby" | `packages/ranking/src/today.ts:24,26` | City-wide lists; the web sends no position | No | Honest empty line | No | **Unsupported** (U69) |
| 5 | Home and Today: rows "Trending", "Trending on social media", "New and rising" and their counts ("12 going", "4 public mentions") | `api:places/today.ts:52`, `packages/ranking/src/today.ts:25` | Real saves, plans, Takes, taps and mention counts, over the last 168 hours | **No.** The list's hour is never checked | Old list stays up as if new | No | **Unsupported** (U29) |
| 6 | Home and Today: row "Reliable", "4.3 stars from 22 Takes" | `api:places/today.ts:198`, `packages/ranking/src/today.ts:86` | Plansy Takes, needs 4.2 or more from 20 or more | Counts live Takes | "No place has enough Takes yet to call it reliable." | No | Supported |
| 7 | Home and Today: event cards (time, price, area) with no status, no check date and no source | `src:components/TodayRows.tsx:27`, `ph:tonight/today/TodayRowsView.tsx:42`, `api:places/today.ts:186` | events row | The API works out the flags; both apps throw them away | A sold-out, moved or unchecked event looks normal. The phone card leaves out the start time too | No | **Unsupported** (U3) |
| 8 | Home: "each with its source" | `web:page.tsx:49` | Nothing: Today cards show no source | n/a | n/a | No | **Unsupported** (U3) |
| 9 | Explore: "Trending now", "Trending this week" (phone) and the line "From real saves, plans and buzz in Nairobi, checked by our team." | `web:explore/TrendingSection.tsx:29`, `ph:explore/components/TrendingNow.tsx:46`, `ph:explore/FeedScreen.tsx:35` | ranking.trending_feed, items a person published | **No** | Old list stays up as if new; honest empty and error lines | No | **Unsupported** (U29) |
| 10 | Explore: Trending counts ("12 going", "5 saves", "6 talking about it") | `web:explore/trending.ts:19`, `ph:explore/hub/trending.ts:16` | Same list, last 168 hours, 3 or more people | **No**, and no period is shown | Left out at 0 | No | **Unsupported** (U29) |
| 11 | Explore (web): place count "48+ places, nearest to the centre first" and distance ("1.2 km") | `web:explore/places-explore.tsx:115`, `src:components/cards.tsx:20` | The rows returned; map distance from the picked area or the centre | Not needed | Hidden when no point was asked | No | Supported |
| 12 | Explore (web) page description: "Every place in Nairobi, each with its source" | `web:explore/places-explore.tsx:40` | Nothing: we do not hold every place, and tiles show no source | n/a | n/a | No | **Unsupported** (U70) |
| 13 | Explore feeds (phone): "New this week: found in the last 7 days", "Opening soon: dated openings checked by our team" | `ph:explore/FeedScreen.tsx:39` | Feed SQL: first_seen within 7 days, openings with a named checker or a venue status | Yes, by date | Each has its own empty line | No | Supported |
| 14 | Explore feeds (phone): "Right now" | `ph:explore/FeedScreen.tsx:52` | Feed right_now | No, but it says "or hours not checked yet" | "Nothing open found right now." | No | Supported. The words say so. The "Open now" mark on the cards is U4 |
| 15 | "Open now", "Closed now", "until 11pm" on place pages | `web:places/[placeId]/[[...slug]]/page.tsx:71,182`, `ph:place/PlaceScreen.tsx:178,238` | places.hours against the clock now | **No.** Hours have no date on screen, and none is sent | Missing: "We don't have checked hours yet" or "Opening hours not checked yet". Old: still "Open now" | No | **Unsupported** (U4, U6) |
| 16 | "Open now" on phone cards, both search screens and in the engine's reason | `ph:explore/hub/cards.ts:154`, `web:search/model.ts:297`, `packages/ranking/src/engine/suggest.ts:306` | ranking.open_from on the same hours | **No.** Phone cards also keep it while offline or left open | Missing: no pill, or "Hours not checked yet" | No | **Unsupported** (U4) |
| 17 | The week's hours table, and the hours given to search engines | `web:places/[placeId]/[[...slug]]/page.tsx:106`, `src:lib/structured.ts:29`, `ph:place/PlaceScreen.tsx:364` | places.hours | **No** | "We don't have checked hours yet. Call ahead." | No | **Unsupported** (U4, U6) |
| 18 | "Search: open now, within about 30 minutes of you" (or the city centre) | `web:search/SearchView.tsx:99`, `ph:search/SearchScreen.tsx:172` | SQL filter: open at this minute and travel_min of 30 or less | Hours: no | Says "No live space info yet: call ahead" | No | **Unsupported** (U4) |
| 19 | Place page: "Checked 5 Dec 2026", "Not checked yet · seen in a source 3 Dec" | `src:components/cards.tsx:89`, `ph:place/PlaceScreen.tsx:66` | last_verified (a person or the venue), else last_seen | Yes, amber after 30 days | "Not checked yet" | No | Supported |
| 20 | Place page (web): badge "Verified" | `src:lib/format.ts:172` | last_verified | **No**: a check from two years ago still reads "Verified" | "Found" or "Unconfirmed" | No | Supported. The check date sits beside it and turns amber |
| 21 | Cards and search: "Checked 2h ago" on a place | `sql:20261201120100_b25_02_search.sql:425`, `ph:explore/hub/cards.ts:169`, `web:search/model.ts:287` | last_verified, or else the last time an import saw the row | The age is right; the word is not | "Not checked yet" | No | **Unsupported** (U30) |
| 22 | Things to do: "Checked 3 Dec" | `src:lib/things.ts:24`, `ph:thing/words.ts:27` | Date of the open map file it came from, or the import time | **No** stale mark at any age | Line left out | No | **Unsupported** (U31) |
| 23 | Things to do: price, "Free", duration, age, group size, "Found on ..." | `src:lib/things.ts:7`, `web:activities/[activityId]/page.tsx:73`, `ph:thing/words.ts:8` | What the source states; "Free" only when both prices are stated as 0 | Date shown, see the row above | "Price not stated"; other facts left out | No | Supported |
| 24 | Place price: "KSh 1,800 a head", "$$", "Mid-range" | `src:lib/format.ts:20`, `ph:explore/hub/words.ts:24` | The venue's own entry, or an imported price band | **No.** place_field_values holds a date; the screen does not | Left out | No | **Unsupported** (U47) |
| 25 | Card rating "4.3 on Plansy", filter "4 and up" | `ph:explore/components/ItemCard.tsx:262`, `web:search/model.ts:296` | own_rating, 5 or more Takes | Search documents are refreshed by a job | Left out | No | Supported |
| 26 | Travel: "12 min drive", "15 min walk", "12 min from Westlands", "3.2 km" | `ph:explore/hub/words.ts:159`, `web:search/model.ts:277` | A formula on straight-line distance, no roads and no traffic | Not needed | Left out | No | **Unsupported** (U48) |
| 27 | Place page: offer title, end date, "Offer may have ended", "confirm with the venue" | `ph:place/PlaceScreen.tsx:111`, `ph:explore/hub/cards.ts:213` | deals row, with its check date | Yes, 7 days | "Not checked yet" | No | Supported |
| 28 | Place page (web): "No events listed here in the next two weeks." | `web:places/[placeId]/[[...slug]]/page.tsx:217` | The events call | n/a | **Also shown when the call failed** | No | **Unsupported** (U68) |
| 29 | Menu tab (phone): prices, "Menu confirmed by the venue 3mo ago", "Fits your allergies" | `ph:place/MenuTab.tsx:39,64` | A venue's confirmed list; anything unconfirmed reads "Not confirmed" | Date shown, no age limit | "Menus aren't on Plansy yet." That is what everyone sees now: the API has no menu route | No | Supported. Give "Fits your allergies" an age limit before the route goes live |
| 30 | Events list, tiles and event page: date, time, "From KSh 1,000", "Free entry", sold out, moved, cancelled | `src:components/cards.tsx:43`, `web:events/[eventId]/[[...slug]]/page.tsx:65`, `ph:event/EventScreen.tsx:163` | events row, re-read from the source page by discovery | Yes: "Checked ..." with amber after 3 days (web) or 2 days (phone) | "Price not listed", "Not checked yet", honest empty and error lines | No | Supported |
| 31 | Event label "Verified": "Confirmed by the organiser or our team." | `web:events/[eventId]/[[...slug]]/page.tsx:117`, `ph:event/EventScreen.tsx:31` | `services/discovery/src/discovery/writer.py:545`: a person, **or just two sources that list it** | Once given it is never taken back (`services/discovery/src/discovery/writer.py:760`) | n/a | No | **Unsupported** (U32) |
| 32 | Event label "Found": "Found on the organiser's public pages." | `web:events/[eventId]/[[...slug]]/page.tsx:117` | Any single source, a listings site included | n/a | n/a | No | **Unsupported** (U32) |
| 33 | Collections: "Gigs coming up", "in the next 30 days", and each row's facts | `src:lib/collections.ts:35`, `src:components/CollectionRows.tsx:47` | Search and the business feed; published ones need a check within the collection's limit | Yes for published ones | "This collection isn't available right now" | No | Supported. The "Checked" word in the rows has the fault in U30 |
| 34 | Tonight (phone): "Popular in Nairobi for now." | `ph:tonight/TonightScreen.tsx:148` | Cold-start ranking: 40% quality, 20% momentum | No | Shown whenever the person is new, even with no Takes or trends in the city | No | **Unsupported** (U71) |
| 35 | Share card pictures for places and events: price, date, venue | `web:cards/place/[placeId]/route.tsx:10`, `web:cards/event/[eventId]/route.tsx:8` | Same rows, cached 1 hour | No status on the card | The plain Plansy card | No | Supported |
| 36 | New Explore v3, web and phone: every number on it (34 open now, "Up 3x this week", prices, match, hours, events, distances) | `web:explore/v3/ExploreV3.tsx:61`, `ph:explore/v3/ExploreV3.tsx:19`, `packages/contracts/src/exploreFixture.ts:1` | A made-up file, frozen at 14 Dec 2026 | No | n/a | **Yes, if switched on.** Off by default; nothing blocks it in a store or production build | **Only on made-up data**. See M2 |
| 37 | Earlier new Explore on the web (TONIGHTLY_EXPLORE=fixtures) | `src:lib/config.ts:19`, `web:explore/load.ts:32` | A made-up reply | No | n/a | Yes, if switched on. Off by default | **Only on made-up data**. See M2 |
| 38 | /trending, /sources and /u1/... on the web: counts, sources, check dates | `web:trending/page.tsx:22`, `web:sources/page.tsx:20`, `web:u1/layout.tsx:12` | A made-up file | Yes, by the shared rules | Not found page | Only if TONIGHTLY_U1=fixtures is set. Off by default | **Only on made-up data**. See M3 |
| 39 | **Plans, booking and the night.** Phone + web + guest: vote card, plan, night card for an event: Event shown as normal (name, day, price); nothing says cancelled, postponed or sold out | `ph:plan/screens/Result.tsx:183`; `src:plan/Pitches.tsx:167`; `guest:_components/plan/ItsOn.tsx:54`; `ph:night/screens/Night.tsx:217` | `api:pitches/routes.ts:79-80` (target carries no status); status exists: `sql:20261130100300_b08_04_events.sql:41`, dropped at `ph:night/data/useNight.ts:88` | No. Checked only when the event is pitched (`api:pitches/routes.ts:136`, `api:pitches/guest.ts:63`) | A cancelled event still reads as on | No | **Unsupported** (U2) |
| 40 | Phone Result; web "It's on"; plan chat: "..., and everyone can get there in under 30 minutes" (groups of 4+) | `ph:plan/screens/Result.tsx:209`; `src:plan/Decided.tsx:164`; chat via `api:plans/lock.ts:125` | `api:plans/engine.ts:528-535`; constant 30 at `packages/huddle-engine/src/config.ts:90`, used at `packages/huddle-engine/src/scoring.ts:114-115`; else distance estimate `api:plans/engine.ts:446-451`, `packages/geo/src/estimate.ts:148` | No | No start areas known: every person gets 30 minutes, stated as fact | YES: an engine constant | **Unsupported** (U9) |
| 41 | Same three result screens: Reason "fair travel for all" | `ph:plan/screens/Result.tsx:188-198`; `src:plan/Decided.tsx:165-168`; `guest:_components/plan/ItsOn.tsx:129-133` | `packages/huddle-engine/src/decide.ts:214`; default 30 minutes `packages/huddle-engine/src/scoring.ts:114-115`, `packages/huddle-engine/src/config.ts:90` | No | Shows when nobody gave a start area | YES: an engine constant | **Unsupported** (U9) |
| 42 | Same three result screens: Reason "fits everyone's budget" | `ph:plan/screens/Result.tsx:188-198`; `src:plan/Decided.tsx:165-168`; `guest:_components/plan/ItsOn.tsx:129-133` | `packages/huddle-engine/src/decide.ts:215`; `packages/huddle-engine/src/scoring.ts:40` returns 1 when no budget is given | No (price has no date) | Shows when nobody gave a budget | Inferred from nothing | **Unsupported** (U39) |
| 43 | Same three result screens: Reason "easy to book" | `ph:plan/screens/Result.tsx:188-198`; `src:plan/Decided.tsx:165-168`; `guest:_components/plan/ItsOn.tsx:129-133` | `packages/huddle-engine/src/decide.ts:216`; `api:plans/engine.ts:491` sets every event to "instant"; places from places.booking_method `api:plans/engine.ts:113-119` | No | Event with no ticket link, or sold out, still "easy to book" | YES for events: a constant | **Unsupported** (U40) |
| 44 | Result on phone, web, guest; tie line: "A tie. X fits the group's taste a little better and is easier to book." | `ph:plan/screens/Result.tsx:209,216`; `src:plan/Decided.tsx:164,171`; `guest:_components/plan/ItsOn.tsx:134-135` | `packages/huddle-engine/src/v2/decide.ts:529` (decided on the total score only) | No | Said whether or not either half is true | Wording not checked against data | **Unsupported** (U72) |
| 45 | Guest link, "It's on" card, hero, Tilly box: Area next to the winner ("Sat 7pm · Kilimani") | `guest:_components/guest/GuestApp.tsx:295`; `guest:_lib/guest/present.ts:31-34`; `guest:_components/guest/Extras.tsx:118` | `api:guests/routes.ts:215` (area of the FIRST option that has one, not the winner) | n/a | Wrong area whenever a later option in another area wins | No | **Unsupported** (U10) |
| 46 | Phone Night: "Not booked yet." / "Booked" | `ph:night/screens/Night.tsx:97,250` | `ph:plan/data/bookingPort.tsx:15` (this phone's memory only, `ph:plan/data/booking.ts:98`); plan.status and the API's self bookings are not read (`ph:night/data/useNight.ts:40,75`) | No | Booked on web, on another phone, or app restarted: says "Not booked yet." while Result says "You're booked." | No | **Unsupported** (U13) |
| 47 | Guest signed-in page: "Booked. X is confirmed." | `guest:_components/plan/ItsOn.tsx:118` | plan.status; set to booked by the organiser's own word, `api:bookings/self/routes.ts:75` ("Confirmed by you") | No | Basis is never shown | No | **Unsupported** (U15) |
| 48 | Guest signed-in page: "Tilly is booking with X. You'll see it here when they answer." | `guest:_components/plan/ItsOn.tsx:116` | plan.status = booking; also set by self-booking (apps/api/src/modules/bookings/self), where nothing is sent | n/a | Shown while the organiser is meant to message the venue | Wrong actor | **Unsupported** (U14) |
| 49 | Guest signed-in page, cancelled plan: "Nothing is booked, and nobody pays anything." | `guest:_components/plan/PlanHome.tsx:273` | plan.status; `api:plans/close.ts:78-85` (older plans leave bookings untouched), :92-97 (loop plans hand the organiser a cancel text still to be sent) | No | A real table can still stand at the venue | No | **Unsupported** (U16) |
| 50 | Phone and web vote cards: Flags from the place's hours: "closed for part of the time", "opening hours not confirmed", group size | `ph:plan/logic/huddle.ts:95`, `ph:plan/screens/Pitch.tsx:193`; `src:plan/Pitches.tsx:122,169`; `guest:_components/plan/VoteCard.tsx:122,156` | `packages/huddle-engine/src/filters.ts:115-177`; stored once at `api:pitches/routes.ts:198-202,252-257`, `api:pitches/guest.ts:92-97`, `api:plans/tilly-pick.ts:232-235` | No: hours age is not checked, and flags are not redone when the time moves (`api:plans/move.ts:186`, `api:plans/routes.ts:285,312`) | No flag on hours older than 7 days; old flag stays after a new time | No | **Unsupported** (U8) |
| 51 | Phone, web, guest: vote, pitch, search, result: Price: "KSh 2,200 a head" or "$$" | `ph:plan/logic/huddle.ts:80-89` (`ph:plan/screens/Vote.tsx:155`, `ph:plan/screens/Result.tsx:183`, `ph:plan/screens/Pitch.tsx:146-150,174`); `src:plan/Pitches.tsx:23-30,167,236`; `guest:_lib/places.ts:49-58` (`guest:_components/plan/VoteCard.tsx:116`, `guest:_components/plan/ItsOn.tsx:128`) | `api:pitches/routes.ts:79` = coalesce(place price_per_head_minor, event price_from_minor) | No, and no date or source shown | No price: left out. Old price: shown as today's. Event "from" price reads "a head"; 0 reads "KSh 0 a head" | No | **Unsupported** (U38) |
| 52 | Phone vote cards and result for an event: Event card gives category and price, never the day or time | `ph:plan/logic/huddle.ts:80-89` | startsAt is sent (`api:pitches/routes.ts:80`) and dropped | No | Friends vote on a day they cannot see (web and guest show it) | No | **Unsupported** (U18) |
| 53 | Web plan header: "N coming" | `src:plan/PlanHeader.tsx:26,58,59` | plan_members, everyone not out | Live | People only invited or maybe count as coming | No | **Unsupported** (U17) |
| 54 | Web "It's on": "N coming", "a table for N", WhatsApp text to the venue | `src:plan/Decided.tsx:144,162,204,207` | plan_members, in + maybe | Live | Maybes count as coming; the venue is asked for that number | No | **Unsupported** (U17) |
| 55 | Guest signed-in "It's on": "N going" | `guest:_components/plan/ItsOn.tsx:55,139` | plan_members, approved and not out | Live | Invited people who never answered count as going | No | **Unsupported** (U17) |
| 56 | Phone Vote: "0 of N voted", "0 voted", "0 In · 0 Maybe · 0 Pass" | `ph:plan/screens/Vote.tsx:52,115,206`; `ph:plan/ui/parts.tsx:112-116`; `ph:plan/logic/rules.ts:96-99` | `ph:plan/data/usePlan.ts:49` (a failed call becomes null, then 0) | No | A failed call reads as nobody voted. Web handles it | No | **Unsupported** (U19) |
| 57 | Phone Night, Reminders list: "2 hours to go", then "Leave-now nudge", with times | `ph:night/screens/Night.tsx:363-369`; `ph:night/logic/reminders.ts:57-60` | Constants copied from the sender. Sender: `notify:producers.ts:85` ("soon" is for parties only), :87-109 (one reminder per plan) | n/a | Lists a 2-hour push that is never sent, and a leave-now one that is skipped after a day-before reminder | YES: a schedule that is not real | **Unsupported** (U22) |
| 58 | Phone Plan home: "Most of you are free 7 to 9pm" | `ph:plan/screens/PlanHome.tsx:257` | `ph:plan/logic/availability.ts:24-28` (best band, no majority check) | Live | Said with 2 free of 6; the caption below shows the true count | No | **Unsupported** (U50) |
| 59 | Phone Night: "Leave in about 20 min, at 6:15pm, to be there on time" / "Leave now" | `ph:night/screens/Night.tsx:79-80` | `ph:night/logic/leave.ts:10` (45 minutes until the person picks) | n/a | 45 looks already chosen (`ph:night/screens/Night.tsx:281-284`); not said to be a guess. Web says so | YES: a constant | **Unsupported** (U49) |
| 60 | Guest share text and link picture (OG): "5 people" | `guest:_og/text.ts:18-22`; `guest:p/[code]/opengraph-image.tsx:21`; `guest:p/[code]/page.tsx:55`; `guest:_components/plan/PlanApp.tsx:133` | `api:plans/routes.ts:340` (all rows, incl. out and not yet approved) | Live when made; chat apps keep the old picture | Counts people who said no | No | **Unsupported** (U74) |
| 61 | Guest link: "Picks close 6pm" | `guest:_lib/guest/present.ts:37-39`; `guest:_components/guest/GuestApp.tsx:199,222` | plans.deadline (`api:guests/routes.ts:218`) | No check that it has passed | After 6pm it still says "Picks close 6pm" | No | **Unsupported** (U75) |
| 62 | Phone and web night, share text, calendar: "until about 10pm", "It's on now", "That's a wrap" when no end is known | `ph:night/logic/homeSafe.ts:83`, `ph:night/screens/Night.tsx:83-87`, `ph:night/screens/HomeSafe.tsx:214`; `web:night/_night/links.ts:97,113`, `web:night/_night/card.ts:235-239`; `guest:_components/plan/ItsOn.tsx:89` | 180 minutes added: `ph:night/logic/card.ts:17,200`; `web:night/_night/card.ts:19,98` | n/a | An invented 3-hour end | YES: a constant | **Unsupported** (U51) |
| 63 | Web plan header steps: Step "Booked" ticked after the night | `src:plan/PlanHeader.tsx:13,62-68` | plan.status = happened | Live | Ticked for a night that was never booked | No | **Unsupported** (U76) |
| 64 | Result, no votes: "Best fit for the group's taste" | `ph:plan/screens/Result.tsx:188-198`; `src:plan/Decided.tsx:165-168` | `packages/huddle-engine/src/decide.ts:217`; neutral 0.5 with no taste given (`packages/huddle-engine/src/taste.ts:25`) | n/a | Said when nobody gave a taste | Inferred from nothing | **Unsupported** (U73) |
| 65 | Phone, web, guest result: "X won. 3 of 4 said yes, nobody said no"; "Most liked"; "nobody said no" | `ph:plan/screens/Result.tsx:188-209`; `src:plan/Decided.tsx:164-168`; `guest:_components/plan/ItsOn.tsx:129-134` | votes; `api:plans/engine.ts:528-535`, `packages/huddle-engine/src/decide.ts:211-213`, `packages/huddle-engine/src/v2/decide.ts:522-527` | Live | Not shown before a result | No | Supported |
| 66 | Phone, web, guest vote totals: In, Maybe, Pass counts; "N voted" when the call works | `ph:plan/screens/Vote.tsx:115,190`; `src:plan/Pitches.tsx:138,171`; `guest:_components/plan/VoteCard.tsx:139,158`; `guest:_components/guest/Parts.tsx:53-54` | `api:votes/routes.ts`; `api:guests/routes.ts:176-190` | Live, 15 s poll | Hidden until 3 voters or lock; web hides on failure | No | Supported |
| 67 | Guest link: "N in so far", "Be the first in", who is in | `guest:_components/guest/GuestApp.tsx:152`; `guest:p/[code]/page.tsx:43`; `guest:_components/guest/Parts.tsx:158-175` | `api:guests/routes.ts:155-157` (state in only) | Live | "Be the first in" | No | Supported |
| 68 | Phone, web: table line on cards: "Asked venue · not confirmed", "Typical hours only · table not checked", "Table unknown" | `ph:plan/screens/Pitch.tsx:175,193`; `src:plan/Pitches.tsx:123,170` | `packages/contracts/src/plans.ts:719-723`; `api:pitches/table-status.ts:24-72` | No, but the words claim nothing | "Table unknown" | No | Supported |
| 69 | Phone, web, guest trust label: Verified, Found, Unconfirmed | `src:plan/Pitches.tsx:163`; `ph:plan/logic/huddle.ts:96`; `guest:_components/plan/VoteCard.tsx:149` | events.label | Set by the pipeline | Not shown | No | **Unsupported** (U32) |
| 70 | Phone, web, guest deadlines and countdowns: "Closes in 2 h", "Polls close 6pm", "Vote opens at ..." | `ph:plan/logic/time.ts:135-143`, `ph:plan/logic/flow.ts:23-45`; `src:plan/PlanHeader.tsx:55`, `src:plan/PlansList.tsx:50-59`, `src:plan/deadline.ts:4-7`; `guest:_lib/flow.ts:20-34` | plans.deadline, plans.pitch_until | Live. City time (Nairobi) for everyone | Not shown | No | Supported |
| 71 | Plan date and time, all screens: Day, window, "Time agreed" | `ph:plan/screens/PlanHome.tsx:53,253`, `ph:plan/screens/NewPlan.tsx:269`; `src:plan/PlanHeader.tsx:53`; `guest:_components/guest/GuestApp.tsx:277-300` | plans.plan_date, proposed_window, agreed_window (set by the group) | Live | "To be agreed" | No | Supported |
| 72 | New plan from an event: Event date and time; "The date and time come from the event." | `ph:plan/screens/NewPlan.tsx:269-270` | getEvent; events.starts_at. No end time: 3 h window (`ph:plan/screens/NewPlan.tsx:42`, server `api:plans/from-item.ts`) | Refused if ended or cancelled when made | Error shown | No | Supported |
| 73 | Availability: "N free · M not free then", bars, "N of M answered", "N can make it" | `ph:plan/screens/PlanHome.tsx:258,267`; `src:plan/PlanSections.tsx:153-163`; `guest:_components/plan/AvailabilityCard.tsx:44,75,83` | plan answers; `ph:plan/logic/availability.ts` | Live | Empty | No | Supported |
| 74 | Phone who's coming: "N in · M invited"; night "4 going · 1 maybe" | `ph:plan/screens/PlanHome.tsx:158,162`; `ph:night/logic/card.ts:304-307`; `web:night/_night/card.ts:206-209` | plan_members.state | Live; saved copy is dated | Saved copy | No | Supported |
| 75 | Seats and waiting list: "N seats left", place in line, "up to 2 hours to take it" | `ph:plan/ui/Seats.tsx:46-73`; `src:plan/PlanSections.tsx:374-381,465`; `guest:_components/guest/GuestApp.tsx:243-262` | `api:plans/seats.ts:155-157` | Live | Not shown | No | Supported |
| 76 | Plans list and strip: People count, status words, pitches left | `ph:plan/screens/Plans.tsx:26-35`, `ph:plan/screens/Pitch.tsx:117-123,185`; `src:plan/PlansList.tsx:50-59`, `src:plan/MyPlansStrip.tsx:40-42`, `src:plan/Pitches.tsx:98,128` | `api:plans/routes.ts:195` | Live | Empty state | No | Supported |
| 77 | Web self-booking: Label, time, people, "Ref code" | `src:plan/SelfBooking.tsx:123,142,160` | organiser's record; `api:bookings/self/routes.ts:67-85` ("Confirmed by you", "Not confirmed yet") | Basis is in the label | "Not confirmed yet" | No | Supported |
| 78 | Phone own booking: "You're booked.", booked by you directly, deposit "As you agreed with them" | `ph:plan/screens/Booking.tsx:149-162`; `ph:night/screens/Night.tsx:239` | organiser's tap, `ph:plan/data/booking.ts:153-156` | Basis shown; says it is on this phone only | Form shown again | No | Supported |
| 79 | Web night: "Leave in about 20 min, at 6:15pm" | `web:night/_night/NightView.tsx:146-149`; `web:night/_night/card.ts:178-184,231-232` | The person's own minutes, else 45 | n/a | Says "Until you say, we use 45 minutes" | Disclosed default | Supported |
| 80 | Night, both: Address, directions, phone, place credits | `ph:night/screens/Night.tsx:272-275`; `web:night/_night/NightView.tsx:103,113-119`; `guest:_components/plan/ItsOn.tsx:138,160` | getPlace: places.address, location, credits | No date shown (source is) | "Address not listed yet", "Parking: not known yet" | No | Supported |
| 81 | Night, both, offline: "Saved on this phone N ago" | `ph:night/ui/parts.tsx:71-80`; `web:night/_night/NightView.tsx:69`, `web:night/_night/load.ts:182-188` | Time of the saved copy | Yes, age is the claim | Offline note | No | Supported |
| 82 | Night, both: Here now, home safe, late | `ph:night/screens/Night.tsx:294-300`, `ph:night/screens/HomeSafe.tsx`; `web:night/_night/NightView.tsx:160-186` | people's taps, `api:plans/night.ts` | Live | Not shown | No | Supported |
| 83 | Square up, phone, web, guest: Total, shares, tip, what is left | `ph:night/screens/SquareUp.tsx`, `ph:night/logic/split.ts`; `src:plan/SquareUp.tsx:95-104`; `guest:_components/guest/SquareUp.tsx:36-98` | typed bill; services/payments, apps/api/src/modules/squareup | Typed by the group | Empty form | No | Supported |
| 84 | Freed table or tickets alert: Alert line, how many you can keep | `ph:alerts/FreedAlert.tsx:124-147`; `src:components/FreedAlert.tsx` | apps/api/src/modules/alerts; the person's own alert | n/a (says it is not held) | Off | No | Supported |
| 85 | Party, phone and web: "N going", waiting, RSVP by, date, area, 18+, names | `ph:party/logic/party.ts:115-123`, `ph:party/screens/Party.tsx:75-113`, `ph:party/screens/Parties.tsx:48-50`; `guest:party/_components/GuestParty.tsx:100-102,151,309-312`; `guest:party/[code]/page.tsx:28` | `api:parties/read.ts:58-165` | Live | Not shown | No | Supported |
| 86 | New plan: "The list takes 6 spots", "Up to 3, from your crew's taste" | `ph:plan/screens/NewPlan.tsx:292,343` | Product limits | n/a | n/a | No | Supported |
| 87 | Phone, Tilly books on WhatsApp: "Request sent", "Seen by X 7:02pm", "Usually 20 min", "No deposit was paid", "Our team confirmed their number by phone.", "We'll send at 9:00am" | `ph:plan/screens/Booking.tsx:156,169,187-189`; `ph:plan/booking/Sheet.tsx:142,198` | constants and scripts: `ph:plan/data/booking.ts:125`, `ph:plan/data/tillyBookings.ts:124-129`; `api:bookings/agent/store.ts` | "Seen" time is only the last change (`ph:plan/data/tillyBookings.ts:125`) | n/a | No. Flag EXPO_PUBLIC_TILLY_BOOKING=1 (`ph:plan/data/bookingPort.tsx:17`); unset: no venue counts as opted in (:15). With it on, only venues in demo_venues, whose name must end "(demo)" (`sql:20261214100000_pb5_demo_booking_agent.sql:24-36,41-57`) | **Only on made-up data** |
| 88 | Phone test mode: Code PLS-xxxx, "Free cancellation: Until 2 hours before", another time offered | `ph:plan/screens/Booking.tsx:157-158,217` | `ph:plan/data/booking.ts:88-93,172-180` | n/a | n/a | No. __DEV__ or EXPO_PUBLIC_BOOKING_TEST_MODE=1 (`ph:plan/data/bookingPort.tsx:14`); not set in apps/mobile/eas.json | **Only on made-up data** |
| 89 | Guest link sample plan: Sample prices, places, counts | apps/web/app/(guest)/_components/guest/* | `guest:_lib/guest/mock.ts:23-65` | n/a | No API address: "unavailable", nothing invented | No. Needs GUEST_PLAN_MOCK=1 AND TONIGHTLY_ENV local or test (`guest:_lib/guest/backend.ts:29-30`); unset is off | **Only on made-up data** |
| 90 | Guest party sample: Sample party, counts, names | `guest:party/_components/GuestParty.tsx` | `guest:_lib/party-mock.ts` | n/a | Same as the row above | No. GUEST_PARTY_MOCK=1 AND local or test (`guest:_lib/party-mock-gate.ts:6-7`) | **Only on made-up data** |
| 91 | View-as demo pages: Demo organiser's plans | `web:view-as/page.tsx:14` | `src:viewas/demoPlans.server.ts` | n/a | 404 | No. TONIGHTLY_ENV must equal staging (`src:viewas/viewas.ts:20-22`); unset or production is 404 | **Only on made-up data** |
| 92 | **Tilly.** Ask results and Tilly chat (phone), Tilly panel on other screens (phone), Ask page (web): PLACE cards: "Checked 2h ago" / "From the overture Maps · checked 2h ago" / web "Checked 2h ago" | `ph:ask/components/OptionCard.tsx:55-61`; web `web:ask/model.ts:80`, `web:ask/AskCard.tsx:19,22` | `api:ask/catalog.ts:294` = coalesce(last_verified, last_seen); last_seen is set by every import (`services/ingest/tonightly_ingest/load.py:123`, `services/ingest/tonightly_ingest/osm.py:419,425`, `services/ingest/tonightly_ingest/fsq.py:465`, `services/ingest/tonightly_ingest/wikidata.py:468,472`) | No. A date is shown, but it is an import date | Never missing. Old: just shows the age; amber only on verified cards after 8 days | No | **Unsupported** (U30) |
| 93 | Same screens: EVENT cards: "Checked 3h ago" when the event was only seen, never re-checked | same as row 92 | `api:ask/catalog.ts:404` = coalesce(last_checked, last_seen) | Date shown | Falls back to last seen without saying so | No | **Unsupported** (U30) |
| 94 | Same screens, and the web guest plan Ask: PLACE cards, the green-tick line: "open 5pm to 11pm" | `ph:ask/components/OptionCard.tsx:104-110,138`; `web:ask/AskCard.tsx:20`; guest `api:ask/guest.ts:62` | `ag:finder/router.ts:1333-1337` from places.hours (`api:ask/catalog.ts:134-145,293,336`) | No. No age test; PLACE_FRESH_MS 30 days (`ag:finder/router.ts:125,958`) only moves the order | Missing: "Opening hours not confirmed." (`ag:finder/router.ts:956`). Old: still stated as fact, with a green tick | No | **Unsupported** (U5) |
| 95 | Same as row 94, plus plan picks (rows 107, 108): Open on a day the venue marked closed or changed (Christmas, holidays) | same as row 94 | `api:ask/catalog.ts:138` keeps only keys 0 to 6 and drops special; the plan check does the same (`api:plans/engine.ts:371-395`). Special days are written by `sql:20261212120000_ps2010_02_venue_hours.sql` and 20261212800003 | No | Says open | No | **Unsupported** (U6) |
| 96 | Same as row 94: The hours named: split days and weekends | same as row 94 | `ag:finder/router.ts:1334-1336`: first range of the window's first weekday only | n/a | A place open 12-3 and 6-11 reads "open 12pm to 3pm" for tonight. A weekend Ask shows one day's hours and does not name the day | No | **Unsupported** (U41) |
| 97 | Ask (phone, web): PLACE price: Phone "about KSh 1,800 a head"; why line "about KSh 1,800 a person"; budget filter | `ph:ask/components/format.ts:12`; `ag:finder/router.ts:1328` | places.price_per_head_minor (`api:ask/catalog.ts:293,333`), written by staff publish (`sql:20261212380000_pdven_hours_publish.sql:58-66`, `sql:20261202170000_b21_01_admin_actions.sql:366-374`) or venue edit (`api:venue/rules.ts:34`). No importer writes it | Not on its own; card date is row 92's | Missing: no price; "Price not listed." only if a budget was asked. Old: no sign | No | Supported. It has no date of its own (U47) |
| 98 | Ask page (web): PLACE price: "From KSh 1,800" for a place | `web:ask/model.ts:44-47,76`; `web:ask/AskCard.tsx:14` | same column as row 97, an average per head | As row 97 | A place with 0 reads "Free" | No | **Unsupported** (U46) |
| 99 | Ask (phone, web): "fits 12": Group size a place takes | `ag:finder/router.ts:1332` | places.group_capacity (`api:ask/catalog.ts:335`) | No | Missing: not said | No | Supported |
| 100 | Ask (phone, web, guest plan Ask): EVENT day, time, venue, "From KSh 800" / "Free entry" | `ph:ask/components/format.ts:8-11`, `ph:ask/model/time.ts:70-76`; web `web:ask/model.ts:75-76` | events.starts_at, price_from_minor (`api:ask/catalog.ts:402-431`) | Started, cancelled, postponed and sold out dropped when the answer is built (`api:ask/catalog.ts:368,388`; `ag:guardrails/hard-limits.ts:50-51`) | Missing price: nothing. Not re-checked for days: see row 101 | No | Supported. True when the answer is made; see U35, U11 and U36 for later |
| 101 | Same: An event not re-checked today, or for weeks, looks current | same as row 100; amber only if verified and over 2 days (`ph:ask/components/OptionCard.tsx:57-60`, `ph:ask/components/format.ts:16-19`) | EVENT_FRESH_MS 48h only moves the order (`ag:finder/router.ts:126,1001-1003`) | No limit. Shared rule: stale if the daily run did not finish today (`packages/contracts/src/data-rules.ts:159`) | Old: only the small "checked N days ago" (none in chat, row 104). No warning | No | **Unsupported** (U35) |
| 102 | Ask (phone, web): repeated Asks: Event still on, price, "checked 2h ago" on a saved answer | same as rows 92, 100 | Saved up to 3h (events), 12h (places) (`ag:finder/cache.ts:11-13`; `ag:finder/router.ts:329-346,488-490`). stillShowable checks only that the row is listed (`api:ask/stream.ts:101-108`), but a cancel or sold-out sets status, not the listing (`services/discovery/src/discovery/freshness.py:249-254`) | No. Phone label text is frozen when the answer is made (`ag:finder/answer.ts:146`); web works it out again | A cancelled, sold-out or started event stays up to 3h. "Checked 2h ago" can be 14h | No | **Unsupported** (U11) |
| 103 | Ask (phone, web): An event with status "moved" or "expected" shown like a normal one | `ag:finder/router.ts:983-1028` | `api:ask/catalog.ts:414` turns "expected" (and anything unknown) into "scheduled"; "moved" passes `ag:guardrails/hard-limits.ts:50-51` with no caution | n/a | No warning. Search does send a flag for both (`sql:20261212091000_ps25_freshness.sql:1111`), which Tilly drops | No | **Unsupported** (U36) |
| 104 | Tilly chat, second turn on, and the Tilly panel: small rows: Price, time, "open 5pm to 11pm" with no source and no date | `ph:ask/components/OptionCard.tsx:138,147` | same as rows 94, 97, 100 | No | Nothing shows the age | No | **Unsupported** (U43) |
| 105 | Ask (phone, web): source name: "From the overture Maps", "Listing", linked to the venue's own site | `ph:ask/components/OptionCard.tsx:47,58`; ExploreSourceLine (web `web:ask/AskCard.tsx:22`) | `api:ask/catalog.ts:317,350`: first source by alphabet, venue website as the link, row 92's date. Events :434: "Ticket page" with a date from any source | No | "Plansy listing" when none | No | **Unsupported** (U45) |
| 106 | Ask (phone, web): "Verified" mark on places: Verified | `ph:ask/components/OptionCard.tsx:103,139`; `web:ask/AskCard.tsx:16` | `api:ask/catalog.ts:316`: claimed at any time, or a person or venue checked it in the last 180 days | 180 days; claimed never ages | Otherwise "Found" | No | Supported |
| 107 | Plan, Pitch: "Tilly's picks for your crew"; Vote cards; web plan pitches: "Fits everyone's needs · in Kilimani · open at 19:00 · about KSh 1,500 a head" | `ph:plan/screens/Pitch.tsx:174`; `src:plan/Pitches.tsx:121` | `ag:suggest/agent.ts:192-205`; `packages/ranking/src/engine/suggest.ts:288-317`; hours check `packages/huddle-engine/src/filters.ts:116-120` | No hours age. The sentence is saved for good in pitches.reason (`api:ask/suggest.ts:161-163`; `api:plans/tilly-pick.ts:233-235`) | Unknown hours or needs: "Worth a look". Old, or plan time moved: old sentence stays | No | **Unsupported** (U42) |
| 108 | "Let Tilly pick" proposal: Place, why, price a head | `api:plans/tilly-pick.ts:199-213` | same engine as row 107 | No; no source or date sent | "Nothing" when none fits | No | **Unsupported** (U42) |
| 109 | Plan picks and result: "N friends saved it", "trending this week", "2.4 km away" | `packages/ranking/src/engine/suggest.ts:290-298`; `ag:suggest/agent.ts:201-203`; `api:plans/engine.ts:528-535` | Saves count; trend score from the ranking row; distance worked out; minutes from estimateMinutes (`api:plans/engine.ts:446-451`) with no live traffic | Said only when the fact is held; time only for 4 or more people | Missing: not said | No | Supported. "Trending this week" cannot show today: no code sends the activity it needs |
| 110 | Plan picks: "everyone within 30 min" | `packages/ranking/src/engine/suggest.ts:290-298`; `ag:suggest/agent.ts:201-203`; `api:plans/engine.ts:528-535` | Saves count; trend score from the ranking row; distance worked out; minutes from estimateMinutes (`api:plans/engine.ts:446-451`) with no live traffic | Said only when the fact is held; time only for 4 or more people | Left out for fewer than 4 people, or with no travel time | No | **Unsupported** (U48) |
| 111 | Ask (phone, web): "Here are 5 picks for…": Count | `ph:ask/components/TurnView.tsx:99`; web `web:ask/page.tsx:29` | `ag:finder/router.ts:1361-1366` | n/a | When stillShowable or the area check drops cards the count is not redone (`api:ask/stream.ts:128`; `ag:finder/router.ts:1170-1184`). introForCount exists only in `ag:finder/level1.ts:79` | No | **Unsupported** (U79) |
| 112 | Ask (phone, web): "Searched our places and events and 3 web pages", "Left out 2 places that don't fit your needs" | `ph:ask/components/TurnView.tsx:105-110,131`; web `web:ask/page.tsx:98-103` | `ag:finder/router.ts:1284-1288`, counters in the run | Live count | Not shown | Phone fixture only (row 118) | Supported |
| 113 | Ask: nothing found: "Want me to tell you if one shows up?" / "I can tell you if one shows up" | `ph:ask/components/TurnView.tsx:102`; web `web:ask/page.tsx:73` | `ag:finder/router.ts:1373,1388`; `ag:finder/level1.ts:128`. offerAlert is sent and no screen reads it | n/a | n/a | No | **Unsupported** (U77) |
| 114 | Ask (phone, web): live web finds, only when web and model keys are set: "Found on their Instagram · checked just now" | `ph:ask/components/OptionCard.tsx:55-58`; web `web:ask/model.ts:54,80` | `ag:finder/router.ts:825` stamps "now" on a page read up to 12h ago (:799,815; `ag:finder/cache.ts:16`) | No | Always looks new | No | **Unsupported** (U44) |
| 115 | Same live finds: Price, day, time, venue, area, age limit | `ph:ask/components/format.ts:6-13`; `ag:finder/router.ts:1080-1101` | The model's reading. Only the NAME is checked against the page (`ag:finder/extract.ts:77-86`) | n/a | Missing date: dropped. Wrong read: shown | A number the model made up can show. Cards say "Found" or "Unconfirmed" | **Unsupported** (U12) |
| 116 | Ask, Tilly's box, limit sheet (phone, web): "You've used today's 20 Asks", "2 asks left today", "3 of 5 live web searches left today" | `ph:ask/components/TurnView.tsx:58-66`; `ph:ask/AskScreen.tsx:251-254`; `ph:plus/index.tsx:205-221`; `src:plus/Plus.tsx:210-226` | Server counters `api:ask/stream.ts:39-53`; `ag:finder/level1.ts:131`; `packages/contracts/src/tiers.ts:51,129-134` | Live count, Nairobi midnight | Missing: no number shown | No | Supported |
| 117 | Web Ask when the API sends 429: "You have asked a lot today. Try again tomorrow" | `src:lib/ask.ts:273` | A 429 comes from the short-term chat limit (`api:ask/stream.ts:177`); the daily cap is a normal answer | No | Tells people to wait a day | No | **Unsupported** (U80) |
| 118 | Ask on phone, test copy: Made-up places, prices, "room for N", "Reading 2 venue pages and 1 Instagram page", "checked 3 days ago" | `ph:ask/model/fixtureTilly.ts:177,429,442` | packages/fixtures, constants | n/a | n/a | No: only with EXPO_PUBLIC_TILLY=fixture, never in a store build; unset means live (`ph:ask/model/useTilly.ts:21-31`; `apps/mobile/src/shell/storeBuild.ts:9-15`). API: TILLY_FIXTURE_WEB=1 only (`api:ask/runtime.ts:172-174`); no keys means web off, not made-up | **Only on made-up data** |
| 119 | Tonight: Tilly's picks shelf: "4.6 (58)", Google 4.5 (860), "Open till 23:00", "Selling fast", "2 friends are going", "Dry evening", "Still open near you", "it is open and near what you picked" | `ph:tonight/TillyPicks.tsx:48,117`; `ph:tonight/picks/titles.ts:29-37`; `ph:tonight/picks/PicksWhy.tsx:41` | `ph:tonight/picks/fixture.ts:9-70` | No | No live source exists; the shelf is not drawn | No: `ph:tonight/picks/fixtureGate.ts:10-13` | **Only on made-up data** |
| 120 | Tilly, pasted link card (phone): "Checked today at 14:05", page title | `ph:ask/anywhere/shared/LinkCard.tsx:95-101` | `ph:ask/anywhere/shared/links.ts:147-165` (made-up pages) | n/a | Live build: reader is closed, one plain line | No: `ph:ask/anywhere/shared/useLinksAndPosters.tsx:103-108` | **Only on made-up data** |
| 121 | Tilly, "Check what we read" from a poster: Name, day, time, price, "87% sure. Check each one." | `ph:ask/poster/PosterSheet.tsx:151,162`; `ph:ask/anywhere/shared/PosterCard.tsx:113-174` | `api:submissions/reader.ts:96-102`, shown for the person to correct; a person reviews before it is listed | n/a | Missing fields are named | No | Supported |
| 122 | **Messages.** Push, Activity: plan messages (invite, votes, locked, called off, "N are in", "Table for N", "Polls close at") | `notify:templates.ts:114-236` | Plan and booking rows read again at send (`notify:facts.ts:97-153`) | Yes: dropped if the plan ended, moved or the time has passed (`notify:policy.ts:184-195`) | Missing: the bit is left out | No | Supported |
| 123 | Push, Activity: plan reminder: "Leave now to make your 8pm at X" | `notify:templates.ts:330-331` | Fixed 45 minutes before the start for everyone (`notify:config.ts:78`; `notify:producers.ts:89-90`). No travel time, no place of departure | No | Same for someone 5 or 90 minutes away | No | **Unsupported** (U21) |
| 124 | Push, Activity: day before, "See you soon", home safe, square up, "How was it?": Time and place | `notify:templates.ts:249-261,328-337` | as row 122 | Yes | as row 122 | No | Supported |
| 125 | Push, Activity: new near you: "X just opened" / "Something new opened near you" | `notify:templates.ts:282-287` | places.first_seen in the last 7 days (`notify:producers.ts:311-357`): the day WE added it. Rows from open data are left out of the feed (`sql:20261212091000_ps25_freshness.sql`, "fresh"), staff, venue and found rows are not | No opening date looked at | n/a | No | **Unsupported** (U52) |
| 126 | Push, Activity: opens tomorrow (saved places) | `notify:templates.ts:288-291` | places.opens_on = tomorrow, set by staff (`notify:producers.ts:283-304`) | Not re-read at send; expires 21:00 the same day | Null date: no message | No | Supported |
| 127 | Push, Activity: event at a saved place: "Salsa night, Friday at 8pm" | `notify:templates.ts:271-281` | Verified, on, first seen under 26h when queued (`notify:producers/saved-place.ts:46-69`); time re-read at send | At send only "listed" is checked, not cancelled or sold out (`notify:facts.ts:176-178`) | Can wait up to 24h | No | **Unsupported** (U37) |
| 128 | Push, Activity: offer at a saved place: "X has an offer this week" | `notify:templates.ts:292` | deals made in the last 26h, start up to 7 days ahead, days of the week not read (`notify:producers/saved-place.ts:71-89`) | Start and end read | Start next week still says "this week" | No | **Unsupported** (U78) |
| 129 | Push, WhatsApp: Thursday ideas: "3 ideas for Saturday with X: …" | `notify:templates.ts:262-270`; `wa:templates/catalogue.ts:238-248` | "This weekend" feed (`notify:producers.ts:156-175`; `notify:producers/thursday-nudge.ts:98-114`). Count is real; the event's own day is not looked at | Not re-checked at send | No ideas: no message | No | **Unsupported** (U53) |
| 130 | Push, Activity: freed up: "X has a table for 4, Friday at 8pm. It isn't held for you." | `notify:templates.ts:303-311` | A booking made through Plansy was cancelled or released (`sql:20261213150000_pt28_01_freed_alerts.sql:152-196`). The venue is not asked | Up to 6h, never past the table time | n/a | No | **Unsupported** (U20) |
| 131 | Push, Activity: "X is on sale again" (tickets) | `notify:templates.ts:298-301` | Event went from sold out to on; checked again at send (`notify:facts.ts:185`) | Yes | Dropped | No | Supported |
| 132 | Activity list (phone): Old messages with "tonight", "tomorrow", "opens tomorrow", "just opened", "has a table for 4" | `ph:activity/index.tsx:190-191` | The words saved at send (`notify:service.ts:230-243`; `notify:api.ts:130-157`) | No. Only "3d ago" beside it; a past expiresAt is not looked at | Stays as sent | No | **Unsupported** (U54) |
| 133 | Activity list: "Today", "3d ago", unread | `ph:activity/index.tsx:160,191` | notifications.created_at | Live | n/a | No | Supported |
| 134 | Push types with no producer: win back "is on tonight", "Back to…", "These places take walk-ins" style later types | `notify:templates.ts:293-294` | No code queues win_back or group_memory (marked later in `notify:catalogue.ts:190,197`) | n/a | Never sent | No | Supported |
| 135 | WhatsApp: join, vote, tally, place in line, "It's on", reminder: Counts and times | `wa:templates/copy.ts:19-39`; `wa:flows/user.ts:116-140,202-222`; `wa:flows/notify.ts:70-133` | Plan and vote rows read at send (`api:whatsapp/adapters.ts:134-150`) | Live | Left out | No | Supported |
| 136 | WhatsApp: vote list: "Kilimani · KSh 1,500 a head" | `wa:flows/user.ts:116,217` | places.price_per_head_minor (`api:whatsapp/adapters.ts:136,150`) | No; no "about", no date | Missing: left out | No | **Unsupported** (U81) |
| 137 | WhatsApp plan with Tilly (the 1:1 flow): "Saffron Yard · Westlands · KSh 1,800 a head · Tilly's pick", "is my pick (the best fit)" | `wa:people/messages.ts:60-83,187` | INVENTED places and prices in `wa:people/suggest.ts:15-64`, joined in the real worker at `api:whatsapp/runtime.ts:131` | n/a | Always shown | YES if WA_PEOPLE_FLOW=1 in production. Unset: off in staging and production, on elsewhere (`api:whatsapp/config.ts:77`). That switch is the planned go-live step and nothing else stops the invented list | **Only on made-up data**. Can reach people: see M1 |
| 138 | WhatsApp: venue said no: "You haven't been charged. Tilly has new options in your plan … and will book once you pick" | `wa:templates/catalogue.ts:174` | Nothing makes options: the decline only writes an event row (`wa:flows/venue.ts:383-389`; `api:whatsapp/adapters.ts:308-313`) | n/a | Always says so | No. I found no non-test code that queues a real venue request, so not sent today | **Unsupported** (U82) |
| 139 | WhatsApp: other time offered: "X is full at 8pm but can do 9:30pm" | `wa:templates/catalogue.ts:185` | The venue only suggested another time (`wa:flows/venue.ts:392-406`) | n/a | n/a | No; same reach as row 138 | **Unsupported** (U83) |
| 140 | Push, WhatsApp: booked, code, table for N, venue messages | `notify:templates.ts:239-247`; `wa:templates/catalogue.ts:108-162`; `wa:templates/copy.ts:71-101` | Booking row and the venue's own answer (`wa:flows/venue.ts:370-381`) | Live | "see the plan for the time" | Demo venues only, row 142 | Supported |
| 141 | Plan, Booking while waiting; booking status words: "Usually 20 min"; "Venues usually answer within 20 minutes" | `ph:plan/screens/Booking.tsx:189`; `ag:booking/status.ts:85` (sent by the API, not drawn on any screen found) | The constant 20 (`ph:plan/data/booking.ts:125`, `ph:plan/data/tillyBookings.ts:129`) | No data at all | Always 20 | Yes when EXPO_PUBLIC_TILLY_BOOKING=1; unset, a release build never reaches this step (`ph:plan/data/bookingPort.tsx:14-17`) | **Unsupported** (U84) |
| 142 | Tilly books, demo venues: "Booked: 6 at 8pm", "They hold it until 7:15pm" | `ag:booking/status.ts:78-162` | Scripted answers (`ag:booking/demo-venues.ts:70-114`); the hold is our own timer when the venue names none (`ag:booking/state-machine.ts:2107-2108`) | n/a | n/a | No real venue: the database allows only places listed in demo_venues, whose name must end "(demo)" (`sql:20261214100000_pb5_demo_booking_agent.sql:26-59`), and the phone needs EXPO_PUBLIC_TILLY_BOOKING=1. The API routes have no switch of their own; the empty table is the gate | **Only on made-up data** |
| 143 | **Takes, account, venue, site, staff.** Place page Reviews tab (phone): "4.3 from 22 Takes", star spread, criteria averages | `ph:place/ReviewsTab.tsx:130-144` | `api:takes/takes.ts:450-515`; `sql:20261202150000_b30_01_takes_trust.sql:157-240` | No time window; none stated. Min 5 Takes for a number (setting ratings.min_takes_for_number). Criteria averages can rest on 1 Take | Under 5: "New on Plansy"; failed: no block | No (database only) | Supported |
| 144 | Web place page, Takes tab: "4.5 from 22 takes"; friends "4.5 from 3" | `web:_lib/TakesPanel.tsx:97,102` | same API number, then rounded to half stars by `web:_lib/takes.ts:231` | As above | "No takes yet" / "Can't load right now" | No | **Unsupported** (U34) |
| 145 | Place page (phone): "new accounts count less for their first 30 days" (how ratings work) | `ph:place/ReviewsTab.tsx:147` | `api:takes/takes.ts:245-249` (words); weight set at `api:takes/takes.ts:290`; refresh `api:takes/trust-sweep.ts:125` | No: the nightly job that lifts the weight has no caller outside tests | Always shown | No | **Unsupported** (U25) |
| 146 | Place page (phone, web): "We removed N reviews for breaking our rules (in the last 90 days)" | `ph:place/ReviewsTab.tsx:146`; `web:_lib/TakesPanel.tsx:118-119` | `api:takes/takes.ts:510`; count refreshed by `api:takes/trust-sweep.ts:125` | 90 days in the design, but the count only rolls off in the unscheduled job. Web gives no period | Hidden at 0 | No | **Unsupported** (U26) |
| 147 | Place page (phone): "N% backed by a visit, booking or receipt" | `ph:place/ReviewsTab.tsx:145` | `api:takes/takes.ts:497` | No window, no minimum sample; the count is on the same card. No code sets the receipt level, so "receipt" is never true today | 0% when none | No | Supported |
| 148 | Take cards (phone, web): "Visited" / "Booked with Plansy" / "Verified receipt" | `ph:takes/TakeBlock.tsx:17`; `web:_lib/TakesPanel.tsx:8-13`; `web:takes/_lib/takes.ts:109` | `api:takes/takes.ts:67-102` | Booking: slot passed, last 30 days, person said "in". Visit: location check passed within 7 days | No badge | No. Receipt level is never set | Supported |
| 149 | Take composer, visit check (phone): "This place is closed right now, so we can't check a visit." | `ph:takes/Composer.tsx:302` | `api:takes/takes.ts:536-568`; `services/trust/src/location.ts:73-83` (places.hours) | No: hours of any age and source are used | Unknown hours pass | No | **Unsupported** (U28) |
| 150 | Takes list, Seen, Take page (web): Take shown with no date at all | `web:takes/_components/TakesFeed.tsx:111-131`; `web:seen/_components/SeenPages.tsx:67-82`; `web:takes/[takeId]/page.tsx:32,51-56` | createdAt is in the API answer and is dropped | No | Not shown | No | **Unsupported** (U55) |
| 151 | Web place page Takes: Date "12 Nov" with no year | `web:_lib/TakesPanel.tsx:75` | `src:lib/format.ts:128-131` | No | - | No | **Unsupported** (U55) |
| 152 | Take, comment, profile, blocked list, sessions (phone); web ago; venue page: "2h ago", "Yesterday", "3 Dec" | `ph:me/format.ts:4-17`; `src:lib/format.ts:147-160`; `venue:_lib/format.ts:27` | created_at from the API; calculated on the device | Yes, it is the age. "Yesterday" is 24 to 36 hours, so can be two calendar days; phone dates carry no year | Empty text | No | Supported. Small imprecision |
| 153 | Take cards: Reaction and comment counts | `ph:takes/TakeBlock.tsx:112-124`; `web:_lib/QuickReactions.tsx`; `web:takes/_components/TakesFeed.tsx:125` | `api:takes/views.ts:118-123,177-182` | Live; web place page cached up to 300 s | Count hidden at 0 | No | Supported |
| 154 | Place page, composer chips (phone, web): "Popular here": dish with "N Takes" | `ph:place/ReviewsTab.tsx:105-119`; `web:_lib/TakesPanel.tsx:126-142`; `web:takes/_components/Composer.tsx:387,398` | `api:takes/takes.ts:431-437`; `sql:20261214130000_pt31_01_take_dishes.sql:41-86` | No time window. Two or more different people | Hidden | No | Supported. Count and basis shown |
| 155 | Web place page: "The vibe. From people's Takes here." | `web:_lib/Vibes.tsx:17-28` | `api:places/routes.ts:134-145` | No age, no minimum: one Take is enough, no count shown | Hidden | No | Supported. Thin basis: say "from 1 Take" when it is one |
| 156 | Web place page: Outside rating "via third-party data, checked 12 Nov" | `web:_lib/TakesPanel.tsx:41-62,105-111`; `web:_lib/takes.ts:98-103` | `sql:20261203122700_b27_01_vendor_import.sql:510-560` | Date shown (no year); no limit | Hidden | Off by default (vendor_sources = false) | Supported. While off; add an age limit before it is turned on |
| 157 | Takes empty state, did-you-go (phone, web): "a Take takes 20 seconds" | `ph:takes/Feed.tsx:165`; `ph:me/Profile.tsx:162`; `web:takes/_components/TakesFeed.tsx:103`; `web:takes/_components/DidYouGo.tsx:111` | Typed constant | - | Always shown | It is a constant | **Unsupported** (U89) |
| 158 | Composer (phone, web): Limits: 2,000 characters, 6 photos, 3 dishes, 60 s, 10 s undo | `ph:takes/Composer.tsx:550`; `web:takes/_components/Composer.tsx:319,339,398` | `services/trust/src/rules.ts` (TAKE_RULES) | - | - | No | Supported |
| 159 | Did you go? card: "We won't ask about this one again" | `web:takes/_components/DidYouGo.tsx`; `ph:takes/DidYouGo.tsx` | `api:takes/didyougo.ts:25-27` | Asked 3 h after start, for 7 days | - | No | Supported |
| 160 | Seen, invite, Me, Privacy (phone, web): "Their Takes and nights out show in Seen", "share a night out, it shows here", "Where friends went", "The 'went to' cards" | `ph:seen/Invite.tsx:66,75`; `ph:seen/Feed.tsx:119`; `ph:me/Profile.tsx:111`; `ph:settings/Privacy.tsx:33`; `web:seen/_components/SeenPages.tsx:138,303,312`; `src:me/Me.tsx:128` | `api:seen/feed.ts` (lists only the "shared" mark); default false in `sql:20261130100600_b08_07_takes_social_messaging.sql`; `api:plans/happened.ts:80-98` never sets it | - | - | Only the dev seed shares a visit | **Unsupported** (U62) |
| 161 | Seen feed: "X went to Y with N others" | `ph:seen/Feed.tsx:75-86`; `web:seen/_lib/seen-api.ts:81-84` | `api:seen/feed.ts:134-135` (counts people who answered "in", not who went) | Visit date shown on phone | Hidden | Only from the dev seed and tests | **Only on made-up data** |
| 162 | Find friends: "In 2 crews · 1 plan with you" | `ph:seen/FindFriends.tsx:18-22`; `web:seen/_lib/seen-api.ts:92-97` | `api:crews/routes.ts:209-214` | Live | Hidden at 0 | No | Supported |
| 163 | Invite a friend: "30 days" link life | `ph:seen/Invite.tsx`; `web:seen/_components/SeenPages.tsx` | `api:seen/contract.ts:22`; `api:seen/invite-token.ts:31,51` (enforced) | Yes | "ended" message | No | Supported |
| 164 | Me (phone, web): Counts of saves, crews, Takes ("30+"); joined month; crew size; "Follows you" | `ph:me/Profile.tsx:50-58`; `ph:me/People.tsx:87,184`; `src:me/Me.tsx:39-43,119-125` | Lists from saves, crews, takes routes; `api:saves/routes.ts:40` stops at 500 with no "+" | Read when the screen opens | "-" on failure | No (`ph:me/dev/seed.ts` is imported by no app file) | Supported |
| 165 | Me: No streaks, places visited, nights out, follower totals or "people like you" exist | - | Searched, none found | - | - | - | Supported. Nothing claimed |
| 166 | Me with no account; sign-in: "Your 4 saves in this browser move to your account" | `src:session/SignIn.tsx:183`; `ph:onboarding/screens/Welcome.tsx:38`; `ph:onboarding/screens/Phone.tsx:107`; `ph:onboarding/screens/Moved.tsx:28-49` | The phone's or browser's own storage | - | Hidden at 0 | No | Supported |
| 167 | Plus screens (phone, web): KES 299 a month, 2,500 a year, group 799, 60 asks, 40 reminded, "Save KES 1,088 a year" | `ph:plus/index.tsx:57-58,98`; `src:plus/Plus.tsx:45-46,82` | `packages/contracts/src/tiers.ts:48-65` (decided: false) | No date | - | Yes, to everyone, with an "Example" tag; the upgrade page has only the tag | **Only on made-up data** |
| 168 | Tilly limit sheet (phone, web): "Get 60 asks a day with Plus" | `ph:plus/index.tsx:212-215`; `src:plus/Plus.tsx:209-220` | `packages/contracts/src/tiers.ts:48-56` | - | - | Yes: undecided number with no "Example" tag | **Unsupported** (U64) |
| 169 | Plus (phone, web): "We'll tell you in the app when Plus opens" | `ph:plus/index.tsx:153,179`; `src:plus/Plus.tsx:131,160` | `api:tiers/routes.ts:46-50` only stores the request | - | - | No | **Unsupported** (U63) |
| 170 | Plus (phone, web): "It doesn't renew by itself" | `ph:plus/index.tsx:107`; `src:plus/Plus.tsx:100` | None: no payment for Plus exists | - | - | Constant | **Unsupported** (U65) |
| 171 | Tilly, Plus (phone, web): Free: 20 asks a day, "N left", "again from midnight"; 15 reminded in a plan | `ph:ask/AskScreen.tsx:251,301`; `ph:plus/index.tsx:213`; `src:plus/Plus.tsx:217` | `api:ask/runtime.ts:48`; `api:ask/stream.ts:33-49` (visitors 10); `api:ask/store.ts:35,46` (Nairobi day); `notify:facts.ts:148` | Yes, per Nairobi day | "-" | No | Supported |
| 172 | Every phone screen, offline bar: "You're offline. Showing what was saved at 6:12pm." | `apps/mobile/src/shell/OfflineBanner.tsx:23`; `apps/mobile/src/shell/savedAt.ts:44-46` | `apps/mobile/src/shell/api.ts:35,44`: time of the last answer to any call | Time only, no date | "Showing what was saved." even when nothing is saved | No | **Unsupported** (U27) |
| 173 | Code screen (phone, web): "Codes last 5 minutes"; resend countdown | `ph:onboarding/screens/Code.tsx:122-128`; `src:session/SignIn.tsx:195,200,206` | `apps/api/src/lib/limits.ts:50` (300 s, enforced in `api:auth/otp.ts:86`). Web copies the number at `src:session/SignIn.tsx:36` | Yes | - | "any 6 digits work" note only with EXPO_PUBLIC_STAGING_SIGNIN=on | Supported |
| 174 | Onboarding, food needs (phone): "So we never suggest a place that won't work for you." | `ph:onboarding/screens/Needs.tsx:56` | `packages/ranking/src/engine/suggest.ts:10`; `ag:finder/router.ts:1067` | - | Unknown diet or allergen data is shown with "not confirmed", not left out | No | **Unsupported** (U1) |
| 175 | Onboarding: "Three quick taps", "It takes a minute" | `ph:onboarding/screens/Needs.tsx:55`; `ph:onboarding/screens/Welcome.tsx:58`; `src:session/SignIn.tsx:259` | Constants | - | - | Constant | Supported. Figure of speech, not a fact claim |
| 176 | Settings, notifications (phone): "At most one a day and five a week"; "never between 11pm and 9am" | `ph:settings/Notifications.tsx:23,67` | `notify:config.ts:63-67`; `notify:policy.ts:256,267-268` (enforced) | Yes. Text is typed, limits can change in settings | - | No | Supported |
| 177 | Settings, consents (phone): "Off stops new learning and deletes your taste profile within 24 hours" | `ph:settings/consents.ts:49` | `api:consents/switch.ts:87-90`; `sql:20261207120500_pex_07_consent_switch.sql:45-60`: only sets personalisation = false | - | - | No | **Unsupported** (U23) |
| 178 | Delete account (phone, web, site): "after 7 days", "deleted on (date)", "within 14 days" | `ph:settings/Data.tsx:124-142`; `web:me/privacy/_parts/DataRights.tsx:126-150`; `web:privacy/page.tsx:50`; `site:pages/delete-account/index.astro:14-39` | `api:privacy/contract.ts:12`; `api:privacy/routes.ts:169`; nightly sweep scheduled in `sql:20261130110000_b09_01_api.sql:201` | Yes | Error with retry | No | Supported |
| 179 | App privacy notice (site): Visit checks kept 7 days | `site:pages/privacy/app.astro:74` and its "How long we keep data" table | `sql:20261202150000_b30_01_takes_trust.sql:479-488`, run only by `api:takes/trust-sweep.ts:128` | No: job has no schedule | - | No | **Unsupported** (U24) |
| 180 | App and web privacy pages: Other periods: private answers 30 days, chat 12 months, asks 90 days, notifications 90 days, devices 90 days, consents 7 years | `site:pages/privacy/app.astro` (table); `web:privacy/page.tsx:17` | `sql:20261213120000_pt38_limits.sql:70-193` (private.retention_sweep, daily 03:00) | Yes | - | No | Supported. True for those in the sweep (the 24-month statistics store was not checked) |
| 181 | Web privacy, FAQ (site): "data we buy", "data providers we pay" | `web:privacy/page.tsx:43`; `site:components/sections/Faq.astro:37` | Project rule 1 (8 Dec 2026): free sources only; paid vendor fill replaced | No | - | Constant | **Unsupported** (U60) |
| 182 | Get the app (web): "open with the beta. Everything else works on the web today" | `web:get-the-app/page.tsx:5,13` | Typed | No date | - | Constant | Supported. No date is claimed; change it on launch day |
| 183 | After a save (phone): "More like this": "Open till 1am", "Best at sunset", "Under KSh 2,000 a head" | `ph:suggest/afterSave/AfterSaveTray.tsx:53` | `ph:suggest/afterSave/fixturePort.ts:9-11`: three invented places | No | - | Not today: trayOn starts false and no screen turns it on. But the fixture is the production fallback (`ph:suggest/afterSave/AfterSaveHost.tsx:99-103`; `apps/mobile/src/shell/RootLayout.tsx` passes no port) | **Only on made-up data**. See M4 |
| 184 | Save from a link (web): Name and kind of each match | `web:save-link/SaveLink.tsx:83-88` | searchPlaces | No open, price or rating claim | "No match." also when the call fails (:34) | No | Supported |
| 185 | Venue area, all pages: Mock venue data (bookings, menus, photos) | `venue:_mock/gate.ts:6` | VENUE_MOCK=1 and TONIGHTLY_ENV local or test | - | Unset: routes answer 404 and screens say "opens soon" | No | **Only on made-up data** |
| 186 | Venue listing: "Keep it fresh: confirm your hours once a month"; "Not checked in 30 days"; "Confirmed 20 days ago" shown as fresh | `venue:_components/listing/ListingPage.tsx:58`; `venue:_lib/checklist.ts:18`; `venue:_components/listing/HoursCard.tsx:33` | `api:venue/rules.ts:203-212` (30 days); consumers go stale at 7 days, `packages/contracts/src/data-rules.ts:22-24` | 30 days here, 7 for guests | "Not set" | No | **Unsupported** (U56) |
| 187 | Venue listing and claim: "Checked 3 days ago", "From (source)", "N of 5 done", "N of M confirmed" | `venue:_components/listing/ListingPage.tsx:22,57`; `venue:_components/claim/ClaimFlow.tsx:69`; `venue:_components/menu/MenuPage.tsx:157` | `api:venue/listing.ts:154,180`; `venue:_lib/server.ts:21-22` | Age shown; the top pill turns amber only when there is no date | "Not checked yet" | No | Supported. Any save, even a phone number, resets "checked" |
| 188 | Venue claim: "usually within 1 working day" | `venue:_components/claim/ClaimFlow.tsx:279,281,378,384,397`; `venue:_components/VenueHome.tsx:103` | None: claims have no due time or alert | - | - | Constant | **Unsupported** (U85) |
| 189 | Venue claim done page: "editing your hours, photos and menu opens soon" | `venue:_components/claim/ClaimFlow.tsx:409` | Tied to the mock flag; hours editing is live (`venue:_lib/routes.ts`, ps2010) | - | - | - | **Unsupported** (U86) |
| 190 | Venue, set-up time: "about 10 minutes" | `venue:_components/claim/ClaimFlow.tsx:260,409`; `venue:_components/listing/ListingPage.tsx:58` | Constant | - | - | Constant | **Unsupported** (U89) |
| 191 | Venue Takes: Reply editable "48 hours"; safety report "within 24 hours" | `venue:_components/takes/TakesPage.tsx:133,139-162` | `services/trust/src/rules.ts:16`; `services/trust/src/moderation.ts:63-71` | Yes (editableUntil) | - | No | Supported |
| 192 | Venue bookings: "N requests waiting", "last 90 days" | `venue:_components/bookings/BookingsPage.tsx:69,79-82` | listVenueBookings, still pending | - | "opens soon" | Mock only | **Only on made-up data** |
| 193 | Venue help; public form; web Sources; album report: "within 24 hours", "Due in 5 hours" | `venue:_components/help/HelpPage.tsx:55,67,73,114-120`; `site:pages/takedown/index.astro:13-46`; `site:pages/support/index.astro:24`; `site:components/sections/Faq.astro:41`; `venue:_components/claim/ClaimFlow.tsx:95` | takedown_requests.due_at (`sql:20261130100700_b08_08_ops_agents_analytics.sql:121-130`); check in `infra/monitoring/healthcheck.sh:103` | Yes, for rows in that table | "Overdue: we're on it" | No | Supported. True for rows in the database. Not proven for the public form: with no Supabase settings it posts to Netlify Forms (`site:lib/forms/store.ts:145-152`), which has no clock |
| 194 | Site home: "What's on, checked today." | `site:components/sections/Promises.astro:22` | Events are read nightly and places weekly (`infra/jobs/install-cron.sh`); app allows 7 days | No | - | Constant | **Unsupported** (U57) |
| 195 | Site home, FAQ, organisers: "a person checks anything new or unclear", "anything new, unclear or popular before it goes live" | `site:components/sections/Promises.astro:25`; `site:components/sections/Faq.astro:32` | `services/discovery/src/discovery/scoring.py:320-330`: a new event at a known venue with confidence 0.90 or more goes live with no person (`services/discovery/config/cities/nairobi.toml:20`) | - | - | Constant | **Unsupported** (U58) |
| 196 | Site home: Sample listings "Checked 2 hours ago", "Opened this week", prices, "4 votes", "5 of 6 voted" | `site:components/sections/Promises.astro:28-80`; `site:components/art/PhoneHuddle.astro:7-52`; `site:components/sections/Problem.astro:39-53` | Invented art | - | - | Yes: shown to every visitor. "Example" is only in the screen-reader label | **Unsupported** (U59) |
| 197 | Site home: "send a voice note, in the app or on WhatsApp" | `site:components/sections/Promises.astro:61` | `site:pages/privacy/app.astro:80` says voice is switched off | - | - | Constant | **Unsupported** (U87) |
| 198 | Site venues: "Fix your hours, menu, photos, prices and allergy info. Changes go live at once." | `site:components/sections/ForBusiness.astro:16`; `site:pages/venues/index.astro:23`; `venue:_components/VenueHome.tsx:26` | `venue:_lib/routes.ts`: hours and details live; menu, photos and allergens pending | - | - | Constant | **Unsupported** (U61) |
| 199 | Site waitlist, FAQ: "moves you 10 places up"; "You're number N in line" | `site:components/sections/Faq.astro:45`; `site:components/sections/Waitlist.astro:42-44` | `apps/site/supabase/migrations/0001_site_forms.sql:200-208` (staff view) | - | Position line is hidden: no production store returns it | No | **Unsupported** (U88) |
| 200 | Site: "Nairobi first, in 2027"; six kinds at launch, four later; free | `site:components/sections/Faq.astro:10,14`; `site:components/sections/Categories.astro:21`; `site:components/sections/Hero.astro:8`; venue `venue:_components/Shell.tsx:57` ("later in 2027") | Typed plans, no source on the page | No date of writing | - | Constant | Supported |
| 201 | Site: "every place" and place, venue or user totals | - | Searched apps/site: no such totals or "every place" claim | - | - | - | Supported. Nothing claimed |
| 202 | Site support, terms: "aim to reply within 5 working days" | `site:pages/support/index.astro:18`; `site:pages/terms/index.astro:119` | Typed aim | - | - | Constant | Supported. Worded as an aim |
| 203 | Site forms: "takes about two minutes", "about a minute" | `site:pages/organisers/index.astro:24`; `site:pages/venues/index.astro:32`; `site:components/sections/ForBusiness.astro:28` | Constant | - | - | Constant | **Unsupported** (U89) |
| 204 | Admin Today, Cost, Bookings, Sources, Trending: Counts, spend against cap, booking desk list | `apps/admin/app/(console)/page.tsx:24-32`; `apps/admin/app/(console)/cost/page.tsx:47-116`; `apps/admin/app/(console)/bookings/page.tsx:45-52`; `apps/admin/app/(console)/trending/page.tsx:41` | `apps/admin/src/server/data.ts:49-80,376-390,464-510`; `apps/admin/src/server/trending.ts` | Read on each load. Queue count stops at 2,000 with no "+" (`apps/admin/src/server/data.ts:62`), takedowns at 50 | Error page, not zero | Only if `apps/admin/scripts/seed.ts` is run by hand with a remote ADMIN_SEED_DB_URL (no guard) | Supported |
| 205 | Admin Data quality: Coverage shares, live places, aged items, hand-check pass rate | `apps/admin/app/(console)/quality/page.tsx:123-144,313-347` | `apps/admin/src/server/data.ts:402-413`; `apps/admin/src/lib/handcheck.ts` | "checked 90d" and "stale 60d" columns | "none checked", "provisional" | As above | Supported |
| 206 | Admin Data quality: "Hours older than 30 days, status older than 60 ... show 'may be out of date' in the app" | `apps/admin/app/(console)/quality/page.tsx:107-108` | `packages/contracts/src/data-rules.ts:22-24` says 7 days | - | - | Constant | **Unsupported** (U67) |
| 207 | Admin takedowns: "founder alerted" beside the clock | `apps/admin/src/components/Countdown.tsx:20` | `apps/admin/src/lib/countdown.ts:41`: worked out from hours open | - | - | No | **Unsupported** (U66) |

## Made-up data close to real people

None of this shows with the default settings. What the servers have set was not checked.

**M1. WhatsApp plans suggest invented places and prices.** `apps/api/src/modules/whatsapp/runtime.ts:131`
- Harm: `WA_PEOPLE_FLOW=1` is the planned switch to go live, and nothing else stops the invented list. A real group would be sent to a place that does not exist.
- Smallest fix: on staging and production, give it a list that is empty until the real one is joined.

**M2. New Explore is all made up.** `apps/web/app/(consumer)/explore/v3/ExploreV3.tsx:61`, `apps/web/src/consumer/lib/config.ts:19`, `apps/mobile/src/features/explore/v3/flag.ts:7`
- Harm: "34 open now", prices, matches and distances come from a file frozen at 14 December, with no "Example" label. PF12 turns it on for staging and PF14 replaces the old Explore with it. Nothing blocks it on production or in a store build.
- Smallest fix: refuse the switch on production and in a store build, and show an "Example data" line on staging. Do not do PF14 until it reads live data. `TONIGHTLY_EXPLORE=fixtures` needs the same guard.

**M3. `/trending`, `/sources` and `/u1` on the web.** `apps/web/src/consumer/lib/config.ts:29`
- Harm: made-up trend counts, sources and check dates, if `TONIGHTLY_U1=fixtures` is set on production.
- Smallest fix: the same guard as M2.

**M4. "More like this" after a save, on the phone.** `apps/mobile/src/features/suggest/afterSave/AfterSaveHost.tsx:99`
- Harm: three invented places ("Open till 1am") are the fallback in every build. No screen turns the tray on today. The first one that does shows them to everyone.
- Smallest fix: make the fallback an empty list in a store build.

## Unsupported claims, in order of harm

Rows are the numbers in the table above.

### High: people get hurt, lose money, travel for nothing, or lose privacy (U1 to U24)

**U1. "So we never suggest a place that won't work for you" (phone, food needs)** (row 174)
- Where: `apps/mobile/src/features/onboarding/screens/Needs.tsx:56`
- Harm: Places with unknown allergy facts are still suggested (`packages/ranking/src/engine/suggest.ts:10`). Someone with a nut allergy may not ask the venue.
- Smallest fix: Change the line to "So we can filter places for you. Always tell the venue about an allergy."

**U2. A cancelled, postponed or sold-out event looks normal in a plan (phone, web, guest link)** (row 39)
- Where: `apps/api/src/modules/pitches/routes.ts:79`, `apps/mobile/src/features/night/data/useNight.ts:88`
- Harm: The plan never gets the event's status after it is suggested. A group travels to an event that is off.
- Smallest fix: Send `status` with each suggestion, keep it at `useNight.ts:88`, and show "Cancelled", "Postponed" or "Sold out".

**U3. Home and Today cards hide sold out, moved, "not checked", the check date and the source** (rows 7, 8)
- Where: `apps/web/src/consumer/components/TodayRows.tsx:27`, `apps/mobile/src/features/tonight/today/TodayRowsView.tsx:42`, `apps/api/src/modules/places/today.ts:186`
- Harm: The API works out the warning and both apps drop it. Home still says "each with its source" (`apps/web/app/(consumer)/page.tsx:49`).
- Smallest fix: Pass `flags` and `lastChecked` to the card. Stop sending `flags: []` for trend cards. Drop "each with its source" until a card shows one.

**U4. "Open now", "until 11pm" and the hours table, from hours of any age (phone, web, search, search engines)** (rows 15, 16, 17, 18)
- Where: `apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:71`, `apps/mobile/src/features/place/PlaceScreen.tsx:178`, `apps/mobile/src/features/explore/hub/cards.ts:154`, `apps/web/app/(consumer)/search/model.ts:297`, `packages/ranking/src/engine/suggest.ts:306`
- Harm: No screen checks how old the hours are, though the shared rule says 7 days (`packages/contracts/src/data-rules.ts:22`). People travel to a closed place.
- Smallest fix: Use the shared rule: "Usually open till 11pm" when the last check is missing or older than 7 days. On the phone, hide the pill while offline.

**U5. Tilly: "open 5pm to 11pm" with a green tick, from hours of any age** (row 94)
- Where: `services/agents/src/finder/router.ts:1336`, `apps/api/src/modules/ask/catalog.ts:134`
- Harm: Same harm, and the tick makes it look checked.
- Smallest fix: Write "usually open 5pm to 11pm" when `isPlaceStale(checkedAt)` is true.

**U6. Open on a day the place told us it is closed, such as Christmas (web, Tilly, plans)** (rows 15, 17, 95)
- Where: `apps/web/src/consumer/lib/hours.ts:13`, `apps/api/src/modules/ask/catalog.ts:138`, `apps/api/src/modules/plans/engine.ts:371`
- Harm: These three readers take the weekly hours and skip `special` days. The phone place page reads them.
- Smallest fix: Read `special` in the three readers, as `apps/mobile/src/features/explore/hub/hours.ts:62` does. Stop-gap: on a date with a special entry, treat the hours as not known.

**U7. The row "Open right now" includes places whose hours nobody knows** (row 3)
- Where: `supabase/migrations/20261212091000_ps25_freshness.sql:575`, `packages/ranking/src/today.ts:23`
- Harm: The card says nothing about it. People travel to a closed place.
- Smallest fix: Set `right_now_unknown_hours` to false for this row, or call it "Open now, or hours not checked".

**U8. Vote cards: "closed for part of the time" and other warnings are worked out once and kept** (row 50)
- Where: `apps/api/src/modules/pitches/routes.ts:198`, `apps/api/src/modules/plans/move.ts:186`
- Harm: When the plan moves to a new time, the old answer stays. The group can meet at a closed place.
- Smallest fix: Work the warnings out again when the plan is read or moved. Treat hours past the 7-day limit as "not confirmed".

**U9. "Everyone can get there in under 30 minutes" and "fair travel for all"** (rows 40, 41)
- Where: `apps/api/src/modules/plans/engine.ts:528`, `packages/huddle-engine/src/decide.ts:214`, `packages/huddle-engine/src/config.ts:90`
- Harm: When nobody gave a start area, 30 is a constant. Proved by running the engine. People set off too late.
- Smallest fix: Say either line only when every person's start is known, and write "about 30 minutes, our estimate".

**U10. Guest link: the area beside the winner** (row 45)
- Where: `apps/api/src/modules/guests/routes.ts:215`
- Harm: It is the area of the first option, not of the winner. Friends go to the wrong part of town.
- Smallest fix: Once there is a winner, use the winner's area.

**U11. Tilly repeats a saved answer with a cancelled, sold-out or started event** (row 102)
- Where: `apps/api/src/modules/ask/stream.ts:105`, `services/agents/src/finder/cache.ts:11`
- Harm: Saved up to 3 hours for events and 12 hours for places. "Checked 2h ago" is frozen too on the phone.
- Smallest fix: Add `and e.status = 'scheduled' and e.starts_at > now()` to the check, and make the "checked" label again there.

**U12. Tilly's live web finds: price, day and time** (row 115)
- Where: `services/agents/src/finder/extract.ts:80`
- Harm: Only the name is matched to the page. A wrong price or night can show. (Live web is off unless its keys are set.)
- Smallest fix: Keep a price or a date only if it is in the page's text.

**U13. Phone Night: "Not booked yet."** (row 46)
- Where: `apps/mobile/src/features/night/screens/Night.tsx:97`, `apps/mobile/src/features/plan/data/bookingPort.tsx:15`
- Harm: It reads only this phone's memory. A table booked on the web or another phone is missed, so two people book.
- Smallest fix: Read the API's booking and the plan's status. Else say "No booking saved on this phone."

**U14. Guest page: "Tilly is booking with X. You'll see it here when they answer."** (row 48)
- Where: `apps/web/app/(guest)/_components/plan/ItsOn.tsx:116`, `apps/api/src/modules/bookings/self/routes.ts:350`
- Harm: Also shown when the organiser is meant to message the venue. Nobody does it.
- Smallest fix: "The booking is being sorted." unless Tilly holds the booking.

**U15. Guest page: "Booked. X is confirmed."** (row 47)
- Where: `apps/web/app/(guest)/_components/plan/ItsOn.tsx:118`, `apps/api/src/modules/bookings/self/routes.ts:350`
- Harm: It can be only the organiser's own word.
- Smallest fix: "The organiser says X is booked." unless the venue confirmed it.

**U16. Guest page, plan called off: "Nothing is booked, and nobody pays anything."** (row 49)
- Where: `apps/web/app/(guest)/_components/plan/PlanHome.tsx:273`, `apps/api/src/modules/plans/close.ts:78`
- Harm: A table the organiser made can still stand at the venue.
- Smallest fix: "This plan is off." Tell the organiser to cancel any table.

**U17. "N coming", "a table for N", "N going" count people who never answered or said maybe** (rows 53, 54, 55)
- Where: `apps/web/src/consumer/plan/PlanHeader.tsx:26`, `apps/web/src/consumer/plan/Decided.tsx:144`, `apps/web/app/(guest)/_components/plan/ItsOn.tsx:55`
- Harm: The message to the venue asks for too many seats.
- Smallest fix: Count only "in". Show "N maybe" and "N invited" apart.

**U18. Phone vote card for an event shows no day or time** (row 52)
- Where: `apps/mobile/src/features/plan/logic/huddle.ts:80`
- Harm: A friend votes In for a day they cannot do. The API sends the time; web shows it.
- Smallest fix: Add the day and time to `pitchMeta`.

**U19. Phone: "0 of 5 voted" when the call failed** (row 56)
- Where: `apps/mobile/src/features/plan/data/usePlan.ts:49`, `apps/mobile/src/features/plan/screens/Vote.tsx:52`
- Harm: The group thinks nobody voted.
- Smallest fix: Keep "not known" apart from 0. Show "Couldn't load the votes".

**U20. Push: "X has a table for 4, Friday at 8pm."** (row 130)
- Where: `services/notify/src/templates.ts:310`
- Harm: It is a guess from a cancelled booking. The venue is not asked. A wasted trip.
- Smallest fix: "A booking for 4 at X was cancelled, Friday at 8pm. Ask them if the table is free."

**U21. Push: "Leave now to make your 8pm at X"** (row 123)
- Where: `services/notify/src/templates.ts:331`, `services/notify/src/config.ts:78`
- Harm: Always 45 minutes before, for everyone. Someone far away is late.
- Smallest fix: "X at 8pm. Time to get ready." until there is a real travel time.

**U22. Phone Night lists reminders we never send** (row 57)
- Where: `apps/mobile/src/features/night/logic/reminders.ts:57`, `services/notify/src/producers.ts:85`
- Harm: "2 hours to go" goes only to parties. A plan gets one reminder, not both. People wait for a push.
- Smallest fix: List the one reminder that will be sent.

**U23. "Off ... deletes your taste profile within 24 hours" (phone, settings)** (row 177)
- Where: `apps/mobile/src/features/settings/consents.ts:49`, `apps/api/src/modules/consents/switch.ts:87`
- Harm: Turning it off only sets a switch. The profile stays. This is a privacy promise that is not kept.
- Smallest fix: Clear `category_weights`, `top_tags` and `taste_vector` when the answer is no. Or drop the sentence.

**U24. Privacy notice: visit checks are kept 7 days** (row 179)
- Where: `apps/site/src/pages/privacy/app.astro:198`, `apps/api/src/modules/takes/trust-sweep.ts:125`
- Harm: The job that deletes them has no schedule, so they stay. Its own comment says "run it by hand".
- Smallest fix: Add a daily schedule row and a worker handler for `runTakesNightly`. This also fixes the next two.

### Medium: people trust the wrong thing (U25 to U67)

**U25. "New accounts count less for their first 30 days"** (row 145)
- Where: `apps/api/src/modules/takes/takes.ts:245`, `apps/api/src/modules/takes/trust-sweep.ts:125`
- Harm: The lower weight never lifts, because the same job does not run.
- Smallest fix: Schedule the job.

**U26. "We removed N reviews (in the last 90 days)"** (row 146)
- Where: `apps/mobile/src/features/place/ReviewsTab.tsx:146`, `apps/web/app/(consumer)/_lib/TakesPanel.tsx:118`
- Harm: Old removals never leave the count, because the same job does not run. Unfair to the venue.
- Smallest fix: Schedule the job. Add "in the last 90 days" on the web.

**U27. Phone, offline: "Showing what was saved at 6:12pm."** (row 172)
- Where: `apps/mobile/src/shell/savedAt.ts:45`, `apps/mobile/src/shell/api.ts:35`
- Harm: It is the time of the last answer to any call, not of what is on screen.
- Smallest fix: "You're offline. This may be out of date."

**U28. Phone, writing a Take: "This place is closed right now, so we can't check a visit."** (row 149)
- Where: `apps/mobile/src/features/takes/Composer.tsx:302`, `apps/api/src/modules/takes/takes.ts:545`
- Harm: Hours of any age. Someone standing in an open bar loses the Visited badge.
- Smallest fix: Treat hours past the 7-day limit as not known, which already passes.

**U29. Trending lists and counts have no age limit (Home, Today, Explore)** (rows 5, 9, 10)
- Where: `supabase/migrations/20261212091000_ps25_freshness.sql:1126`, `apps/api/src/modules/places/trending.ts:103`, `apps/web/app/(consumer)/explore/TrendingSection.tsx:29`, `apps/mobile/src/features/explore/components/TrendingNow.tsx:46`
- Harm: If the hourly job stops, last month's list still reads "Trending now". The shared rule says 2 hours. Counts cover 7 days and do not say so.
- Smallest fix: Add `and l.hour > now() - interval '2 hours'` to `ranking.trending_feed`. Send the hour and show "Updated 3pm, last 7 days".

**U30. "Checked 2h ago" on a place can be only an import seeing the row again (cards, search, Tilly)** (rows 21, 92, 93)
- Where: `supabase/migrations/20261201120100_b25_02_search.sql:425`, `apps/api/src/modules/ask/catalog.ts:294`, `apps/api/src/modules/ask/catalog.ts:404`
- Harm: Every imported place looks freshly checked, so every other fact on the card is trusted too.
- Smallest fix: Send `last_verified` as the check date and `last_seen` apart. Say "Not checked yet, seen in a source 3 Dec".

**U31. Things to do: "Checked 3 Dec" is the date of the map file or the import** (row 22)
- Where: `apps/web/src/consumer/lib/things.ts:24`, `apps/mobile/src/features/thing/words.ts:27`
- Harm: Nobody checked it, and it never turns old.
- Smallest fix: "Listed in open map data, 3 Dec". Mark it old after an agreed limit.

**U32. Event "Verified: Confirmed by the organiser or our team." and "Found on the organiser's public pages."** (rows 31, 32, 69)
- Where: `services/discovery/src/discovery/writer.py:545`, `apps/web/app/(consumer)/events/[eventId]/[[...slug]]/page.tsx:117`, `apps/mobile/src/features/event/EventScreen.tsx:31`
- Harm: Two listing sites are enough for "Verified". It is never taken back (`writer.py:760`). "Found" can be any one site.
- Smallest fix: "Listed by two sources, or checked by our team." and "Found on a public page."

**U33. "0% match" on Home and Today cards** (row 1)
- Where: `apps/web/src/consumer/components/TodayRows.tsx:17`, `apps/mobile/src/features/tonight/today/model.ts:17`
- Harm: The score runs from 0 to 1 and is printed as a percent. Proved by running the engine: a score of 0.486 prints "0% match".
- Smallest fix: Print only the reason, or multiply by 100.

**U34. Web place page rounds average ratings to half stars** (row 144)
- Where: `apps/web/app/(consumer)/_lib/TakesPanel.tsx:102`, `apps/web/app/(consumer)/_lib/takes.ts:231`
- Harm: 4.3 reads 4.5 on the web and 4.3 on the phone.
- Smallest fix: Use `rating.toFixed(1)` for averages.

**U35. Tilly: an event not checked for days has no warning** (row 101)
- Where: `services/agents/src/finder/router.ts:1001`
- Harm: Age only changes the order.
- Smallest fix: Add the caution "Not checked today. Check before you go."

**U36. Tilly: "moved" and "expected" events look normal** (row 103)
- Where: `apps/api/src/modules/ask/catalog.ts:414`, `services/agents/src/guardrails/hard-limits.ts:50`
- Harm: Search sends a warning for both and Tilly drops it. Nothing found writes "expected" today.
- Smallest fix: Keep the status and add a caution.

**U37. Push: an event at a saved place can go out after it is cancelled** (row 127)
- Where: `services/notify/src/facts.ts:178`
- Harm: Only "listed" is checked when it is sent.
- Smallest fix: Use `private.event_on_sale_for_alert` there.

**U38. Plan cards: "KSh 2,200 a head" with no date; an event's "from" price reads "a head"; 0 reads "KSh 0 a head"** (row 51)
- Where: `apps/api/src/modules/pitches/routes.ts:79`, `apps/mobile/src/features/plan/logic/huddle.ts:80`, `apps/web/src/consumer/plan/Pitches.tsx:23`, `apps/web/app/(guest)/_lib/places.ts:49`
- Harm: People budget on an old or lowest price.
- Smallest fix: "from KSh X" for events, "Free" for 0, "about KSh X" for places, with the date.

**U39. "Fits everyone's budget" when nobody gave a budget** (row 42)
- Where: `packages/huddle-engine/src/decide.ts:215`, `packages/huddle-engine/src/scoring.ts:40`
- Harm: Proved by running the engine with a price of 9,000. Someone goes to a place they cannot pay for.
- Smallest fix: Say it only when a budget was given: "fits the budgets given".

**U40. "Easy to book" for every event** (row 43)
- Where: `apps/api/src/modules/plans/engine.ts:491`, `packages/huddle-engine/src/decide.ts:216`
- Harm: Every event is set to "instant", even with no ticket link.
- Smallest fix: Use "unknown" unless there is a ticket link and the event is on.

**U41. Tilly shows only the first opening range of the first day** (row 96)
- Where: `services/agents/src/finder/router.ts:1335`
- Harm: A place open 12 to 3 and 6 to 11 reads "open 12pm to 3pm" for tonight.
- Smallest fix: Pick the range that meets the asked time, and name the day.

**U42. Plan picks: "open at 19:00 · about KSh 1,500 a head" is saved as text for good** (rows 107, 108)
- Where: `apps/api/src/modules/ask/suggest.ts:163`, `services/agents/src/suggest/agent.ts:192`
- Harm: It stays after the plan moves or the price changes.
- Smallest fix: Do not save hours and price in `pitches.reason`. Draw them live.

**U43. Tilly chat: small cards show price, time and hours with no source or date** (row 104)
- Where: `apps/mobile/src/features/ask/components/OptionCard.tsx:147`
- Harm: The person cannot tell how old it is.
- Smallest fix: Drop the `!compact` condition.

**U44. Tilly's live web finds: "checked just now" on a page read up to 12 hours ago** (row 114)
- Where: `services/agents/src/finder/router.ts:825`, `services/agents/src/finder/cache.ts:16`
- Harm: It always looks new.
- Smallest fix: Save the time the page was read and use it.

**U45. Tilly cards: the source name, its link and its date can be three different sources** (row 105)
- Where: `apps/api/src/modules/ask/catalog.ts:317`, `apps/api/src/modules/ask/catalog.ts:350`, `apps/api/src/modules/ask/catalog.ts:434`
- Harm: "From the overture Maps" can link to the venue's own site.
- Smallest fix: Name the source of the link that is given, and use its date.

**U46. Web Tilly: "From KSh 1,800" for a place** (row 98)
- Where: `apps/web/app/(consumer)/ask/model.ts:46`
- Harm: It is the average a head, not the lowest. The phone is right.
- Smallest fix: "about KSh 1,800 a head" for a place.

**U47. Place price has no date on any screen** (row 24)
- Where: `apps/web/src/consumer/lib/format.ts:20`, `apps/mobile/src/features/explore/hub/words.ts:24`
- Harm: An old price reads as today's. The date is stored.
- Smallest fix: Send the date and show "as of Nov 2026" when it is old.

**U48. "12 min drive" and "12 min from Westlands"** (rows 26, 110)
- Where: `apps/mobile/src/features/explore/hub/words.ts:159`, `apps/web/app/(consumer)/search/model.ts:277`
- Harm: A straight-line estimate, with no roads or traffic, shown as fact.
- Smallest fix: Put "about" in front.

**U49. Phone Night: "Leave in about 20 min, at 6:15pm, to be there on time"** (row 59)
- Where: `apps/mobile/src/features/night/logic/leave.ts:10`, `apps/mobile/src/features/night/screens/Night.tsx:79`
- Harm: It uses 45 minutes until the person picks, and does not say so. The web does.
- Smallest fix: Copy the web line: "Until you say, we use 45 minutes."

**U50. Phone: "Most of you are free 7 to 9pm"** (row 58)
- Where: `apps/mobile/src/features/plan/screens/PlanHome.tsx:257`
- Harm: Said even when 2 of 6 are free.
- Smallest fix: "Most" only above half. Else "Best time so far".

**U51. A night with no end time gets a made-up 3-hour end** (row 62)
- Where: `apps/mobile/src/features/night/logic/card.ts:17`, `apps/web/app/(consumer)/night/_night/card.ts:19`
- Harm: "Until about 10pm" goes to family in the share text.
- Smallest fix: Leave the end out when it is not known.

**U52. Push: "X just opened"** (row 125)
- Where: `services/notify/src/templates.ts:286`, `services/notify/src/producers.ts:311`
- Harm: It means new on our list this week. An old bar can be sold as new.
- Smallest fix: "New on Plansy: X."

**U53. Push and WhatsApp: "3 ideas for Saturday"** (row 129)
- Where: `services/notify/src/templates.ts:262`, `services/notify/src/producers.ts:156`
- Harm: The ideas can be Friday or Sunday events.
- Smallest fix: "3 ideas for this weekend".

**U54. Activity list keeps "tonight", "opens tomorrow" and "has a table for 4" for days** (row 132)
- Where: `apps/mobile/src/features/activity/index.tsx:190`, `services/notify/src/api.ts:130`
- Harm: Old words read as new.
- Smallest fix: Leave out alerts whose expiry has passed.

**U55. Web Takes with no date, and place-page dates with no year** (rows 150, 151)
- Where: `apps/web/app/(consumer)/takes/_components/TakesFeed.tsx:111`, `apps/web/app/(consumer)/seen/_components/SeenPages.tsx:67`, `apps/web/app/(consumer)/takes/[takeId]/page.tsx:32`, `apps/web/app/(consumer)/_lib/TakesPanel.tsx:75`
- Harm: An old opinion looks current.
- Smallest fix: Show the date on each, with the year when it is not this year.

**U56. Venues are told to confirm hours once a month; guests see hours go old after 7 days** (row 186)
- Where: `apps/web/app/(venue)/_components/listing/ListingPage.tsx:58`, `apps/api/src/modules/venue/rules.ts:203`
- Harm: The rule for guests and the advice to venues do not agree.
- Smallest fix: One limit for both. Nilay's choice: weekly, or a longer limit for hours a venue confirmed.

**U57. Site: "What's on, checked today."** (row 194)
- Where: `apps/site/src/components/sections/Promises.astro:22`
- Harm: Events are read nightly and places weekly.
- Smallest fix: "What's on, with the date we checked it."

**U58. Site: "a person checks anything new or unclear"** (row 195)
- Where: `apps/site/src/components/sections/Promises.astro:25`, `apps/site/src/components/sections/Faq.astro:32`, `services/discovery/src/discovery/scoring.py:329`
- Harm: A new event that scores 0.90 or more goes live with no person.
- Smallest fix: "Software checks every listing. A person checks anything unclear."

**U59. Site: invented listings marked "Checked 2 hours ago", with prices** (row 196)
- Where: `apps/site/src/components/sections/Promises.astro:28`, `apps/site/src/components/art/PhoneHuddle.astro:7`
- Harm: "Example" is only in the text for screen readers.
- Smallest fix: Print "Example" on each picture.

**U60. "Data we buy" and "data providers we pay"** (row 181)
- Where: `apps/web/app/(consumer)/privacy/page.tsx:43`, `apps/site/src/components/sections/Faq.astro:37`
- Harm: Out of date since 8 Dec 2026: free sources only. A privacy page should name the real sources.
- Smallest fix: Name open data, public pages, venues and Takes.

**U61. "Fix your hours, menu, photos and allergy info. Changes go live at once."** (row 198)
- Where: `apps/site/src/components/sections/ForBusiness.astro:16`, `apps/site/src/pages/venues/index.astro:23`, `apps/web/app/(venue)/_components/VenueHome.tsx:26`
- Harm: Menu, photos and allergy info cannot be edited yet.
- Smallest fix: "Fix your hours and details now. Menu, photos and allergy info come next."

**U62. "Their nights out show in Seen"** (row 160)
- Where: `apps/mobile/src/features/seen/Invite.tsx:66`, `apps/web/app/(consumer)/seen/_components/SeenPages.tsx:138`
- Harm: No screen lets anyone share a night out.
- Smallest fix: "Their Takes show in Seen."

**U63. "We'll tell you in the app when Plus opens"** (row 169)
- Where: `apps/mobile/src/features/plus/index.tsx:179`, `apps/web/src/consumer/plus/Plus.tsx:160`
- Harm: Nothing sends that message.
- Smallest fix: "We've noted your interest."

**U64. "Get 60 asks a day with Plus"** (row 168)
- Where: `apps/mobile/src/features/plus/index.tsx:215`, `apps/web/src/consumer/plus/Plus.tsx:220`
- Harm: An undecided number for something not on sale. The "Example" tag is missing when the count is not known.
- Smallest fix: Hide it until Plus is on sale.

**U65. "It doesn't renew by itself"** (row 170)
- Where: `apps/mobile/src/features/plus/index.tsx:107`, `apps/web/src/consumer/plus/Plus.tsx:100`
- Harm: A payment term nobody has decided.
- Smallest fix: Remove it until Plus is decided.

**U66. Admin: "founder alerted" beside a takedown** (row 207)
- Where: `apps/admin/src/components/Countdown.tsx:20`
- Harm: No code sends that alert. Staff may stop chasing a legal deadline.
- Smallest fix: "Tell the founder now", or send it and show when it went.

**U67. Admin: "Hours older than 30 days, status older than 60"** (row 206)
- Where: `apps/admin/app/(console)/quality/page.tsx:107`
- Harm: The shared rule says 7 days.
- Smallest fix: Print the limit from the shared rule.

### Low: small or not shown today (U68 to U89)

**U68. Web place page: "No events listed here in the next two weeks." when the call failed** (row 28)
- Where: `apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:75`, `apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:217`
- Harm: A failure reads as "nothing on".
- Smallest fix: "We can't load events right now."

**U69. "Trending near you" and "What's on nearby" are for the whole city** (row 4)
- Where: `packages/ranking/src/today.ts:24`, `packages/ranking/src/today.ts:26`
- Harm: The list may be across town.
- Smallest fix: "Trending in Nairobi" and "What's on".

**U70. "Every place in Nairobi, each with its source" (web page description)** (row 12)
- Where: `apps/web/app/(consumer)/explore/places-explore.tsx:40`
- Harm: We do not hold every place, and tiles show no source.
- Smallest fix: "Places in Nairobi. Search by name, kind and area."

**U71. "Popular in Nairobi for now." (phone, new person)** (row 34)
- Where: `apps/mobile/src/features/tonight/TonightScreen.tsx:148`
- Harm: Shown even with no Takes or trends in the city.
- Smallest fix: "New here? Save, vote and book, and this learns what you like."

**U72. "A tie. X fits the group's taste a little better and is easier to book."** (row 44)
- Where: `packages/huddle-engine/src/v2/decide.ts:529`
- Harm: The total score decides. Either half may be false.
- Smallest fix: "A tie. X was the better overall fit."

**U73. "Best fit for the group's taste" when nobody gave a taste** (row 64)
- Where: `packages/huddle-engine/src/decide.ts:217`
- Harm: Proved by running the engine.
- Smallest fix: "Best overall fit for the group".

**U74. Share text and link picture: "5 people"** (row 60)
- Where: `apps/api/src/modules/plans/routes.ts:340`, `apps/web/app/(guest)/_og/text.ts:18`
- Harm: It counts people who said no.
- Smallest fix: Count only people approved and not out.

**U75. Guest link: "Picks close 6pm" after 6pm** (row 61)
- Where: `apps/web/app/(guest)/_lib/guest/present.ts:37`
- Harm: A guest thinks there is still time.
- Smallest fix: "Closed at 6pm. The organiser decides soon."

**U76. Web plan steps tick "Booked" after a night nobody booked** (row 63)
- Where: `apps/web/src/consumer/plan/PlanHeader.tsx:13`
- Harm: A wrong record.
- Smallest fix: Tick it only for a confirmed booking.

**U77. Tilly: "Want me to tell you if one shows up?"** (row 113)
- Where: `services/agents/src/finder/router.ts:1373`, `services/agents/src/finder/router.ts:1388`
- Harm: There is no way to say yes.
- Smallest fix: Remove it until there is a button. `services/agents/src/finder/level1.ts:121` splits on these words.

**U78. Push: "X has an offer this week"** (row 128)
- Where: `services/notify/src/templates.ts:292`, `services/notify/src/producers/saved-place.ts:81`
- Harm: It can start next week.
- Smallest fix: Send only when it has started.

**U79. Tilly: "Here are 5 picks" after some are dropped** (row 111)
- Where: `apps/api/src/modules/ask/stream.ts:128`
- Harm: The number can be wrong.
- Smallest fix: Count again after dropping.

**U80. Web Tilly: "You have asked a lot today. Try again tomorrow"** (row 117)
- Where: `apps/web/src/consumer/lib/ask.ts:273`
- Harm: It is a short limit, not the daily one.
- Smallest fix: "You're asking fast. Try again in a minute."

**U81. WhatsApp vote list: "KSh 1,500 a head"** (row 136)
- Where: `services/whatsapp/src/flows/user.ts:217`, `apps/api/src/modules/whatsapp/adapters.ts:150`
- Harm: An estimate with no "about".
- Smallest fix: Add "about".

**U82. WhatsApp, venue said no: "Tilly has new options in your plan"** (row 138)
- Where: `services/whatsapp/src/templates/catalogue.ts:174`
- Harm: Nothing makes them. Not sent today.
- Smallest fix: "Pick another place here", before the template goes for approval.

**U83. WhatsApp: "X is full at 8pm but can do 9:30pm"** (row 139)
- Where: `services/whatsapp/src/templates/catalogue.ts:185`
- Harm: The venue only offered another time. Not sent today.
- Smallest fix: "X can't do 8pm but offers 9:30pm".

**U84. "Usually 20 min" for a venue to reply** (row 141)
- Where: `apps/mobile/src/features/plan/data/booking.ts:125`, `apps/mobile/src/features/plan/data/tillyBookings.ts:129`, `services/agents/src/booking/status.ts:85`
- Harm: A typed number. Shown only with `EXPO_PUBLIC_TILLY_BOOKING=1`.
- Smallest fix: "Waiting for their reply." until there are real times.

**U85. Venue claim: "usually within 1 working day"** (row 188)
- Where: `apps/web/app/(venue)/_components/claim/ClaimFlow.tsx:279`, `apps/web/app/(venue)/_components/VenueHome.tsx:103`
- Harm: Nothing measures or chases it.
- Smallest fix: "We'll check it as soon as we can."

**U86. Venue claim done: "editing your hours ... opens soon"** (row 189)
- Where: `apps/web/app/(venue)/_components/claim/ClaimFlow.tsx:409`
- Harm: Hours can be edited now.
- Smallest fix: "Next: check your hours. Photos and menu open soon."

**U87. Site: "send a voice note"** (row 197)
- Where: `apps/site/src/components/sections/Promises.astro:61`
- Harm: The privacy notice says voice is off (`apps/site/src/pages/privacy/app.astro:80`).
- Smallest fix: "Type it, in the app or on WhatsApp."

**U88. Site: each friend "moves you 10 places up"** (row 199)
- Where: `apps/site/src/components/sections/Faq.astro:45`, `apps/site/src/components/sections/Waitlist.astro:44`
- Harm: No order is kept unless the site has its Supabase settings.
- Smallest fix: Set them, or drop the number.

**U89. Typed times: "about 10 minutes", "20 seconds", "two minutes"** (rows 157, 190, 203)
- Where: `apps/web/app/(venue)/_components/claim/ClaimFlow.tsx:260`, `apps/web/app/(venue)/_components/listing/ListingPage.tsx:58`, `apps/mobile/src/features/takes/Feed.tsx:165`, `apps/web/app/(consumer)/takes/_components/TakesFeed.tsx:103`, `apps/web/app/(consumer)/takes/_components/DidYouGo.tsx:111`, `apps/site/src/components/sections/ForBusiness.astro:28`, `apps/site/src/pages/organisers/index.astro:24`
- Harm: Nobody measured them.
- Smallest fix: Drop the numbers.

## For Nilay to decide

**How old may a place check be before a screen says so?** Three limits are in use: 7 days (the shared rule), 30 days (place pages and the venue area), and none (cards, search, Tilly). Recommended: 7 days everywhere, as already written in `packages/contracts/src/data-rules.ts:22`. The cost: until places are checked weekly, most will read "Usually open".

## What was not proven

- This was a reading of the code. The app was not run, no database was read, and no tests were run.
- Two parts were proved by running the code on made-up rows: the match percent (U33) and the plan reasons (U9, U39 and U73).
- What the live servers have set was not checked: switches, keys, job schedules, and rows in the database.
- Whether people keep the promises "within 24 hours" and "within 5 working days" was not checked.
- Admin: the activity, advisories, collections, editorial, moderation and staff pages were only skimmed. The sums behind the data quality numbers were not read line by line.
- The privacy notice's 24-month statistics store was not checked.
- Legal pages were searched for numbers, not reviewed.
- PF21, PF22, PF23, PF25, PF26 and PF27 are being built now. Screens they add or change are not covered.
