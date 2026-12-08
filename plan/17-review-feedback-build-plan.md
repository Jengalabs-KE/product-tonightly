# 17. Review feedback: answers and build plan (8 Dec 2026)

Nilay reviewed Plansy on staging on 8 Dec 2026 and gave 24 points (F1 to F24). We added 21 of our own (T1 to T21), then 31 more from research (T22 to T52) by working back from the sprint goal. Every point is answered below and placed in one of five build phases. Nothing is built until Nilay approves this plan. Readable copy (Claude Doc): https://claude.ai/artifact/7ysNJShn5bNUXTNAHTjyhe. Live status per point: the "Feedback tracker" in the review checklist, https://claude.ai/artifact/V82uf8Jw4SBtWcD2XgivWJ.

**Sprint plan:** the full Plansy sprint, every item placed, is `plan/19-sprint-plan-2026-12-08.md`. This list is the Plansy lane (§4, P0 to P5) of the 8–15 Dec sprint plan, `agency-plan/plans/SPRINT-PLAN-2026-12-08.md` (commit ba0447869). Checked 8 Dec: every F1–F24 and T1–T21 is in that lane. Nothing starts until Nilay says when.

The order: fix what is broken first, get the data in, design the new screens in one session with research, then build what Nilay approves. Everything stays free (decision 40); anything paid is named and waits for Nilay.

## Sprint goal and how we know it is met

Goal (Nilay, 8 Dec): by the end of this sprint Plansy is complete for full use. The data is correct, suggestions are relevant, sign-in and security work, the scrapers and pipeline run on their own, every page is restructured and much better, and the group flow works for both quick and complex nights.

The sprint is done when every check below passes on staging, on a phone, in light and dark:

| Area | Done when |
| --- | --- |
| Data | 9 in 10 of a 100-place Nairobi sample checked by hand are open, in the right spot, the right category, with hours; no offices in going-out lists; events for the next 14 days listed |
| Pipeline | Places, events and trends refresh on a schedule on the server without anyone starting them; a failed run alerts and retries; a takedown is honoured within 24 hours |
| Suggestions | On a fixed set of 50 real Nairobi asks, at least 4 in 5 answers are good picks (scored by hand); Today, Explore, Pitch a spot and Tilly use the same engine |
| Sign-in and security | Sign-up, sign-in, sign-out, no-account mode and account deletion all work; consent asked for contacts and location; guest links cannot be guessed or abused; a security review finds no blocker |
| Group flow | A made-up group of 1, 3 and 12 people each gets from "start a plan" to "It's on" with a booking, by Simply decide and by the full vote, guests included, with no dead ends |
| Pages | Every page has been redesigned to prototype v3, with empty, loading and error states |
| Complete | One end-to-end test runs the whole journey; nothing on the review checklist is marked Broken |

## Working back from the goal: our own list (T1 to T21)

These are gaps we found by working back from the goal. They are not in Nilay's feedback, but the goal cannot be met without them. Each has a phase in the build plan below.

