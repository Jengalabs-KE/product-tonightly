# 17. Review feedback: answers and build plan (8 Dec 2026)

Nilay reviewed Plansy on staging on 8 Dec 2026 and gave 24 points (F1 to F24). We added 21 of our own (T1 to T21) by working back from the sprint goal. Every point is answered below and placed in one of five build phases. Nothing is built until Nilay approves this plan. Readable copy (Claude Doc): https://claude.ai/artifact/7ysNJShn5bNUXTNAHTjyhe. Live status per point: the "Feedback tracker" in the review checklist, https://claude.ai/artifact/V82uf8Jw4SBtWcD2XgivWJ.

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
| N16 | Tilly and the T21 category check need a paid AI model key (`AI_MODEL_API_KEY`). Check whether staging has one (a missing key may explain "Tilly is not useful"), and price the model calls in P5 | Nilay F9, F24; services/agents |
