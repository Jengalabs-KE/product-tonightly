# 13. The beefy MVP, and the phases after it

Version 2, 30 Nov 2026 (reviewed the same day). Status: proposal for the founder. Replaces version 1 (56f272f), which kept proof of the group loop and pushed most other promises to later phases. Two parts are already being built: B16, the night and Square up, runs on the server (`oracle/tonightly-m-night`, phone screens done), and B46 buzz runs in the cloud at the founder's request (`cloud/tonightly-buzz`, spec and signal done). Nothing else here is started. The orchestrator updates `TRACKER.md` and `plan/04` once the founder says yes.

**Founder said** (30 Nov, on version 1): "We need most of the things moved to later please audit, there are critical things moved to later we need to have. Please audit the mvp plan and include what the value props are that are pushed to later. Include what we can." Then: "Run it on a cloud session, to make a beefy mvp build to ensure all value props are achieved or partly there."

So the rule of this version: **every value proposition Plansy promises is in the closed beta on 1 Mar 2027, fully or in a real, usable partial form.** Later phases only deepen or scale. Nothing the users were promised waits for a phase.

Read from: version 1 of this file, `DECISIONS.md` (1 to 38), `TRACKER.md` (to 30 Nov evening), `docs/product/` 01, 03, 04, 14, `docs/business/` 01, 03, 05, 06, `plan/` 00, 03, 04, 05, 10, 12, the B48 audit, the integration workarounds and free place data research, `design/prototype-v2/` STATUS and README, the B46 buzz branch `cloud/tonightly-buzz` (spec 212dd9c, signal 5250f51, not merged), and the seven running server branches (B16 included). The founder walkthrough notes are not in the repo; their eight items came from the orchestrator and are in the inventory below.

Sizes are agent-days of building. Reviews add about a third. Sizes not set elsewhere are estimates, marked **[E]**. Nothing is bought, signed up for or sent without the founder.

## The answer on a page