| # | Gap | What we will do | Phase |
| --- | --- | --- | --- |
| T1 | The same place appears once per source | Merge places across Overture, OpenStreetMap, Foursquare and our scraper into one record, keeping each source's credit | 2 |
| T2 | Most places have no photo | Free photos only: venue websites' own images (credited, removed on request), venue claims, Takes photos; art stands in otherwise | 2 |
| T3 | No one checks data quality | A data-quality page in admin: coverage of hours, phones, photos and categories by area; the 100-place hand check | 2 |
| T4 | Data goes stale | Scheduled refresh jobs on the server (places weekly, events daily, trends hourly), with retries and an alert on failure | 2 |
| T5 | Takedowns are not tested end to end | A takedown drill: request in admin, removed from every source and cache within 24 hours | 2 |
| T6 | Every screen ranks places its own way | One suggestion engine used by Today, Explore, Pitch a spot and Tilly: distance, open now, tastes, trending, friends, budget | 3, then 4 |
| T7 | New users have no tastes yet | A short taste pick at sign-up (vibes, food, budget, areas); skippable; improves with every save and vote | 3, then 4 |
| T8 | We cannot tell if suggestions are good | A fixed set of 50 real Nairobi asks with hand scores, re-run after every change to the engine or Tilly | 3 |
| T9 | Sign-in has no security review | Session expiry, sign-out everywhere, rate limits on sign-in and guest routes, guest-link secret set on both sites, a full security review | 4 |
| T10 | Privacy rights are not all in the app | Account deletion, download my data, consent for contacts and location, all in Me | 4 |
| T11 | Real sign-in codes cost money | The SMS code stays dummy on staging; before launch a paid SMS service is needed (Nilay decides; priced first) | 5 |
| T12 | People miss what is happening in their plans | Free web and phone notifications: invited, your turn to vote, it's decided, booking confirmed, tonight's reminder | 4 |
| T13 | Votes and pins lag | Live updates for vote totals and plan changes, with a fallback that refreshes | 4 |
| T14 | Screens break when there is nothing to show | Empty, loading and error states on every page, written in Plansy's voice | 4 |
| T15 | Slow on Kenyan mobile data | Page weight budget and a low-data mode check on a throttled 3G profile | 4 |
| T16 | No one sees crashes | Free error reporting on web, phone and API | 4 |
| T17 | The test link changes when the server restarts | A test link that stays the same (a free option first; a domain costs money, Nilay decides) | 1 |
| T18 | No test runs the whole journey | One end-to-end test from sign-up to It's on to square up, guests included, run before each staging deploy | 4 |
| T19 | Venue owners cannot see or answer bookings | Venue side: see requests from the booking agent, confirm or decline, update hours and photos | 3, then 4 |
| T20 | No way to know if people use it | Free, privacy-respecting usage counts (plans started, decided, booked), no personal data | 4 |
| T21 | Places are not sorted into going-out categories, and new places arrive unsorted (Nilay, 8 Dec) | One Plansy category list (restaurant, bar, club, lounge, café, rooftop, live music, event venue, everyday). Every place gets one on import: source categories mapped first, a cheap AI check for unclear ones, low-confidence ones to an admin review queue. New places from any source are categorised the same way on arrival; only going-out categories show in the app | 2 |

## Every point, answered

