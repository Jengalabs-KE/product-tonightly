# 17. Review feedback: answers and build plan (8 Dec 2026)

Nilay reviewed Plansy on staging on 8 Dec 2026 and gave 22 points (F1 to F22). Every point is answered below and placed in one of five build phases. Nothing is built until Nilay approves this plan. Readable copy (Claude Doc): https://claude.ai/artifact/7ysNJShn5bNUXTNAHTjyhe. Live status per point: the "Feedback tracker" in the review checklist, https://claude.ai/artifact/V82uf8Jw4SBtWcD2XgivWJ.

The order: fix what is broken first, get the data in, design the new screens in one session with research, then build what Nilay approves. Everything stays free (decision 40); anything paid is named and waits for Nilay.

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

Done means: Nilay can open a shared plan as a guest, sees only going-out places, every collection opens, and the name is Plansy everywhere.

### Phase 2: free data (about 3 days, after Nilay approves the source plan)

| Order | Item | Model |
| --- | --- | --- |
| 1 | Foursquare open places data and OpenStreetMap hours and phones into the place store | Opus |
| 2 | Going-out categories cleaned on the merged data | Sonnet |
| 3 | Our own public-page scraper: venue websites and event listings (robots.txt and terms respected) | Opus |
| 4 | In-app trend signals and one trending score per place | Opus |
| 5 | Instagram hashtag trends, once Meta verification is done (decision 6) | Opus |

Done means: Nairobi going-out places with hours, phones and photos where free sources have them; events listed; a trending score that moves.

### Phase 3: one design session with research (about 2 days)

Opus, with research on top feed, map, group-decision and swipe apps, and Respia's 2020 designs. Fable for the decision rules (F21) and the booking agent (F14), per repo rule 4.

Output: prototype v3 (phone, light and dark) covering Today (F7), Explore (F10), the plan page (F12, F13, F16, F18, F20), the decision logic with its simulation report (F21), Tilly and the booking status screen (F9, F14), sign-up (F4), the new art direction (F6) and Takes (F22). Nilay approves before any build.

### Phase 4: build what Nilay approved (about 5 days)

Order, so each step has what it needs:

1. UI kit: light theme, Apple-like clean-up, new art (F5, F6).
2. Sign-up, sign-in and no-account mode (F4).
3. Today and Explore (F7, F10), on Phase 2's data.
4. Plan flow: groups, join and pitch, list or swipe, Simply decide, new decision logic, organiser confirm (F12, F13, F16, F18, F20, F21).
5. Tilly and the booking agent on demo venues (F9, F14).
6. Takes and the areas from our own review (F22).

Each step: tests on what it touches, Opus review until clean (cap three), screenshots at phone size in light and dark, merged and redeployed.

### Phase 5: needs money or outside accounts (Nilay decides)

- Real WhatsApp booking messages: WhatsApp Business, after Meta verification.
- Real booking phone calls: a paid call service, priced before Nilay decides.
- Android test build (checklist decision 5).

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