1. **Every promise ships in the beta.** Version 1 pushed 15 of 24 value props past 1 Mar and cut 6 more to a sliver: Tilly booking, the open vote, Square up, Takes, the night, buzz, fresh ratings, parties, venue claims and the Seen feed among them. Most of that is already built and merged. This version lists 26 (two promises were missing from version 1's list: needs that fit everyone, and search and the map) and puts all 26 in the beta: 13 in full, 1 in full if Meta's number is live (else partial), and 12 as a partial that a user can really use (section 1).
2. **Proof stays the same.** The proof metrics P1 to P5, the two gates (5 Mar, 26 Mar) and the decision rule do not change. A beefy MVP still has to prove that crews decide, go and come back.
3. **About 127 agent-days of building, about 170 with reviews.** Version 1 was 78. That is roughly even with what the weekly allowance carries to 14 Feb (section 3.6); the cut line (about 19 days) is the margin. It is tight in December.
4. **The dates hold:** paper pilot from Fri 11 Dec, friends alpha Mon 18 Jan, freeze Mon 15 Feb, closed beta Mon 1 Mar, public launch Fri 2 Apr 2027.
5. **Three outside clocks set what is "full" and what is "partial":** Meta (live WhatsApp numbers, templates, App Review), Apple's account, and the 10 Jan data test. Each has a lawful workaround that keeps the promise partly there. Nothing waits on them to start.
6. **A cut line protects the dates** (section 3.7). If time runs short, items are trimmed to their partial form in a set order. None is cut to zero.

## 1. Value props: what the first draft pushed later, and what each gets in the MVP

**Verdicts.** **Full in beta**: the whole promise works on 1 Mar. **Partial in beta**: a real, usable version on 1 Mar; the column says exactly what it does. **Launch 2 Apr**: in the public launch build. **Later, to deepen**: extra depth only; the promise is already met.

**Built** means merged on `main` or finished on a running branch (B13, B14, B15, B16, B17 on `oracle/tonightly-m-*`, B26, B27, and B46's signal on `cloud/tonightly-buzz`).

### 1.1 For the organiser and the crew

| # | Value prop | Version 1 put it | Already built | Cost to finish for the beta | Outside dependency and lawful workaround | Verdict in this version |
| --- | --- | --- | --- | --- | --- | --- |
| V1 | **Fair group decisions, few steps: Simple mode** (4-step create, 2 or 3 options, "Let Tilly pick", "Just pick", one tap for friends) | Phase 1 | Engine B03 (old rules); web plan B18; guest page B19; mobile plan B14 (old flow) | G1, G3, G5, G6 (Simple mode first) | None | **Full in beta** |
| V2 | **The full Huddle: open vote In / Maybe / Pass, or swipe**, Can't, suggestions (Pitch), pick a time, under "More options" (decision 17) | Phase 2, only if crews ask | B03 engine; B18 web vote In / Maybe / Pass; B14 mobile vote and swipe screens (In / Maybe / Pass already); B19 guest vote and swipe | About 3 days inside G5 and G6 (version 1 cut them); slots in G3 | None | **Full in beta.** Maybe stays (decision 17, a provision to revisit with pilot data). Swipe is in (built in B14 and B19). Anonymous votes: later, to deepen (decision 4: small plans say plainly they are not anonymous) |
| V3 | **No-install link in the crew's own WhatsApp group**; guest page under 300 KB | Phase 1 | B19 | G5 | A domain for links (founder) | **Full in beta** |
| V4 | **Tilly books for you** | Desk by hand in Phase 1; agent in code Phase 2 | Gateway B06, B22 (venue Yes / No / Another time); agents B04; approvals module | G4 (self routes, log), B29 (agent), G7 (venue templates), G8 (hold, release, change, swap, desk console) | Live venue number and approved templates (Meta). Only numbers the desk has confirmed by a call (GD-18). Workaround: the desk sends the same ask from the desk phone on Tilly's behalf and types the reply into the desk console; "Message the venue" link with the text ready; call; walk in | **Partial in beta, full by launch.** On 1 Mar every plan has a one-tap way to book: Tilly writes the ask and the organiser taps once. For a venue the desk has confirmed by a call (GD-18), it goes out on the Plansy venue number where that is live, or from the desk phone, sent by a person, where it is not. For every other venue the organiser sends Tilly's text from their own WhatsApp, calls or walks in. The organiser sees status in plain words ("Asked 7:02pm", "Held until 8"). Hold, release, change and swap run in code from the beta for confirmed venues on the live number. Full when every opted-in venue is confirmed and on the live number |
| V5 | **The night runs itself**: one reminder with everything, "leave now", directions, "We're here", share my plan, ride link, home-safe check, offline plan card, "Did you go?" | Reminder, "We're here" in Phase 1; the rest Phase 2 | Notifications B24 (day before, soon, leave now); B14 booking sheet; **B16 phone screens built** on `oracle/tonightly-m-night` (night card, offline card, share my plan, home safe, Square up, "How was it?") | Rest of B16 (1.5) [E]: the web night page, the Square up routes, the Mac device check | Push on store builds needs Apple and Google accounts. Workaround: Android test build, web push on home-screen iPhones, email | **Full in beta** |
| V6 | **Square up**: a calculator, "pay the organiser" with copy buttons, "I paid" ticks (decision 3) | "Split evenly" text in Phase 1; calculator Phase 2 | Rules and sandbox B23; B16 Square up screens built | Inside the rest of B16 | None (no money held; STK Push is V1 behind a licensed partner) | **Full in beta** as the calculator. STK Push and deposits: later, to deepen |
| V7 | **"Same again"**: crew link, repeat a plan, late joiner, cancel, move, "ask for another place", helper | Partly Phase 1; re-pick and helper Phase 2 | Engine re-plan | Inside G3 and G6 | None | **Full in beta.** Weekly auto-repeat, group memory, multi-stop: later (G12) |
| V8 | **WhatsApp agent that runs the plan from one message**, free in a 1:1 chat ("start our planning session for dinner Friday at 8, take everyone's suggestions"): JOIN, suggestions, one-tap answers, cutoff, "It's on", Book, reminders (decision 36) | Phase 1b, first to be cut | Gateway B06, B22; notify to WhatsApp outbox | WG2 (5) | A live people number on Meta's starting tier (2 numbers, 250 people a day, possibly before verification, untested) and templates. Workaround: Meta's test number on 5 team phones for the alpha; the link for everyone else | **Full in beta if the number is live by 14 Feb.** Otherwise **partial**: the test number for team and pilot phones, and the same flow by link |
| V9 | **Tilly in a Plansy-made Plan group** (paid, decision 36) | Phase 4 | None | WG-T (1) and the desk | Blue-tick badge, advocate, the hand-run test passing. Workaround: the desk runs the group by hand with consent C-WAG-T | **Partial in beta**: the hand-run Plan group test with 6 to 10 crews on the beta's March weekends. The built, paid version (WG5, WG6) is later, to deepen, and only if the test passes |
| V10 | **Ask Tilly anything**: text and voice, from our hub first, then the live web, answered with checked cards; paste a link | Text on our data only in Phase 1; live web and voice Phase 2 | Agents B04; mobile Ask with voice B15 (on a fixture Tilly); web Ask page B18 | B28 at full size (5): open models (decision 33), level 1 and level 2, voice to text, caps (decision 18) | Model host key (founder, 14 Dec, $30 cap). Brave key (founder, 3 Jan, $5 free credit). Workaround: level 1 plus "Tilly asks the desk" if no Brave key | **Full in beta** for levels 1 and 2 and voice, 5 free live Asks a day. Level 3 (deep social), "watch this for me": later, to deepen |
| V11 | **Cheap open-source Tilly, so the app stays free** (decision 33) | Phase 1 (rules, $30 cap) | Model choice and costs written (B47) | Inside B28 (the bake-off on made-up data) | Model host key | **Full in beta** |
| V12 | **Takes and friends' reviews**: quick review, criteria, tags, voice note, photos, reactions, moderation | One question in Phase 1; full Takes Phase 2; voice and photos Phase 3 | API, trust and moderation B30; mobile composer and lists B17; admin queue B21 | Route wiring in B42; photo bucket; review nudge in G6 | None | **Full in beta** |
| V13 | **Seen feed, follows, find friends** | Phase 3 | B17 Seen and Activity; follows module | Route wiring in B42; "people you planned with" suggestions [E] in B42 | Contacts consent (decision 31) and the advocate's view. Workaround: find friends from your crews and by invite link | **Partial in beta**: Seen shows your crews' and follows' visits and Takes; follow from a crew or a link. Contact-book matching (hashed, at first use): **launch 2 Apr**, after the advocate's review |
| V14 | **Parties and RSVP**: private party page, RSVP with no install, address hidden until RSVP, age gate; event submission | Phase 3, hidden | Parties API B31; party page B19 (on a mock); submissions B31 | PW (2) [E]: wire B19 to B31 routes, create a party in the app and on the web | None | **Full in beta** for these basics. Co-hosts, plus-ones, waitlist: later, to deepen |
| V15 | **Apple-native, top-10 look, calm and few steps** (walkthrough item 2) | Phase 1 screens only | Prototype v2 (D9), every core screen; UI kits B10 (old look) | UI-1 kit (5) [E]; UI-2a and UI-2b re-skin every shipped screen (10) [E]; G5, G6, B16 built straight on the new kit | The founder's look at Prototype v2 (D10, D11) | **Full in beta** on every screen that ships |
| V16 | **Every phone**: iPhone, Android, web | Android and web; iPhone if Apple's account lands | Mobile app B12 to B17; web B18 | B36 (3) | Apple account (D-U-N-S, 2 to 3 weeks), Google Play account. Workaround: web app added to the home screen for iPhone, Android test build (APK) | **Partial in beta if Apple is late**: iPhone users get the full web app; Android gets the APK; TestFlight the week the account lands. Store listings: **launch 2 Apr** |
| V25 | **Fits everyone's needs**: allergies, diet and faith as hard limits, a private budget cap, "my allergy" flags on place pages (`docs/product/01` problem 6, `04` step 4, pitch demo) | Phase 1 (engine rules) | Engine B03 hard filters; onboarding B12 (allergies, diet, faith with C-SEN); B14 private needs screen; B13 allergy flags | Inside G1 (Simple mode keeps the hard limits) and G9 (menu and allergen facts) | None | **Full in beta** for the limits and flags. Menu allergens only where the venue or the top-300 call gives them |
| V26 | **Find it fast**: search with chips, filters, tags, the map, Right Now (`docs/product/14`, pitch slide 4) | Phase 1 | B13 Tonight and Explore (search, filters, map); B18 web; ranking B25 | B42 search route; layout in UI-2a | None | **Full in beta** |

### 1.2 Finding what is on

| # | Value prop | Version 1 put it | Already built | Cost to finish for the beta | Outside dependency and lawful workaround | Verdict in this version |
| --- | --- | --- | --- | --- | --- | --- |
| V17 | **Always-fresh hub of everything on**: places and events, each with its source and "checked" date; events found every night; the human queue | Places and a narrow events run in Phase 1; "always fresh" Phase 2 to 3 | Places import B01 (57,837 from Overture); discovery B02 and go-live B26 (Luma, Ticketsasa, Mookh, Quicket, posters); admin queue B21; ranking B25 | B43 (2) place base matched with OpenStreetMap; B26b lite (4) [E]: the B26 follow-ups of `plan/10` section 12 (change checks, per-site parsers, batch reading, cost caps, re-check of the top 300); G9 place facts; B38 seed (3) | Curator hours. Workaround: the founder is the desk until the curator starts | **Partial in beta**: about 6,000 going-out places matched and checked by source; the top 300 checked by phone with a date; every event source in `plan/10` run nightly and re-checked; a "checked on" line on every card; the curator's queue daily. Instagram and Facebook sources: after Meta App Review (later, to deepen) |
| V18 | **Places, reviews and popularity across all platforms, from one free-first engine** (decision 35, walkthrough items 3 and 7) | Phase 2 to 3 | Vendor import B27 (built, off) | Inside B26b lite and RS | 10 Jan coverage test. Our own polite crawler only inside robots.txt; no bot-protection bypass (rule 1) | **Partial in beta**: one engine (B26) with every free source we may use today; the vendor stays off unless the 10 Jan test fails a field (decision 24) |
| V19 | **Ratings and reviews by source, kept fresh** | Phase 2 | B18 asks for ratings by source; Takes B30 | RS (1.5) [E]: labelled ratings block on the place page, links out | Google key or vendor, chosen on 10 Jan (never both). Workaround: our Takes plus "See on Google Maps" and "See on TripAdvisor" links, no key needed | **Partial in beta**: our own Takes, and the outside rating chosen on 10 Jan shown beside them, labelled, never blended. If neither is chosen, Takes plus the two links |
| V20 | **Buzz: real popularity on places and events** (walkthrough item 1; B46) | Phase 3 | B46 steps 1 and 2 on `cloud/tonightly-buzz` (not merged): spec, observations, hourly refresh, labels, holds, warehouse table | B46 step 3 (1) [E]: the label and "where the talk comes from" sheet on cards, the hourly job, discovery writing ticket, press and poster signals | Instagram family waits App Review. Workaround: the lawful families the spec already lists | **Partial in beta**: "Selling fast" from ticket pages, and "N+ mentions this week" from press, forwarded posters and Plansy saves, shares, Takes and searches. No label when data is thin. Instagram family: later, to deepen |
| V21 | **Feeds and collections**: tonight, this weekend, new this week, Right Now, friends' picks, 12 curated collections, creators' lists | Three feeds Phase 2; rest Phase 3 | Ranking and 12 feeds B25; Tonight and Explore B13 | B42 routes; B38 content; layout in UI-2a | Curator time | **Partial in beta**: five feeds and 12 curated collections. Creators' lists: **launch 2 Apr** |
| V22 | **Hotels, brunch, day passes and the business feed** (MVP three lines) | Phase 3 or later | Collections in B25 | Inside B38: 20 hotel offer pages as link-outs, a business events collection from public calendars | Partner deals. Workaround: link out to the hotel's own page | **Partial in beta**: curated collections with link-outs. Signed partner hotels: later, to deepen |
| V23 | **Alerts and the Thursday weekend plan** (decisions 12, 14) | Phase 3 | Notify B24; `notify.thursday_whatsapp` switch | AL (1.5) [E]: Thursday plan and saved-place alert producers | Consent v2 wording; Meta approval of the `weekend_ideas` template. Workaround: push | **Partial in beta**: Thursday weekend plan and saved-place alerts by push; on WhatsApp the week Meta approves the template |

### 1.3 Venues (free side only) and the pitch

| # | Value prop | Version 1 put it | Already built | Cost to finish for the beta | Outside dependency and lawful workaround | Verdict in this version |
| --- | --- | --- | --- | --- | --- | --- |
| V24 | **Venues get clean bookings and a free page they can claim and fix** (decision 30; no venue payments, decision 37) | Phase 3, not linked | Venue web page B20 on stand-ins; 17 routes missing | B44 venue part (3) [E] | Venue's listed number. Workaround: the desk calls back and confirms the claim | **Partial in beta**: claim by the listed number, fix hours, phone, booking contact, menu and photos, opt in to WhatsApp bookings, reply to Takes. The "You're on Plansy, claim it free" message to every listed venue: **launch 2 Apr** |
| — | **Link-outs to tickets, hotels and rides, tracked** (the income line H9) | Phase 3 | Analytics B32 | LO (1) [E] | Affiliate deals. Workaround: plain links, tracked | **Partial in beta**: every link-out is tracked. Affiliate tags: later, as deals are signed |
| — | **Venue dashboard, fees, venue agent** | Cut | — | — | — | **Not a promise** (decision 37). Stays out |

**What version 1 pushed later, in one line each:** the open vote and swipe (V2), Tilly booking in code (V4), the night extras (V5), Square up (V6), re-pick and helper (V7), Plan groups test (V9), live web Ask and voice (V10), full Takes (V12), Seen (V13), parties (V14), the full UI (V15, all but core screens), the fresh hub (V17), the engine (V18), ratings by source (V19), buzz (V20), most feeds (V21), hotels and business (V22), alerts (V23), venue claims (V24), link-out tracking. Every one is back in this version.

## 2. The one thing we still prove

### The hypothesis

**In a Nairobi friend group, the one person who always plans will use Plansy to settle a night out with one message in the crew's own WhatsApp group; friends will answer with one tap and no install; the night will happen; and the same crew will plan again within two weeks.**

A beefy MVP does not change the test. It gives crews more reasons to come back, and gives Gate 2 a reading on the other promises too (section 4).

### The proof metrics (unchanged)

These are the stage B marks of `plan/12` section 10.2, accepted with GD-17 (decision 38).

| # | Metric | Target (go) | Kill line (no-go) | How the build measures it |
| --- | --- | --- | --- | --- |
| P1 | **Decided by a person.** Shared plans that lock because a friend answered or the organiser picked, not by default | 80% or more | Under 50% | The lock reason saved on every plan (`plan/12` B1) |
| P2 | **Friends answer.** Plans where someone other than the organiser taps; time to the first answer | 60% of plans; median 60 minutes or less | Under 40%; over 4 hours | Events `link_opened` and `first_friend_reply` from the guest page, the app and WhatsApp |
| P3 | **The night is settled and happens.** Decided plans with a known outcome (confirmed or walk-in); plans that reach "happened" | 50% settled; 40% happened | Under 30% settled; under 27% happened | "Did they say yes?", "We're here" and "Did you go?" answers, and the booking log |
| P4 | **Crews come back.** Crews with a second plan within 14 days of their first | 40% or more (5 of 12) | Under 25% | Plans counted per crew. Also watched: 2 plans in 4 weeks (`docs/product/13` aims at 30%) |
| P5 | **It is little work.** Organiser: create to share. Friend: taps to "I'm in" | Organiser 4 steps, 6 taps, 60 seconds (median). Friend 1 tap (median) | Over 10 taps or 2 minutes; friend over 2 taps | `create_to_share_ms`, `create_to_share_taps`, `taps_to_in`. Plus the interview: 8 of 12 organisers say "less work than usual" |

Guardrails that stop a part, not the product: no false "booked"; at most 1 crew in 12 annoyed by messages; cost under KES 25 per monthly user (`docs/product/14` H12).

**The decision rule is `plan/12` section 10.3, unchanged.** Go needs P1, P3 and P4 at "go" and nothing at the kill line.

**Beta readings for the other promises** (watched from 1 Mar, read at Gate 2, no kill line yet): hub coverage of a weekly hand sample (H2, aim 90%); Ask answer rate and weekly use (H3, aim 60% and 30%); venue reply time on the live number (H4); claims (H8); link-out clicks (H9); cost per user (H12). The proof scorecard (PS) shows them beside P1 to P5.

## 3. Phase 1: the beefy MVP

### 3.1 The core loop, end to end

| # | Step | Where | Notes |
| --- | --- | --- | --- |
| 1 | The organiser says what and when | App, web, or one message to Tilly on WhatsApp | "Same as last time" fills it |
| 2 | Two or three options that fit the crew, or "Let Tilly pick" one. "More options" opens the full Huddle | App, web, WhatsApp | Top 300 checked venues first; ranking rules, not a model |
| 3 | One message to share | The crew's own WhatsApp group | A link and a short line |
| 4 | Friends tap "I'm in, B works", or In / Maybe / Pass in the full Huddle | Guest page (no install), app, or Tilly's 1:1 chat | Silent friends can be counted in by name |
| 5 | It decides: most picks at the cutoff, or the organiser picks | Automatic | "Why this won" on the card |
| 6 | "It's on" card | Everywhere; an image to post | |
| 7 | Book: Tilly sends the ask (Plansy venue number or the desk), or "Message the venue", call, walk in | One tap | "Did they say yes?" closes the self routes |
| 8 | The night: reminder, "leave now", directions, ride link, share my plan, home-safe check | Push, web, WhatsApp | |
| 9 | Square up, "We're here", "Did you go?", a Take next morning | App, web, WhatsApp | A Take shows in friends' Seen |
| 10 | "Same again next week?" | Crew link, Thursday weekend plan | This is P4 |

Around the loop: Tonight and Explore with five feeds, 12 collections and the map; place and event pages with facts, Takes, outside rating and buzz; Ask with text and voice; parties; Seen; Me and settings; venue claim page; admin with the queue, the desk console and the scorecard.

### 3.2 Surfaces and data

| Surface | In the beta |
| --- | --- |
| Web guest page | Simple mode one tap, the open vote, Can't, slots, late joiner, crew link, party RSVP |
| Mobile app (Android APK, then stores; iPhone by TestFlight when Apple's account lands) | Every tab and every screen above, on the new kit |
| Web app | The same as the app, so an iPhone user without a build loses nothing |
| WhatsApp, 1:1 (WG2) | The whole plan from one message, suggestions, answers, "It's on", Book, reminders. Capped at 4 messages a friend a plan |
| WhatsApp, Plan groups | Hand-run test only (WG-T), March weekends |
| Venue page | Claim and fix, opt in to bookings, reply to Takes |
| Admin console | Queue, place fixes, events, desk console, booking log, claims, moderation, scorecard |

| Data | Beta source | Cost |
| --- | --- | --- |
| Places | Overture and OpenStreetMap, matched; about 6,000 going-out places; Foursquare OS if the founder fills the free form | $0 |
| The 300 that matter | Desk calls: group size, how they book, price a head, contact note (also GD-18) | Desk hours |
| Events | B26 full source list nightly, forwarded posters, the web form, the curator's watch list | A few dollars of model use |
| Ratings | Takes; the outside rating chosen on 10 Jan (Google key with hard caps at its free levels, or the vendor, never both); links | $0 to $15 a month |
| Buzz | Ticket signals, press, posters, Plansy actions | $0 |
| Maps | Key-less tiles (OpenFreeMap), Google and Apple Maps links | $0 |
| AI | Open models, $30 a month cap; Brave with its $5 free credit; voice to text on the same host or our server | Under $35 a month |

### 3.3 Workstreams, sizes, owners and models

Model rule (repo rule 4): Opus builds and reviews features; Fable only for the booking agent (B29, G8), the security review (B39) and reviews of guest access and approvals (G2, G4), as `plan/04` and `plan/12` set; Sonnet for small fixes, checks and look-ups; Haiku for write-ups and status.

**A. Group loop (`plan/12`, at its full MVP size again)**

| ID | Workstream | Owner folder | Model | Size | Wave |
| --- | --- | --- | --- | --- | --- |
| B49 (G0) | Group loop spec, with In / Maybe / Pass restored | `docs/product/04`, `07`, `11`, `13`; `plan/02`, `plan/03` s8 | Opus | 3 | 0 |
| B50 (G1) | Huddle engine v2: Simple mode rule, shapes, `why` | `packages/huddle-engine/` | Opus | 4 | 1 |
| B51 (G2) | Schema for the group loop | new files in `supabase/migrations/` | Opus; Fable reviews | 3 | 1 |
| B52 (G3) | Plan lifecycle in the API, slots, re-pick, helper, crew link | `apps/api/src/modules/plans`, `votes`, `pitches`, `crews`; `packages/contracts` | Opus | 7.5 | 1 to 2 |
| B53 (G4) | Self booking routes, booking log, standing approvals, check-in | `apps/api/src/modules/bookings/self/`, `approvals/` | Opus; Fable reviews | 3.5 | 2 |
| B54 (G5) | Guest page v2: Simple mode first, then the open vote | `apps/web/app/(guest)/p/`, `_components`, `_lib` | Opus | 4 | 2 |
| B55m (G6) | Mobile plan flows: Simple mode, More options (B14's vote screens re-skinned), It's on, booking sheet, "Did you go?", Take nudge, same again | `apps/mobile/src/features/plan/` | Opus | 6 | 2 |
| B55w (G6) | Web plan pages, the same flows | `apps/web/app/(consumer)/plans/` | Opus | 2.5 | 2 |
| B58 (G9) | Place facts for users and the capture sheet | `ops/place-facts/`; facts block in `packages/ui-native/` and `packages/ui-web/` `facts/` | Opus; Sonnet for the sheet | 1.5 | 1 |
| B59 (G10) | Scenario tests, all 45 rows of `plan/12` section 4 | `tests/scenarios/`, `packages/fixtures` | Opus; Sonnet checkers | 3 | 3 |

**B. Booking for the customer**

| ID | Workstream | Owner folder | Model | Size | Wave |
| --- | --- | --- | --- | --- | --- |
| B29 | Booking agent end to end | `services/agents/src/booking/`, `apps/api/src/modules/bookings/` (not `self/`, not `hold/`), `tests/fake-venues/` | **Fable** | 5 | 2 |
| B56 (G7) | Venue side of WhatsApp: templates, reply reader | `services/whatsapp/src/venue/`, `services/whatsapp/meta/` | Opus | 2.5 | 3 |
| B57 (G8) | Hold, release, change, swap; desk console | `apps/api/src/modules/bookings/hold/`, `apps/admin/src/desk/` | **Fable** | 3.5 | 4 |
| DK | Desk kit: checklist, consent line, call scripts (the console is G8's) | `ops/pilot/` | Opus; Haiku | 1 | 1 |

**C. WhatsApp for people**

| ID | Workstream | Owner folder | Model | Size | Wave |
| --- | --- | --- | --- | --- | --- |
| WG2 | Free Tilly in 1:1 chats: start from one message, suggestions, JOIN, answers, cutoff, Book, reminders; evals in English, Swahili and Sheng | `services/whatsapp/src/people/`, `services/whatsapp/evals/`, `apps/api/src/modules/whatsapp/` | Opus | 5 | 4 (after G7 merges `meta/`) |
| WG-T | Plan group test: desk script, consent, pass marks, write-up | `ops/pilot/plan-groups/`, `docs/product/audits/` | Opus; desk runs it; Haiku write-up | 1 | Freeze |

**D. Tilly, hub and data**

| ID | Workstream | Owner folder | Model | Size | Wave |
| --- | --- | --- | --- | --- | --- |
| B28 | Tilly go-live: open-model bake-off, Ask levels 1 and 2, voice to text, "Tilly asks the desk", paste a link, caps | `services/agents/` (not `src/booking/`), `apps/api/src/modules/ask/` | Opus | 5 | 1 |
| B43 | Place base: OpenStreetMap load and matcher | `services/ingest/` | Opus | 2 [E] | 1 |
| B26b-lite | Engine follow-ups from `plan/10` s12: change checks, per-site parsers, batch reading, cost caps, top 300 re-checks | `services/discovery/` | Opus | 4 [E] | 1 |
| B38 | Seed: top 300, event sources, watch list, 12 collections, 20 hotels, business calendar | `ops/seed/` | Opus; Sonnet look-ups | 3 | 2 |
| B46 | Buzz step 3: label on cards, hourly job (steps 1 and 2 built on `cloud/tonightly-buzz`) | `buzz/` subfolders in `packages/ui-native/` and `packages/ui-web/`; `packages/ranking/src/buzz.ts` (its own file) | Opus | 1 [E] | 4 |
| RS | Ratings by source on the place page, links out | `packages/ranking/src/ratings/`, place page `ratings/` subfolders in the kits | Opus | 1.5 [E] | 4 (after 10 Jan) |

**E. Wiring, surfaces and the rest of the product**

| ID | Workstream | Owner folder | Model | Size | Wave |
| --- | --- | --- | --- | --- | --- |
| MT2 | Merge train 2: B13, B14, B15, B16 (after B14), B17, B26, B27 (off), B46 steps 1 and 2 | `main` (integrator, Mac) | Opus | 2 | 0 |
| B42 | API wiring: route table, search, feeds, saves, follows, Takes mount, notify drain, events endpoint, storage buckets, "people you planned with" | `apps/api/src/app.ts`, `server-main.ts`, `modules/places`, `saves`, `follows`, `takes`, `system` | Opus | 6 [E] | 1 |
| B45 | Web consumer catch-up to real routes (all but plans) | `apps/web/app/(consumer)/` except `plans/` | Opus | 3 [E] | 2 |
| B16 | The night and Square up: phone screens built (running on the server); left: web night page, Square up routes, Mac device check | `apps/mobile/src/features/night/`, `apps/web/app/(consumer)/night/` | Opus | 1.5 [E] (4 at full size) | 0 to 2 |
| PW | Parties wired: B19 party page to B31 routes, create a party in app and web | `apps/web/app/(guest)/party/`, `apps/mobile/src/features/party/` (new) | Opus | 2 [E] | 4 |
| B44v | Venue claim and edit routes (17) | `apps/api/src/modules/venues/` (new), `apps/web/app/(venue)/` | Opus | 3 [E] | 4 |
| B37r | Privacy routes: delete my account, download my data | `apps/api/src/modules/privacy/` | Opus | 1.5 [E] | 3 |
| AL | Alerts: Thursday weekend plan, saved-place alerts | `services/notify/src/producers/` | Opus | 1.5 [E] | 4 |
| LO | Link-out tracking | `apps/api/src/modules/linkouts/` (new), `packages/analytics/` | Opus | 1 [E] | 4 |
| PS | Proof scorecard: P1 to P5, guardrails, beta readings, built on the warehouse's Monday scorecard | `apps/admin/src/proof/`, a new `proof.py` in `services/warehouse/tonightly_warehouse/` | Opus | 1.5 [E] | 2 |

**F. Look and feel**

| ID | Workstream | Owner folder | Model | Size | Wave |
| --- | --- | --- | --- | --- | --- |
| D9, D10, D11 | Prototype v2, its Reaper loop, the founder's tour | `design/` | Opus | Running | 0 |
| UI-1 | Native and web kit from Prototype v2: system fonts, real sheets, large titles, haptics, photo-first cards | `packages/ui-native/`, `packages/ui-web/`, `packages/tokens/` | Opus | 5 [E] | 1 |
| UI-2a | Re-skin: shell and tabs, Tonight, Explore, place, event, Ask | `apps/mobile/src/shell`, `features/tonight`, `explore`, `place`, `event`, `ask` | Opus | 5 [E] | 2 |
| UI-2b | Re-skin: Me, settings, Takes, Seen, Activity, onboarding | `apps/mobile/src/features/me`, `settings`, `takes`, `seen`, `activity`, `onboarding` | Opus | 5 [E] | 4 |

**G. Run, ship and check**

| ID | Workstream | Owner folder | Model | Size | Wave |
| --- | --- | --- | --- | --- | --- |
| B34b | Staging and deploys | `infra/`, `.github/` | Opus | 2 | 1 |
| B36 | Android test build, rename in the app, TestFlight and store builds when accounts exist | `apps/mobile/eas.json`, `store/` | Opus | 3 | 2 |
| B35 | Monitoring, uptime, backup drill, runbooks | `infra/monitoring/`, `docs/runbooks/` | Sonnet | 2 | 4 |
| B39 | Security review: sign-in, guest tokens, row rules, approvals, webhooks, venue claims, WhatsApp | read-only; fixes go to owners | **Fable** | 3 | 4 |
| B40 | Speed and low data: guest page, first screen, images | read-only; fixes go to owners | Opus | 2 | 4 |
| B41 | Beta readiness sweep, every screen and role | `plan/readiness/` | Opus; Sonnet checkers | 4 [E] | Freeze |

**Total: about 127 agent-days of building, about 170 with reviews.** (131 before B16 and B46 were mostly built on 30 Nov.)

| Group | Build days |
| --- | --- |
| A. Group loop | 38 |
| B. Booking | 12 |
| C. WhatsApp | 6 |
| D. Tilly, hub, data | 16.5 |
| E. Wiring and product (incl. MT2) | 23 |
| F. Look and feel | 15 |
| G. Run and ship | 16 |
| **Total** | **126.5** |

### 3.4 One writer per folder

The rules of `plan/05` section 2 hold. What this plan adds:

| Shared place | How it is split |
| --- | --- |
| `apps/mobile/src/features/plan` | G6 only. B14 merges first (wave 0); G6 builds on it |
| `features/night` | B16 only (version 1 folded it into G6; split back so both run in parallel) |
| `features/tonight`, `explore`, `place`, `event`, `ask` | B13 and B15 merge in wave 0; then UI-2a only. G9's facts and RS's ratings are kit components, so UI-2a places them and owns the folder |
| `apps/web/app/(consumer)` | B45 everything except `plans/` (G6w) and `night/` (B16) |
| `apps/web/app/(guest)` | G5 owns `p/` and the shared `_components`, `_lib`; PW owns `party/` and asks G5 for shared changes |
| `apps/api/src/modules/bookings` | B29 the core; G4 `self/`; G8 `hold/`. B29 merges before G4 and G8 start (`plan/12`), so B29 goes first in wave 2 |
| `services/agents` | B28 everything but `src/booking/` (B29) |
| `services/whatsapp` | G7 `src/venue/` and `meta/` first; WG2 `src/people/` after G7 merges, then WG2 owns `meta/` |
| `packages/ranking` | B46 `src/buzz.ts` (built); RS `src/ratings/`; each with its own migration file |
| `services/warehouse` | PS only (B46's warehouse part is built). The package is flat: PS adds its own file and asks the integrator for lines in shared files |
| `apps/admin` | G8 `src/desk/`; PS `src/proof/`; B44v asks for the claims screen in its hand-over |
| `apps/api` route table, `app.ts` | B42 in wave 1. After B42 merges, each new module mounts itself and asks the integrator for one line |
| `supabase/migrations/` | Append only, one new file per workstream, order fixed at merge |

### 3.5 Sequence and dates

> **1 Dec 2026: proposed replacement.** `plan/14-two-week-sprint.md` runs this whole scope in two one-week sprints (1 to 15 Dec) on two weekly resets. If Nilay lifts the hold for it, its dates replace this section's; scope, sizes and the cut line here stay.

Day 1 is the founder's yes. Dates assume a yes by Fri 4 Dec and the launch hold lifted for wave 1.

| When | Builds (server S, cloud C, Mac M) | People | Ends with |
| --- | --- | --- | --- |
| **Wave 0, 30 Nov to 6 Dec** | S: B16 finishes its phone screens. M: MT2 merges the seven server branches and the buzz branch as built (section 5). M: D9 finishes, Maybe back in the Huddle shots; D10 Reaper loop. C: G0 spec | Founder: decisions in section 6, Meta verification, D-U-N-S, desk phone and SIM, 3 or 4 crews named | `main` has every built screen. One group loop spec |
| **Wave 1, 7 to 20 Dec** | S: G2, B42, B43, B26b-lite, B28, B34b. C: G1, UI-1, G9, DK. G3 starts on S about 14 Dec from G1 and G2 contracts | **Paper pilot (stage A)** weekends of 11 and 18 Dec; the founder is the desk. Founder looks at Prototype v2 (D11) by 18 Dec | Staging link live. Kit ready. Engine v2 merged |
| **Wave 2, 21 Dec to 10 Jan** (holidays: plan on two-thirds speed) | S: G3, G4, B29, B38, PS. C: G5, G6m, G6w, B16 rest, B45, UI-2a, B36 | Stage A third weekend. Top 300 calls start. Model key (14 Dec) and Brave key (3 Jan). **10 Jan coverage test** | The built loop on staging, on a phone and in a browser |
| **Wave 3, 11 to 17 Jan** | S: G10, B37r, fixes. C: fixes | Founder walks the loop on his phone | **M3: alpha feature-complete, Sun 17 Jan** |
| **Mon 18 Jan** | | **Friends alpha**: 3 or 4 crews, web link, Android APK, Meta test number on team phones. Curator starts part-time | Real plans in the event log |
| **Wave 4, 18 Jan to 14 Feb** | S: G7, then G8; WG2 after G7; B44v; B46; RS; AL; LO. C: UI-2b, PW. M: B39, B40, B35. Weekly fixes from the alpha | **Fri 5 Feb: alpha widens to 12 crews** (needs his written yes). Advocate review. Curator full from 1 Feb | **Sun 14 Feb: the workarounds gate** decides, per integration, live or partial for the beta |
| **Freeze, 15 to 28 Feb** | B41 sweep, fixes only. WG-T script | Desk rota Thu to Sat | **M6: beta-ready, signed by the founder, Sun 28 Feb** |
| **Mon 1 Mar** | | **Closed beta**: 300 testers in crews. Plan group test on March weekends | |
| **Fri 5 Mar** | | **Gate 1**: the 12 alpha crews, three weekends and 14 days | Launch pack on, or a fix weekend |
| **Fri 26 Mar** | | **Gate 2**: the beta's first three weekends, plus the beta readings | The shape of 2 Apr |
| **Fri 2 Apr** | | **Public launch**, Nairobi | |

**What the alpha (18 Jan) has:** Simple mode and the open vote, guest page, self booking and the desk, the night, Square up, Takes, Ask level 1 (level 2 if the Brave key exists), places, events, five feeds, Me and settings, web app and Android APK. **What the beta adds:** Tilly booking in code where the venue number is live, WhatsApp 1:1 Tilly, buzz, outside ratings, venue claims, parties in the app, Seen, alerts, link-out tracking, every screen on the new look.

**Critical path to the alpha:** G0 (3) → G1 (4) → G3 (7.5) → G6m (6, from G3's contract after its first two days). About 15 agent-days in a row, about 20 with reviews, which lands on about 15 Jan with the holiday slowdown. It has two days of slack. G6 is the screen to watch.

**Critical path to the beta:** B29 (5) → G8 (3.5), with G7 (2.5) beside it; then B39 reviews it. B29 starts in wave 2 so G8 can finish by about 10 Feb.

### 3.6 Capacity

| Place | Sessions | Working days to 14 Feb (holidays counted at two-thirds) | Session-days |
| --- | --- | --- | --- |
| Server `jenga-cloud` | 6 at most (rule in `plan/05`) | about 42 | about 250 |
| Cloud sessions | 3 to 4 on average [E] | about 42 | about 145 |
| Mac | 2 beside the orchestrator: merges, reviews, Fable reviews | about 42 | about 80 (mostly merges and reviews) |

Session-days are not the limit. **The weekly allowance is** (repo rule 5: nothing new from 85%, stop at 90%). Our estimate of what the allowance carries: **about 70 to 90 agent-days of building and review a month [E]**, so **about 160 to 200 from 7 Dec to 14 Feb**, against **about 170 needed** (127 build plus reviews), and about 10 more for alpha fixes. That is roughly even, with the cut line (3.7) worth about 19 days if needed.

Two facts help: on 30 Nov the server sessions finished workstreams sized 3 to 6 agent-days in one or two calendar days, review rounds included, so sizes are on the safe side. And about half the beta is wiring and re-skinning screens that already exist.

How it runs in parallel: at most 6 server and 4 cloud builders at once; database work (schema, API, discovery, agents) on the server; stand-alone packages and screens with mocks in the cloud; Fable only for B29, G8 and B39, never two Fable builds at once; one owner per folder (3.4); merges on the Mac only, once a day in a batch, with one hand-run CI check per batch.

### 3.7 Honest risks to the dates, and the cut line

| Risk | Effect | What we do |
| --- | --- | --- |
| The weekly allowance runs out in a heavy week | A wave slips a week | Launch by wave, not all at once. Watch usage daily. Pull the cut line early, not late |
| December holidays and the founder's time | Wave 2 slows; screens wait for his look at Prototype v2 | UI-1 kit starts before his look; screens start 21 Dec. If he has not looked by 21 Dec, screens build on the kit as it stands and UI-2 adjusts later |
| G6 is late | Alpha slips | G6 builds Simple mode first; the alpha can run on Simple mode and the web plan pages alone |
| Meta is slow (number, templates, App Review) | V4 and V8 stay partial | Already planned: desk phone, test number, link. Decided on 14 Feb, not before |
| Apple is late | iPhone app is the web app in the beta | Start the D-U-N-S request this week |
| The booking agent rules (B29, G8) need more Fable rounds | Tilly booking stays desk-run | The desk console covers it; the agent switches on per venue after the beta opens |
| The founder is the desk in December and January | Desk hours of 6 to 10 a week | A helper on the desk phone; curator part-time from 18 Jan |
| CI is blocked by GitHub billing | Merges slow | Founder fixes billing; until then hand-run checks on the server |

**The cut line.** If the plan runs late, trim in this order. Each item drops to the partial form named, never to zero.

| Order | Item | Trimmed to | Saves |
| --- | --- | --- | --- |
| 1 | Tilly booking in code (B29, G7, G8) | Desk console only: Tilly writes the ask; the desk sends it from the desk phone to venues it has confirmed by a call (GD-18) and records the reply; the organiser sends it to the rest; the organiser sees status | about 7 |
| 2 | UI-2b re-skin | Me, settings, Takes, Seen keep B17's screens on the new tokens only | about 3 |
| 3 | WhatsApp 1:1 Tilly (WG2) | JOIN, one-tap answers, "It's on" and reminders; no start from one message, no suggestions | about 2.5 |
| 4 | Venue claims (B44v) | Claim and fix hours, phone and booking contact only | about 1.5 |
| 5 | Buzz (B46 step 3) | "Selling fast" on event cards only; no sheet | about 0.5 |
| 6 | Pick a time (slots, shapes B and C) | The open vote on places only (In / Maybe / Pass stays) | about 1.5 |
| 7 | Parties (PW) | RSVP page wired; create a party on the web only | about 1 |
| 8 | Ask level 2 | Level 1 plus "Tilly asks the desk"; voice stays | about 1 |
| 9 | Alerts (AL) | Thursday weekend plan by push only | about 0.5 |
| 10 | Seen | Crew members' visits and Takes only | about 0.5 |

**Never trimmed:** Simple mode, the guest page, the open vote with Maybe, self booking and the desk, the night and Square up, Takes, "Did you go?", privacy routes, the security review, the scorecard.

### 3.8 What the founder must do, by when

| By | Do | Why | Cost |
| --- | --- | --- | --- |
| Fri 4 Dec | Answer section 6 | Wave 1 starts Mon 7 Dec | — |
| Fri 4 Dec | Start Meta business verification under Jenga Labs. Request the D-U-N-S number | The slowest outside clocks | Free |
| Fri 4 Dec | Name 3 or 4 crews (about 20 people) and get their yes to the alpha line | Stage A | — |
| Fri 4 Dec | Fix GitHub billing, or accept hand-run checks | Merges | Billing is his call |
| Mon 7 Dec | Desk phone and a fourth SIM, used by a person only | The desk books by hand | About KSh 100, plus a phone if no spare |
| Fri 11 Dec | Free staging accounts (database, web host, build service); Meta app, test number, 5 team phones; try to register the people SIM | Staging; tests on real phones | Free |
| Mon 14 Dec | Domain for plan links (after the trademark search); SMS provider; model host key with a $30 cap; Expo account; Apple and Google enrolment | Links, sign-in codes, Tilly, the Android build | About $15 to 40; about $8; $30 cap; $99 a year and $25 once |
| Fri 18 Dec | Look at Prototype v2 and say yes or what to change (D11) | Screens build on it from 21 Dec | — |
| December | Partner emails to ticketers, KenyaBuzz, malls, hotels; Foursquare OS form | Free data | Free |
| 11 Dec to 9 Jan | Be the desk on three weekends | Stage A | About 4 to 6 hours a weekend |
| Sun 3 Jan | Brave Search key with its free monthly credit | Ask level 2 | $0 to 5 a month |
| Sun 10 Jan | Read the coverage test. Google key with hard caps, or the vendor, or neither | Ratings in the beta (V19) | $0 to $15 a month |
| Mid January | Advocate booked. Written yes to widen the alpha to 12 crews on 5 Feb. Advocate's view on contact matching and the Plan group test | Legal cover | Fixed quote |
| Sun 17 Jan | Walk the loop on his phone. Say yes or list blockers | Alpha | — |
| Mon 18 Jan | Curator starts part-time (about 15 hours a week); full from 1 Feb | Hub, desk | About $175 in January, about $350 a month after |
| Mon 8 Feb | Managed database for production | Beta | About $35 to 55 a month |
| Sun 14 Feb | The workarounds gate | Beta set-up | — |
| Sun 28 Feb | Sign-off on the sweep | Beta | — |

Money to 1 Mar: about **$300 to 450 of technology** in total, plus about $525 of curator time. No vendor unless the 10 Jan test fails a field.

## 4. The phases after: they deepen and scale only

Each phase has a trigger. Without it, it does not start, whatever the date. Nothing below is a new promise.

| Phase | Dates | Trigger | What deepens or scales | Size |
| --- | --- | --- | --- | --- |
| **1. Beefy MVP** | Now to 1 Mar | Founder's yes | Section 3 | about 127 |
| **2. Launch pack** | 1 Mar to 2 Apr | Gate 1 "go" | Store builds and listings; contact-book matching (after the advocate); "claim it free" message to every listed venue; creators' lists; Tilly booking on the live number for every opted-in venue; the Plan group test read out; Instagram Business Discovery and buzz's Instagram family if App Review passed; legal sign-off and regulator registration; desk and curator at launch hours | about 15 [E] |
| **3. Habit and reach** | April to July | 30 Apr review: P4 holds in public | Weekly auto-repeat, group memory, multi-stop, "our list" (G12, 8); paid Plan groups and Plus Group billing if the test passed, the badge came and the advocate agreed (WG5, WG6); the full engine and social connectors; anonymous votes; party extras; Swahili UI, visitor mode, accessibility filters; affiliate tags as deals are signed; signed partner hotels | about 45 [E] |
| **4. Money and more places** | From August | 10,000 monthly users and the month-10 gate (link-outs at KES 13 a user a month, Oct 2027) | Promoted placements (Dec 2027, decision 20); Plus (2028); Square up by STK Push and deposits through a licensed partner; partner booking systems; Mombasa and Kisumu | 60 or more [E] |

**What each gate can say**

| Gate | Go | Fix | No-go |
| --- | --- | --- | --- |
| Gate 1, Fri 5 Mar | Launch pack on | Fix the weak step, one more weekend, look again 12 Mar | Stop the launch pack. Rethink around what worked |
| Gate 2, Fri 26 Mar | Public launch on 2 Apr | 2 Apr is an open beta by invite link, no launch party or press; public launch moves four weeks | Stay a closed beta. Nothing is announced |

## 5. What happens now to running and held work

Version 1's "pause or change now" list is replaced. Built work is merged as built. Nothing built is trimmed.

### 5.1 The seven server branches and the buzz branch: merge as built (MT2)

| ID | Branch | Do | Notes |
| --- | --- | --- | --- |
| B13 | `oracle/tonightly-m-hub` | **Merge as built.** All sections stay | Tonight's seven sections are re-laid by UI-2a to the Prototype v2 layout. The data layer, filters and location rules stay |
| B14 | `oracle/tonightly-m-plan` | **Merge as built** (three rounds and a merge review done; Mac device check owed) | Its vote and swipe screens, offline vote queue and booking sheet become "More options" and the booking sheet in G6. The vote already reads In / Maybe / Pass (decision 17) |
| B16 | `oracle/tonightly-m-night` | **Merge as built**, after B14 (it carries B14's commits). Running on the server now | Night card, offline card, share my plan, home safe and Square up on the phone. Left for the rest of B16: web night page, Square up routes, Mac device check |
| B15 | `oracle/tonightly-m-ask` | **Merge as built.** Text and voice on; poster upload on | Runs on the fixture Tilly until B28 merges |
| B17 | `oracle/tonightly-m-me` | **Merge as built.** Me, settings, Takes (full composer), Seen and Activity all on | Version 1 hid Seen and cut the composer; both ship now |
| B26 | `oracle/tonightly-discovery-live` | **Merge and run nightly** with the full source list | B26b-lite adds the `plan/10` follow-ups after the merge |
| B27 | `oracle/tonightly-vendor-import` | **Merge as built, switched off.** Close the open round only if a blocker is open; no more rounds otherwise | Used only if the 10 Jan test fails a field |

Also merge: B46 buzz steps 1 and 2 (`cloud/tonightly-buzz`, running in the cloud at the founder's request): spec, migration, ranking and warehouse parts. Run the B25 database and warehouse tests on `jenga-cloud` first (its STATUS says the cloud could not).

### 5.2 Held work

| ID | Now | Why |
| --- | --- | --- |
| G0 to G10 (B49 to B59) | **Release** in the waves of 3.5, at full `plan/12` size | Version 1's cuts to G5, G6 and G10 were the open vote and its tests |
| B29, G7, G8 | **Release** in waves 2 and 4 | Tilly booking is a promise (V4) |
| B16 | **Running** on the server since 30 Nov; phone screens done. Finish the rest (1.5) in wave 2 | The night and Square up (V5, V6) |
| B28 | **Release** at full size | Ask levels 1 and 2, voice (V10) |
| B38 | **Release** at full size, plus hotels and business | V21, V22 |
| B46 | **Running** in the cloud (steps 1 and 2 done). Step 3, the card label, after UI-1 | V20 |
| B26b engine | **Release the lite follow-ups only** (`plan/10` s12); social connectors wait for App Review | V17, V18 |
| WG2 | **Release** in wave 4, after G7 | V8 |
| WG-T | **March beta weekends** | V9; stage A has too few crews |
| WG4 | Founder applies for the badge when verification lands | Free |
| WG5, WG6, G12, GV | **Phase 3** | Deepening only |
| B34b, B35, B36, B39, B40, B41, B42, B44, B45 | **Release** as scoped in 3.3 | Needed for any real user |
| `plan/11` (draft) | **Do not approve.** This plan replaces it | |

### 5.3 What the redesign changes

| Item | Change |
| --- | --- |
| Prototype v2 (D9) | Finish its next steps. **Put Maybe back in the full Huddle shots** (its status note still says In / Pass after decision 38; the founder then kept Maybe). Keep GD-18 on the booking sheet: the desk calls top venues first; otherwise "Send it from my WhatsApp" |
| Reaper loop (D10) | On every screen that ships in the beta, not only the core 12. Rounds until no blocker or major (rule 7) |
| Founder tour (D11) | From screen 10, by 18 Dec |
| UI-1 kit | Built from Prototype v2 tokens (Cobalt, decision 34): system fonts, sheets, large titles, haptics, photo-first cards |
| New screens (G5, G6, B16, PW) | Built straight on the new kit. No second pass |
| Built screens (B13, B15, B17) | Re-skinned by UI-2a and UI-2b. Data layers, tests and behaviour stay |
| Tabs | Five tabs, since Seen and Activity now ship (decision M-12 of version 1 is withdrawn). Names: N-12 |
| Real photo set | Stand-ins until a lawful set exists: venue-supplied photos from claims, our own shoots, or licensed stock |

## 6. Decisions for the founder

These replace M-1 to M-17. Where an answer is the same as version 1, it says so.

| # | Decision | Options | Recommended |
| --- | --- | --- | --- |
| N-1 | What the MVP is | Beefy: every value prop full or partial in the beta / proof-only Phase 1 (version 1) | **Beefy.** The founder asked for it on 30 Nov; this table records it |
| N-2 | Proof marks and decision rule | P1 to P5 as written / change | **Keep** (agreed with GD-17, decision 38). Add the beta readings for the other promises to the scorecard |
| N-3 | Phase 1 scope | Section 3, about 127 agent-days / version 1, about 78 | **Section 3** |
| N-4 | Lift the launch hold | Wave 1 from Mon 7 Dec, screens from 21 Dec after his look / wait for the full UI review | **Wave 1 from 7 Dec** (engine, schema, API, data, Tilly, staging, kit). Screens from 21 Dec |
| N-5 | Tilly booking | Agent in code in the beta with the desk as fallback / desk only until Phase 2 (version 1) | **In the beta.** B29 and G8 are Fable; the desk runs the same states by hand until each venue is on the live number |
| N-6 | The open vote | In the beta under "More options", In / Maybe / Pass / hold until crews ask (version 1) | **In the beta**, with Maybe (decision 17) |
| N-7 | WhatsApp 1:1 Tilly | Wave 4, full if a live number by 14 Feb, else the test number / Phase 1b, first cut (version 1) | **Wave 4**, third on the cut line, trimmed not dropped |
| N-8 | `plan/11` one-week plan | Replace with this plan / approve | **Replace** (same as version 1) |
| N-9 | Paper pilot from 11 Dec, founder as desk | Yes / wait | **Yes** (same) |
| N-10 | Widen the alpha to 12 crews on 5 Feb | Yes with the advocate's review in hand / wait | **Yes** (same). Needs his written yes |
| N-11 | 2 Apr if Gate 2 says "fix" | Open beta by link / launch anyway | **Open beta by link** (same) |
| N-12 | Tab names | Decision 32 (Tonight, Explore, Plan, Activity, Me) / Prototype v2 mix (Today, Explore, Plans, Activity, Me) | **Prototype v2 mix**, which changes decision 32. Five tabs either way; the labels are one line of config |
| N-13 | B27 vendor import | Merge off, no more rounds / finish all rounds | **Merge off** (same) |
| N-14 | Ratings in the beta | Decide at the 10 Jan test: Google key with hard caps at its free levels, or the vendor, never both / free Google key now (the data report's decision 2) / no outside rating until Phase 2 (version 1) | **Decide on 10 Jan** (decisions 24, 35). Takes and key-less links until then (D-6), so waiting costs nothing |
| N-15 | Workarounds D-1 to D-12 | Accept / one by one | **Accept**, including D-11's small builds (they are inside B42, B45, B36, B28) |
| N-16 | Curator | Part-time from 18 Jan, full from 1 Feb / from 1 Feb only (version 1) | **From 18 Jan**, about 15 hours a week, then 30 to 45 from 1 Feb. About $175 extra |
| N-17 | Money | Low case until the month-10 gate | **Low case** (same). About $300 to 450 of technology to 1 Mar |
| N-18 | Brave key | Create on 3 Jan / stay on hub plus desk | **3 Jan** (D-7). Ask level 2 is in the beta |
| N-19 | Buzz sources and guards | Approve the B46 spec's lawful families / change | **Approve.** Instagram family switches on only after App Review |
| N-20 | The free data report (B26b, its decisions 1 to 13) and the engine follow-ups | Accept the report's recommended answers and build B26b-lite now (`plan/10` s12) / decide one by one; the build waits (decision 35 holds every build until he decides) | **Accept and build now.** That means: the free lawful path; our crawler inside robots.txt only; our own Google Maps page fetching and logged-out social fetching off; coverage test marks approved; Foursquare OS form yes; TripAdvisor tested only if he signs up (a card is needed); partner emails in December; repo rule 1 reworded. Google and the vendor: N-14. Buzz: N-19. Social connectors wait for App Review |
| N-21 | Venue claims | Linked and live in the beta / not linked (version 1) | **Live in the beta** by the listed number (decision 30). The mass "claim it free" message at launch |
| N-22 | Contact-book matching | At launch after the advocate / in the beta | **At launch**, hashed, at first use (decision 31) |
| N-23 | Plan group test | March beta weekends / stage A | **March beta** (same as version 1) |

**Stale rows from version 1, now fixed:** version 1 said the open vote was "In / Pass" and that M-6 "parks the Maybe button of GD-16". The founder then kept Maybe: the open vote is **In / Maybe / Pass** (decision 17 back in force; decision 38 amended), with dropping Maybe kept as a provision to revisit with pilot data. GD-18 stands: the desk calls top venues first during the place-facts calls; for the rest the organiser sends from their own WhatsApp, or the desk or Tilly sends where the number is confirmed.

## 7. Risks to the product, not the dates

| Risk | What we do |
| --- | --- |
| A beefy MVP hides whether the loop works | The scorecard reads P1 to P5 on their own. Gate 1 uses only them |
| More features, more for crews to learn | Simple mode stays the default; everything else sits one tap away. P5 and the interview catch it |
| Switched-on features with little content (Seen, buzz, feeds) look empty | No label when data is thin; Seen starts from crews; the curator fills collections before the beta |
| Three or four crews are too few to read | Stage A gives signals only. Marks are read at 12 crews (Gate 1) and in the beta (Gate 2) |
| Friends answer in the group chat, not on the link | A real finding. The organiser counts them in by name; P2 tells us how often |
| Desk load grows with every partial | Every workaround sits behind a flag and keeps its source, so it switches off cleanly when the real integration lands (integration research section 3) |