| # | Nilay said | Our answer | What gets built | Phase |
| --- | --- | --- | --- | --- |
| F1 | The app is Plansy, not "tonightly" | Agreed. Rename everywhere a user can see it | New wordmark, mark and app icon from `brand/v2/logo`; every visible "tonightly" on web and phone (list in plan/16 R3). Code names stay | 1 |
| F2 | Explore shows offices and everyday places | Agreed. Going-out places only by default | One "going-out" category set used by Explore, Today, search and Pitch a spot; everyday places only behind a filter | 1 |
| F3 | None of the collections work | A bug. Fix and check each one | Find why each collection fails (admin `collections`, API `discovery.ts`, Explore `ItemCard`), fix, test every collection on staging | 1 |
| F4 | Sign-up as well as sign-in; usable without an account | Agreed | Sign-up and sign-in pages (dummy code check, decision 44). No-account mode keeps plans and saves on the phone and moves them to the account on sign-up | 4 |
| F5 | Light and dark mode; cleaner, Apple-like | Agreed | Light theme beside dark in both kits, follows the phone, switch in Me. Clean-up of spacing, type and cards | 4 |
| F6 | Illustrations poor, not Nairobi or Plansy | Agreed | New art set in a Plansy style drawn from Nairobi scenes (rooftop bars, nyama choma, live music, matatu art), also for collections | 4 |
| F7 | Today too simple; must be immersive and addictive | Agreed. Redesign first, with research | Netflix-style rows: trending near you, trending on social media with the numbers, what's on nearby, visited, want to go, our picks | 3, then 4 |
| F8 | Accurate places, reviews, events, social trends; free | Agreed: free sources and our own scraper. We do not build CAPTCHA, bot-block or login workarounds; Nilay runs that part himself if he chooses | Free-source plan first (scheduled 8 Dec 18:07). Then: Foursquare open places data, OpenStreetMap hours and phones, Google Places free allowance (terms checked), our own public-page scraper for venue and event pages, Instagram hashtag search once Meta verification is done, our own in-app trend signals (saves, pitches, Takes, picks) and one trending score | 2 |
| F9 | Tilly answers badly, does not recommend or book | Agreed. Rebuild on the new data | Tilly answers from real places, trends and the person's tastes; books through the agent (F14). Tested against 50 real Nairobi asks | 3, then 4 |
| F10 | Explore is a boring list | Agreed. Redesign with Today | Trending places and events, picks from tastes, premium map (tap a pin, the place opens), search-as-you-type, full place page with Book with Tilly and Add to plan | 3, then 4 |
| F11 | Shared plan link says "expired"; guests need no sign-in | A bug, fix first. Likely cause: staging runs a build without the guest routes (main `405c6e9c`) | Redeploy staging from main, check the guest link end to end; guests vote, pitch and ask Tilly without an account | 1 |
| F12 | Make a plan is hard to use | Agreed. Redesign the plan page | Time slots by kind of night; bigger time picker; add people from recents and groups; Not tonight as free text; search with cards to pitch from; Pitch from Today and Explore; going-out places only; UI and UX audit (dropdown arrows) | 3, then 4 |
| F13 | Pitch limit for big groups; a Simply decide mode | Agreed, must-have | One to three pitches each. Simply decide: organiser gets strong suggestions and picks; if someone rejects, the second best comes up | 3, then 4 |
| F14 | Send the agent to book, with a live status screen | Agreed. Demo first, real later | Status screen: WhatsApp message, then phone call, each request's state. Demo venues first. Real messages and calls need WhatsApp Business and a paid call service (Nilay decides) | 3, 4, then 5 |
| F15 | No way to review as a non-organiser | Agreed | Staging-only "View as" switch (organiser, friend, guest) and demo plans at every stage | 1 |
| F16 | A smooth group workflow | Agreed | Saved, named groups; reuse a past plan's group; suggested groups; web sign-ins are the same members as app users; contacts only with consent | 3, then 4 |
| F17 | Undo after calling off a plan | Agreed | Undo for a few seconds; "Bring it back" later | 1 |
| F18 | Decide by list or by swipe, with photos, reviews, social posts | Agreed. Research and design | Places in play as a list or full-screen swipe cards; matches show as they form. Respia 2020 swipe flows reused | 3, then 4 |
| F19 | A plan is stuck with no one else in it | A bug | The organiser alone can always decide, book or invite later | 1 |
| F20 | The plan decides before everyone has joined | Agreed | "Join and pitch" step with a time set by the organiser, then the vote; decides only when all have voted or time ends | 3, then 4 |
| F21 | The logic that picks the winner is not right | Agreed. Simulate and improve | Write today's rules, simulate many made-up groups, fix bad picks, re-run. Ends with winner, reason and runner-up; organiser confirms, books or overrides. Careful review | 3, then 4 |
| F22 | Apply the same ideas everywhere, Takes included | Agreed | Our own review of areas 6 to 9, 11, 12 (scheduled 8 Dec 18:23); Takes redesign in the design session | 0, then 3 |
| F23 | Use open-source scraper and pipeline repos; find and evaluate them | Agreed. First look (8 Dec): agency-plan `research/notes/ai-tooling/2026-12-08-open-source-scrapers-social-and-web.md`; P0 starts from it. Evaluated tonight (with the free-source plan, `plan/18`): crawling frameworks, place and review scrapers, social and event scrapers, schedulers; licence, upkeep, what each gets, ban and legal risk. Ones that get round bot blocks or logins are marked for Nilay to run himself; our pipeline uses the rest | 0, then 2 |
| F24 | Tilly must be useful: the features of a real booking assistant | Agreed. Full feature set below ("Tilly as a booking assistant"); designed in Phase 3, built in Phase 4 | 3, then 4 |

## Tilly as a booking assistant (F9, F24)

What Tilly must do by the end of the sprint. Booking and payment rules get the careful review (repo rule 4).

| Stage | Tilly does |
| --- | --- |
| Understand | Reads plain requests ("somewhere chill in Westlands for 6 on Friday, one vegetarian, under 2,000 each"): people, date, time, area, budget, vibe, food needs. Asks at most one question when something key is missing |
| Suggest | Three places with a reason each, photo, open or not at that time, distance, price, trending and friends' Takes. "More like this" and "Not this" refine the next three |
| Check | Availability at demo venues now; at real venues through the venue side (T19) or partner feeds |
| Book | A table for N at a time, with requests (birthday, outdoor, quiet corner); always confirms with the person before sending; shows the live status screen (F14); suggests the next best if declined |
| Change | Moves, resizes or cancels a booking; joins a waitlist; tells the group |
| Group | Starts a plan from the chat, invites the group, runs Simply decide or the vote, books the winner |
| Events | Finds events, shows times and prices, links to the ticket seller |
| On the night | Reminder, directions, ride link, "running late" message to the venue |
| After | Bill split, a prompt to leave a Take |
| Remembers | Tastes, usual areas, dietary needs, favourite places, people they go out with (with consent) |
| Limits | Free for everyone, guests included, with a fair daily limit; never pays or commits money without the person's yes; says when it does not know |

Tilly is tested on the 50-ask set (T8) plus 20 booking scripts (book, change, cancel, declined, waitlist) before it ships.

## Build phases

### Phase 0: tonight after the reset (8 Dec, about 18:00 EAT)

Two jobs are scheduled in the Mac session. Both are writing only, no code.

- F8 free-source plan: what each free source covers in Nairobi, its limits and terms, the gaps.
- F22 our own review of areas 6 to 9, 11 and 12, written into the checklist.

### Phase 1: fix what is broken (about 2 days)

Small, separate fixes. Each on its own branch, tested on what it touches, merged to main the same day, then one staging redeploy.

| Order | Item | Model |
| --- | --- | --- |
| 1 | F11 redeploy staging from main and fix the guest link | Sonnet |
| 2 | F1 Plansy rename | Sonnet |
| 3 | F2 going-out places only | Sonnet |
| 4 | F3 collections | Sonnet |
| 5 | F19 plan stuck alone, F17 undo | Opus |
| 6 | F15 View-as switch and demo plans (made-up people only) | Opus |

Also T17, a test link that stays the same.

Done means: Nilay can open a shared plan as a guest, sees only going-out places, every collection opens, and the name is Plansy everywhere.

### Phase 2: free data (about 3 days, after Nilay approves the source plan)

| Order | Item | Model |
| --- | --- | --- |
| 1 | Foursquare open places data and OpenStreetMap hours and phones into the place store | Opus |
| 2 | Going-out categories cleaned on the merged data | Sonnet |
| 3 | Our own public-page scraper: venue websites and event listings (robots.txt and terms respected) | Opus |
| 4 | In-app trend signals and one trending score per place | Opus |
| 5 | Instagram hashtag trends, once Meta verification is done (decision 6) | Opus |

Also T1 to T5 and T21: going-out categories for every place, new ones included; one record per place, free photos, a data-quality page, scheduled refresh with alerts, a takedown drill.

Done means: Nairobi going-out places with hours, phones and photos where free sources have them; events listed; a trending score that moves.

### Phase 3: one design session with research (about 2 days)

Opus, with research on top feed, map, group-decision and swipe apps, and Respia's 2020 designs. Fable for the decision rules (F21) and the booking agent (F14), per repo rule 4.

Also T6 to T8 and T19: one suggestion engine, a taste pick at sign-up, the 50-ask test set, the venue side of bookings.

Output: prototype v3 (phone, light and dark) covering Today (F7), Explore (F10), the plan page (F12, F13, F16, F18, F20), the decision logic with its simulation report (F21), Tilly and the booking status screen (F9, F14), sign-up (F4), the new art direction (F6) and Takes (F22). Nilay approves before any build.

### Phase 4: build what Nilay approved (about 5 days)

Order, so each step has what it needs:

1. UI kit: light theme, Apple-like clean-up, new art (F5, F6).
2. Sign-up, sign-in and no-account mode (F4).
3. Today and Explore (F7, F10), on Phase 2's data.
4. Plan flow: groups, join and pitch, list or swipe, Simply decide, new decision logic, organiser confirm (F12, F13, F16, F18, F20, F21).
5. Tilly and the booking agent on demo venues (F9, F14).
6. Takes and the areas from our own review (F22).
7. Our own list: the suggestion engine and taste pick (T6, T7), security and privacy (T9, T10), notifications and live updates (T12, T13), empty and error states (T14), speed on mobile data (T15), error reporting (T16), the end-to-end test (T18), the venue side (T19), usage counts (T20).

Each step: tests on what it touches, Opus review until clean (cap three), screenshots at phone size in light and dark, merged and redeployed.

### Phase 5: needs money or outside accounts (Nilay decides)

- Real WhatsApp booking messages: WhatsApp Business, after Meta verification.
- Real booking phone calls: a paid call service, priced before Nilay decides.
- Android test build (checklist decision 5).
- Real SMS sign-in codes before launch (T11), priced first.
- A fixed domain for the test link, if no free option works (T17).

## What Nilay needs to decide

| # | Decision | Blocks |
| --- | --- | --- |
| 1 | Approve this plan | Everything after Phase 0 |
| 2 | Approve the free-source plan (tonight) | Phase 2 |
| 3 | Checklist decisions 3 (event sources) and 6 (Meta verification) | Events and Instagram trends |
| 4 | Prototype v3 | Phase 4 |
| 5 | WhatsApp Business and a phone-call service | Phase 5 |

## Rules that hold throughout

- Nothing paid without Nilay (decision 40).
- No scraper we build gets round CAPTCHAs, bot blocks or logins (repo rule 1).
- No real people's data in fixtures or demo plans (repo rule 2).
- No GitHub Actions; lean tests on what changed (repo rule 11).
- Usage: launch nothing new from 85% weekly.

Day counts are estimates for planning, not promises.

## Research: our own tasks T22 to T52 (8 Dec)

Five research passes on 8 Dec: going-out discovery apps, group-planning apps, booking platforms and AI booking agents, Nairobi needs, and Respia's 2020 designs. Each gap below is needed for the sprint goal. "Must" marks what the goal cannot pass without; the rest spill to the next sprint first. Sources were opened by the researchers; where only a search snippet backed a claim, it is marked "snippet".

### Discovery and suggestions

| # | Gap | What we will do | Source | Stage | Must |
| --- | --- | --- | --- | --- | --- |
| T22 | "Trending" as a raw count always shows the same big venues | Trending = rise in saves, pitches and Takes against the place's own and its category's normal level, with a minimum-activity floor. Three rows: Trending, New and rising, Reliable | [Google Maps lists](https://www.androidauthority.com/google-maps-dining-list-2026-3720627/), [Hoodline method via CBS](https://www.cbsnews.com/newyork/news/new-york-trending-food-scene-october) | P2 2.8, P3 3.9 | Must |
| T23 | Cards don't say why they are suggested | A match score and a one-line reason on every Today, Explore and swipe card ("4 friends saved it · near you · open now"), from the one engine | [Google Maps "Your match"](https://blog.google/products-and-platforms/products/maps/now-available-new-ways-explore-google-maps/), [Beli](https://apps.apple.com/gb/app/beli/id1478375386) | P3 3.9, P4.3 | Must |
| T24 | Today looks the same at 11am and 11pm | Row order follows time and day; chips Tonight, Tomorrow, This weekend, Late night; a "Right now" mode for walk-in places open now | [Google Maps Explore](https://support.google.com/maps/answer/10014587); Respia `text/Wireframe_analysis_.note.txt` | P3 3.1, P4.3 | Must |
| T25 | Stale items make data look wrong | A maximum age per item (events drop at start time; Takes and photos 90 days); an area switcher (Westlands, Kilimani, Karen); "checked <date>" on every place page | [TikTok Nearby](https://newsroom.tiktok.com/tiktok-nearby-discover-whats-happening-around-you?lang=en-GB), [Time Out](https://www.timeout.com/things-to-do/how-we-do-the-do-list) | P2 2.11, P4.3 | Must |
| T26 | Explore has no quick filters or vibe tags | One-tap chips (open now, distance, price, rating); a short tag list on Takes (date night, chill, with friends, quick bite), shown on the place page and used as filters | Respia `text/RESPIA_ADMIN_Tags_feature.docx.txt`, `D-whiteboards-and-screens.md` §C | P3 3.2, P4.3 | Must |
| T27 | People find places on TikTok and Instagram, then lose them | A share target and a paste-link box: a shared link becomes a saved place in "Want to go". User-sent links only, no scraping | [Corner](https://apps.apple.com/app/id1668282277) | P3 3.1, P4.3 | Spill |
| T28 | No reason to come back between plans | Follow venues and organisers; a "new at places you follow" row; "tell me if a table or ticket frees up" | [DICE](https://apps.apple.com/gb/app/dice-live-shows/id898358948), [Resy Notify](https://resy.com/join/resources/how-to-fill-empty-seats-with-resy-notify/) | P3, P4.7 | Spill |
| T29 | Thin data at launch makes Today feel empty | A small editorial lane: 10 to 20 hand-picked places per area each month, each with a reason | [Time Out DO List](https://www.timeout.com/things-to-do/how-we-do-the-do-list) | P2, P4.3 | Must |
| T30 | Tilly could send people into the CBD on a protest day | An admin advisory flag per area and date; Today and Tilly warn or hide; one protest-day ask in the 50-ask set | Business Daily and The Star on the June 2025 CBD closures (snippet) | P2, P3 3.10 | Must |

### Takes and reviews

| # | Gap | What we will do | Source | Stage | Must |
| --- | --- | --- | --- | --- | --- |
| T31 | Place pages feel thin | A Take can tag a dish; a "Popular here" strip ranked by mentions; quick reactions on Takes | [Yelp Popular Dishes](https://engineeringblog.yelp.com/2019/10/discovering-popular-dishes-with-deep-learning.html); Respia `text/App_Specs_.docx.txt` item 7 | P3 3.8, P4.6 | Spill |
| T32 | No review-integrity or photo-consent rule | Written rule: paid placement never changes which Takes or reviews show. Photos: venue-owned with credit and takedown, no identifiable people without consent, a consent field on Takes photos | Respia `B-business-record.md` §10–11; [ODPC fine, Feb 2026](https://ppc.land/kenya-fines-a-health-app-kes-50-000-for-using-a-doctors-photo-without-consent/) | P0 0.4, P2 2.4 | Must |

### Group flow

| # | Gap | What we will do | Source | Stage | Must |
| --- | --- | --- | --- | --- | --- |
| T33 | Invites arrive in WhatsApp as bare links | A share card for plans, places and events (image, title, "A friend invited you to …", under 100 KB), tested in a real WhatsApp group; invite and vote-reminder messages through a free wa.me share | [Luma](https://help.luma.com/p/update-to-reminders-on-luma), [WhatsApp Events](https://digitaltrends.com/phones/whatsapp-events-adds-guest-invites-and-a-new-events-home) | P1, P4.4 | Must |
| T34 | No-replies stall plans | "Nudge N people" button; automatic reminders to non-voters at half-time and 1 hour before the vote closes | [Partiful](https://help.partiful.com/hc/en-us/articles/27427497469595-How-do-I-message-guests-who-haven-t-RSVP-d-yet), [Doodle](https://help.doodle.com/en/articles/9457346-how-do-i-set-a-deadline-limit-participants-send-automatic-reminders-or-make-my-group-poll-hidden) | P3 3.3, P4.4 | Must |
| T35 | Drop-outs on the day break the booking and the split | Going, Maybe, Can't go; a "Still coming? Yes / No / Late" check about 2 to 3 hours before; a "no" updates the headcount and offers the organiser "resize the booking?" | [Partiful reminders](https://help.partiful.com/en-us/articles/15525436-what-event-reminders-do-you-send), [SevenRooms](https://sevenrooms.com/en/platform/acquire/waitlist/) | P3 3.3, P4.4 | Must |
| T36 | Big tables and ticketed nights have a hard limit | Organiser sets "max people"; extras wait in line; a drop-out offers the seat to the next person | [Luma waitlist](https://help.luma.com/p/waitlist) | P3 3.3, P4.4 | Spill |
| T37 | Nobody is told when the organiser changes the plan | A pinned "note from the organiser"; Going and Maybe people are told when it is posted or when time, place or booking changes | [Apple Invites](https://techcrunch.com/2025/02/09/how-to-use-apples-new-event-planning-invites-app/) | P3 3.3, P4.4 | Must |
| T38 | A vegetarian guest can end up at a steakhouse | Three taps at join (food needs and allergies, max spend, can't travel to); the same in the taste pick; used as hard filters in Simply decide, the vote and Tilly | [Partiful](https://help.partiful.com/hc/en-us/articles/26526377667739-Why-use-Partiful); Respia `text/App_specification.docx.txt` §2 | P3 3.3, P4.4 | Must |
| T39 | The loudest friend sways the vote | Organiser switch: "hide votes until the vote closes" | [Doodle hidden poll](https://help.doodle.com/en/articles/9457346-how-do-i-set-a-deadline-limit-participants-send-automatic-reminders-or-make-my-group-poll-hidden) | P3 3.4, P4.4 | Spill |
| T40 | Equal splits are unfair, and nobody chases payment | Equal or pick-your-items split from a typed or photographed bill; service charge and VAT shared in proportion; guests join by link; a "who has paid" list with M-Pesa "send to the payer" details and "paid in cash". Plansy never holds money | [Splitwise Itemize](https://thepaypers.com/payments/news/splitwise-launches-itemize-receipt-splitting-feature-in-the-us-and-uk) | P3, P4.4 | Must |
| T41 | The night ends and the link goes dead | A shared photo album on each finished plan, guests included, and "Plan your own night" on the guest page | [Apple Invites](https://techcrunch.com/2025/02/09/how-to-use-apples-new-event-planning-invites-app/) | P4.6 | Spill |
| T42 | Getting home safe is only a ride link | Bolt, Uber and Little deep links; "share my trip"; a "home safe?" ping to the group | [Ipsos for Bolt, Kenya](https://www.kenyans.co.ke/news/117854-94-cent-riders-say-hailing-apps-safer-matatus-ipsos-report); `docs/product/03` E5 | P3 3.5, P4.5 | Must |

### Tilly and booking

| # | Gap | What we will do | Source | Stage | Must |
| --- | --- | --- | --- | --- | --- |
| T43 | Venues have no simple way to answer | A fixed venue request ("Table for 6, Fri 8pm, name. Reply 1 = yes, 2 = other time, 3 = full"); a "confirmed by venue" state; a time-out ladder (WhatsApp, wait, nudge, call, next best); never "booked" without the venue's reply; a "wrong booking, undo" path | [Dineplan WhatsApp](https://learn.dineplan.com/whatsapp-booking-notification-roll-out), [Gemini calls](https://www.remio.ai/post/gemini-call-for-me-makes-business-calls-but-trust-is-the-real-hold-time) | P3 3.5 (Fable), P4.5 | Must |
| T44 | Tilly can imply a table exists when nobody knows | Every suggestion carries a status: Live slot, Asked venue, Typical hours only, Unknown; only places that can fit the party; a shared Tilly chat link friends can continue | [Google AI Mode](https://blog.google/products/search/ai-mode-agentic-personalized/?Sid=1) | P3 3.5, P4.5 | Must |
| T45 | No-shows and dead venues will sink trust | Per-user no-show count and a cap on open bookings; per-venue reply rate and time; only venues above a line are "bookable" | [OpenTable policy](https://www.tastingtable.com/1179757/the-opentable-reservation-penalty-youll-want-to-avoid), [Resy fraud](https://resy.com/join/resources/restaurant-reservation-fraud/) | P3 3.5, P4.5 | Must |
| T46 | Calls and messages must say they are AI | Disclosure script ("I'm Tilly, an AI assistant booking for [first name]"), a recording line, a per-venue "no AI requests" flag. Kenyan legal advice before any real call (Nilay) | [Google Ask for Me](https://www.macrumors.com/2025/01/30/google-search-ask-for-me/) | P3 3.5, P5 | Must |
| T47 | Venues that want a deposit have no flow | Design only this sprint: amount, refund rule and who is paid shown; the person approves an M-Pesa prompt. A payment state spec first (pending, paid, failed, unknown, settled by status query; one ID per payment). Build waits for Nilay (payments rule) | [Eat App, Bamba Nairobi](https://eatapp.co/reserve/bamba), [STK Push failures](https://kolonell.com/en/blog/mpesa-stk-push-timeout-retry-handling-kenya-2026) | P3 3.5 (Fable), P5 | Must (design) |
| T48 | Tilly's Swahili and Sheng are untested | 15 of the 50 asks in Swahili, Sheng or mixed, text first; publish the failure rate | [IEEE Spectrum](https://spectrum.ieee.org/swahili-speech-recognition) | P3 3.10 | Must |

### Platform and Kenya

| # | Gap | What we will do | Source | Stage | Must |
| --- | --- | --- | --- | --- | --- |
| T49 | New Safaricom prefixes (0118, 0119, 0140–0143, 0180–0182) break naive checks | One phone normaliser (07, 01, +254, 254 to one form) with a test set, used by sign-in, contact matching and M-Pesa | [Tech-ish, Aug 2026](https://tech-ish.com/2026/08/10/safaricom-new-prefixes-0118-0140-0180/) | P1, P4.2 | Must |
| T50 | "Fast on mobile data" has no numbers | First screen under 300 KB; photos lazy and under 40 KB; a low-data switch; tested on a cheap Android phone | [Techweez bundle prices](https://techweez.com/2025/11/28/safaricom-data-bundle-cuts/) | P3 (budget), P4.7 | Must |
| T51 | Event sources are thin and scam links exist | Add Myjiji, Quicket Kenya, Madfun, allevents.in, EatOut and Eat App, Nairobi Restaurant Week to plan/18; a fallback of venue pages and promoter-submitted listings; official ticket links only, never a personal number or till | [Ticket sites compared](https://paybillke.com/guides/ticket-sites-kenya-compared), [EatOut](https://en.wikipedia.org/wiki/EatOut) | P0 0.1, P2 2.6 | Must |
| T52 | Launch needs ODPC registration | ODPC registration (controller, and processor if needed), a named DPO, an impact assessment for location, contacts and photos. KES 4,000 per registration: Nilay decides; a lawyer confirms the thresholds | [ODPC FAQ](https://www.odpc.go.ke/faqs/); `docs/product/12` | P5, Nilay | Must (before launch) |

### Next sprint, not this one

Progress on collections and shareable lists ([Google Maps](https://blog.google/products-and-platforms/products/maps/now-available-new-ways-explore-google-maps/)); follows and public profiles, a menu tab, a group chat with a "Tonight at …?" prompt, occasion columns (Respia `App_Specs_.docx.txt`, `B-business-record.md` §10). Menus and allergen data need sources we don't have yet.

## Appendix: not yet in the sprint lane, 8 Dec

Checked against agency-plan `plans/SPRINT-PLAN-2026-12-08.md` §4 "Plansy" at commit 2bbb3a835, and against everything raised in the review-sheet session and the review checklist. Every F1–F24 and T1–T21 is in the lane; these items are not yet named there.

### Data finding

| # | Item | Where it came from |
| --- | --- | --- |
| N1 | Google Places free monthly allowance as a source, terms checked first (display and storage limits) | Session: F8 answer to Nilay; plan/17 F8 |
| N2 | Overture named as a source that stays and is refreshed by the scheduled jobs (57,837 Nairobi places already loaded) | STATUS 7 Dec; plan/17 F8, T1 |
| N3 | Venue claims and partner feeds as data sources | Session: F8 answer; docs/product/08 |
| N4 | Where review data comes from: our own Takes, plus short reviews from a free API with credit. Nilay's overall feedback asks for accurate reviews; the lane has no review source | Nilay overall point 1; session F8 answer |
| N5 | TikTok trends: no free route found; the scraper note puts TikTok-Api in Nilay's own lane. Needs a decision or a named gap | Nilay F8 ("all social media data"); scraper note |
| N6 | OpenStreetMap hours and phones were never matched on staging: `bin/run.sh` offers only `overture`; run `python -m tonightly_ingest.cli osm --area nairobi` against staging | plan/16 R5 |
| N7 | Coverage by area: the data-quality page and the 100-place check split by area (Westlands, Kilimani, CBD, Karen and so on), not one city-wide number | plan/17 T3 ("by area"); lane T3 omits it |
| N8 | B27 paid vendor import (built, off by default) stays off; Nilay chose free sources on 8 Dec | STATUS 30 Nov; session F8 decisions |
| N9 | Update `docs/product/08-places-data-plan.md` and `DECISIONS.md`: the 29 Nov paid-vendor bulk-fill is replaced by Nilay's 8 Dec free-first decision and his accepted scraping risk | Session: Nilay's three F8 messages |

### Scrapers and pipeline

| # | Item | Where it came from |
| --- | --- | --- |
| N10 | An import route for data Nilay collects himself with his own tools: source tag, provenance, kill switch, takedown and the review-text switch apply to it like any source | Session: Nilay "I take the risk, and will do it" |
| N11 | Nilay's own lane named as work: Instaloader and TikTok-Api (per the scraper note) run by him, not by build agents | Session; scraper note |
| N12 | Repo rule 1 in `CLAUDE.md` still forbids getting round bot blocks; only Nilay can change it | Session: answer to Nilay's scraping message |

### Review checklist

| # | Item | Where it came from |
| --- | --- | --- |
| N13 | Checklist decisions 1, 2 and 4 are answered (sprint §0 rows 21–23) but their work is not in the lane: keep demo reviews out of the store build (staging only); change the invite card to "A friend invited you to …"; merge the design audit documents | Checklist decisions 1, 2, 4 |
| N14 | Write the answers to decisions 1–6 into the checklist's "Your answer" column | Checklist |
| N15 | Nilay's own re-check of areas 5 to 9, 11 and 12 once P1 is on staging (only areas 1 to 4 and 10 were reviewed; area 5 could not be, F11) | Checklist areas 5–9, 11, 12 |

### Other

| # | Item | Where it came from |
| --- | --- | --- |
| N16 | Tilly and the T21 category check need an AI model key (`AI_MODEL_API_KEY`). Staging has none (`docs/runbooks/rotate-a-key.md`: "Not on staging yet"), which explains much of "Tilly is not useful". Replaced by FA1 to FA5 (free AI hosts), plan/19 P1 | Nilay F9, F24; services/agents |
