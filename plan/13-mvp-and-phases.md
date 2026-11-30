# 13. The MVP that proves Plansy, and the phases after it

Version 1, 30 Nov 2026. Status: proposal for the founder, complete draft (sections 1 to 7 written). Nothing here is started. Still to do: one review pass; the orchestrator updates `TRACKER.md` and `plan/04`. Update after writing: the founder has answered GD-16 to GD-18 (decision 38): the open vote is In / Pass, the desk calls top venues first, otherwise the organiser sends from their own WhatsApp. Where this file asks for those answers, they are given; the pilot marks (M-2) are agreed. It answers his ask: "audit what we should build in phase 1 that will prove the MVP and have the most value and then what we keep adding".

Read from: `DECISIONS.md` (1 to 37), `TRACKER.md`, `docs/product/` (01, 03, 04, 13, 14), the founder walkthrough, the UI audit, `plan/00`, `04`, `05`, `10`, `12` (v7), the draft `plan/11`, the B48 audit, the three Reaper rounds, the free place data research, the integration workarounds research, `docs/business/03` and `plan/03`. Code checked on `main` (2ce5b25) and on the six running branches.

Sizes are agent-days of building; reviews add about a third. Sizes for work not yet sized elsewhere are estimates and are marked **[E]**. Nothing is bought, signed up for or sent without the founder.

## The answer on a page

1. **Prove one thing first.** The person who always plans can get a group night out decided and settled with one WhatsApp message, friends answer with one tap and no install, and the crew does it again. If that is true, Plansy has a reason to exist. If it is not, nothing else we have planned will save it.
2. **Phase 1 is that loop and nothing else.** Simple mode plan, one-tap guest page, "It's on", a booking the organiser sends themselves (or the desk makes by hand), a reminder, "Did you go?", and "same again". On the web for everyone, in the app for the organiser, and in a one-to-one WhatsApp chat with Tilly for the beta if the number is live.
3. **Today's MVP scope is about three products.** `docs/product/14` lists the always-fresh hub, the ask-anything finder and the group loop, with about 150 MVP features. Phase 1 keeps about a third. The rest is not thrown away. Most of it is already built and merged. It stays switched off or plain until its phase.
4. **The build is not the long pole. Proof is.** Phase 1 is about 78 agent-days. The slow parts are real crews using it over real weekends, the founder's accounts, and the look and feel he asked for.
5. **Three dates.** Paper pilot from Fri 11 Dec. Friends alpha on the built loop Mon 18 Jan. Closed beta Mon 1 Mar. Two proof gates: Fri 5 Mar and Fri 26 Mar. Public launch stays Fri 2 Apr 2027, shaped by the second gate.

## 1. The one thing to prove

### The hypothesis

**In a Nairobi friend group, the one person who always plans will use Plansy to settle a night out with one message in the crew's own WhatsApp group; friends will answer with one tap and no install; the night will happen; and the same crew will plan again within two weeks.**

| Part | Meaning |
| --- | --- |
| Who | The organiser: the one in every crew who ends up choosing, chasing and booking. The Reaper review found this is who the product is really for. |
| Job | "Get us decided and sorted for Friday without thirty messages." |
| Behaviour that shows it works | A plan is shared, a friend answers, a place is settled, people go, and the crew comes back without being asked. |

What Phase 1 does **not** try to prove: that the hub is complete and fresh (H2), that people use Ask (H3), that venues answer a booking agent fast (H4), that venues claim pages (H8), or that link-outs earn money (H9). Each is a later phase with its own test. They are listed in section 4.

### The proof metrics

The targets are the stage B marks the founder is already asked to agree in `plan/12` section 10.2 (GD-17). They are written here as shares so they work at any size. This file adds no new numbers.

| # | Metric | Target (go) | Kill line (no-go) | How the build measures it |
| --- | --- | --- | --- | --- |
| P1 | **Decided by a person.** Shared plans that lock because a friend answered or the organiser picked, not by default | 80% or more | Under 50% | The lock reason saved on every plan (`plan/12` B1) |
| P2 | **Friends answer.** Plans where someone other than the organiser taps; time to the first answer | 60% of plans; median 60 minutes or less | Under 40%; over 4 hours | Events `link_opened` and `first_friend_reply` from the guest page and the app (B2, B5) |
| P3 | **The night is settled and happens.** Decided plans with a known outcome (confirmed or walk-in); plans that reach "happened" | 50% settled; 40% happened | Under 30% settled; under 27% happened | "Did they say yes?", "We're here" and "Did you go?" answers, and the booking log (B6, B7) |
| P4 | **Crews come back.** Crews with a second plan within 14 days of their first | 40% or more (5 of 12) | Under 25% | Plans counted per crew. Also watched, no mark yet: 2 plans in 4 weeks (`docs/product/13` aims at 30% of active crews) |
| P5 | **It is little work.** Organiser: create to share. Friend: taps to "I'm in" | Organiser 4 steps, 6 taps, 60 seconds (median). Friend 1 tap (median) | Over 10 taps or 2 minutes; friend over 2 taps | `create_to_share_ms`, `create_to_share_taps`, `taps_to_in` (B3, B4). Plus the interview: 8 of 12 organisers say "less work than usual" (B14) |

Guardrails that stop a part, not the product: no false "booked" (B9); at most 1 crew in 12 annoyed by messages (B15); cost under KES 25 per monthly user (`docs/product/14` H12).

**The decision rule is `plan/12` section 10.3, unchanged.** Go needs P1, P3 and P4 at "go" and nothing at the kill line. Any of P1, P3, P4 at the kill line after one re-run means stop adding, and rethink around what did work.

**One new piece of work makes this visible:** a one-page proof scorecard in the admin console, fed by the event log (workstream PS, section 3.4). Without it the gates are opinions.

## 2. The audit: every feature, scored

Scores: **Proof** = how much it helps prove the hypothesis. **User** = value to a user on day one. Both 0 to 3. **Cost** = what is still to build or run: S under 2 agent-days, M 2 to 5, L over 5. "Built" means merged on `main` or finished on a running branch.

Verdicts: **P1** Phase 1. **P1 narrow** a cut-down form in Phase 1. **P2, P3, P4** that phase. **Cut** not planned.

### 2.1 The group loop (catalogue D, E, F; `plan/12`; B48)

| Feature | Proof | User | Cost | Waits on | Verdict |
| --- | --- | --- | --- | --- | --- |
| Simple mode: 4-step create, 2 or 3 options, "Let Tilly pick", "Just pick" (B48, `plan/12` 1.0; replaces D4 to D6, D8, D14) | 3 | 3 | L (G1, G3, G6) | Nothing | **P1** |
| No-install link and one-tap guest page (D2, D3) | 3 | 3 | M (G5); old page built | A domain | **P1** |
| Count friends in by name; late joiner; head count (`plan/12` 1.4) | 3 | 3 | In G3, G5 | Nothing | **P1** |
| "It's on" card with "why this won"; decided card as an image (D16) | 2 | 3 | In G6 | Nothing | **P1** |
| Book it yourself: "Message the venue" link, call, walk-in, "Did they say yes?" (F3, F7, F9, C17; workaround W3) | 3 | 3 | M (G4) | Nothing | **P1** |
| Booking desk by hand: a person asks the venue to hold or confirm (F5, GD-0a) | 3 | 3 | S (a checklist and a sheet) | A desk phone and a person | **P1** |
| One reminder with everything; "We're here"; "Did you go?" (E1, E2) | 3 | 2 | In G3, G4 | Push needs an app build; else email and web | **P1** |
| "Same as last time" and the stable crew link (D1) | 3 | 2 | In G3, G6 | Nothing | **P1** |
| "Split evenly" as text (E6) | 1 | 2 | S | Nothing | **P1 narrow** |
| The open vote under "More options": In, Pass, Can't, suggestions (D7 to D13, D15, D19) | 1 | 1 | M (about 3 days in G5, G6) | Stage A result | **P2**, only if crews ask. Votes decided 2 of 10 walked nights |
| Pick a time, pick both (shapes B, C; D5, D26) | 0 | 1 | M | — | **P2 or later** |
| Swipe mode (D12), anonymous votes (D13) | 0 | 1 | Built in the engine | — | **Cut** from the guest page; revisit in P3 |
| "Ask for another place", helper, fork, cancel and move (`plan/12` 1.8, T-rows) | 1 | 2 | In G3 | Nothing | **P1 narrow**: cancel, move and late joiner only. Re-pick ask and helper in P2 |
| Travel fairness, private budget, allergy limits in scoring (D17, D19) | 1 | 2 | Built (engine) | Nothing | **P1**, unseen: they shape the options, no screens |
| Plan chat (D22) | 0 | 1 | Built | — | **Cut** for now. The crew already has WhatsApp |
| Booking agent in code: request, hold, release, change, swap (F2, I4, B29, G7, G8) | 2 | 3 | L (11 days, two Fable workstreams) | Meta venue number, templates, GD-18, venues' yes by phone | **P2**. The desk does this job by hand in Phase 1 |
| The night extras: share my plan, ride link, home-safe, offline card (E4, E5, E12) | 0 | 2 | M (B16) | — | **P2** |
| Square up calculator with "pay the organiser" (E6 full) | 0 | 2 | S; rules built | — | **P2** |
| M-Pesa STK Push, deposits, chip-in (E6 V1, E7, E8) | 0 | 2 | L | Safaricom, a licensed partner | **P4** |
| Multi-stop, recurring crew, templates, fairness memory, group memory (D18, D20, D23, D24, E10) | 0 | 2 | L (G12) | Proof first | **P3** |

### 2.2 WhatsApp (O10, N3; B48; decision 36)

| Feature | Proof | User | Cost | Waits on | Verdict |
| --- | --- | --- | --- | --- | --- |
| The plan link shared in the crew's own group | 3 | 3 | None | Nothing | **P1** |
| Free Tilly in a one-to-one chat: start a plan, JOIN, one-tap answer, "It's on", one reminder (WG2) | 2 | 3 | M (5 days) | A live people number (try the starting tier, workaround W2), approved templates | **P1b**: built for the beta, never blocks the alpha. First cut if Meta is slow |
| Meta's test number on 5 team phones (W1) | 1 | 0 | S | Founder's Meta app | **P1** (testing only) |
| Thursday ideas, forwarded posters, venue claims on WhatsApp | 0 | 1 | Built or M | Templates, numbers | **P3** |
| Hand-run Plan group test (WG-T) | 0 | ? | By hand | Consent words (done), a desk person | **P2**, in the beta's March weekends, when there are enough crews |
| Paid Plan groups, Plus Group, Plan pass (WG5, WG6) | 0 | ? | L | Blue-tick badge, advocate, the test passing | **P4** |

### 2.3 Finding a place (catalogue B, C, H, O, P, Q)

| Feature | Proof | User | Cost | Waits on | Verdict |
| --- | --- | --- | --- | --- | --- |
| A going-out place base: Overture plus OpenStreetMap, matched, "everyday" places hidden (B43) | 2 | 3 | M | Nothing | **P1** |
| Top 300 venues with booking facts and a checked date: takes how many, how they book, price a head (G9, P1 to P3) | 3 | 3 | S to build; about 25 to 40 desk hours of calls | A person to call | **P1**. This is what makes the three options good |
| Search, area, basic filters, place page, map (B1 to B6, C1, C2, C10, C16) | 2 | 3 | Built (B13, B25, B18); B42 wires it | Nothing | **P1 narrow**: one list, one map, one place page |
| "See on Google Maps", "See their Instagram" links (P3, workaround G1) | 1 | 2 | S | No key needed | **P1** |
| Paste a link to add a place (P4) | 2 | 2 | S | Nothing | **P1** |
| This week's events from Luma, ticket sites, forwarded posters (O1 to O7, J1; B26) | 1 | 3 | Built on the branch | A model key for posters, or the desk types them | **P1 narrow**: runs nightly, no social connectors, no promise of "everything" |
| Tilly's shortlist for a plan (D10, I2, I3) | 3 | 3 | Built (engine, no AI model) | Nothing | **P1** |
| Ask in plain words from our own data (O9 level 1, B9, I1; B15 built, B28) | 1 | 2 | M (3 days, cut from 5) | An open-model key, $30 cap | **P1 narrow**: text only, our data only. The loop works without it |
| Ask on the live web, voice, poster upload (O9 level 2, O11, O16) | 0 | 2 | M | Search key | **P2** |
| The "always fresh" promise: all sources, freshness engine, curator queue at full size, new-venue detection (O8, O12, O15, O17 to O19; B26b) | 0 | 3 | L, plus about 30 curator hours a week | Founder's 13 data answers; the 10 Jan test | **P2** for launch size, **P3** for the full engine |
| Ratings by source, Google rating on tap, TripAdvisor (C8, C9) | 0 | 2 | M | Google key or vendor (never both), after 10 Jan | **P2** |
| Vendor import (B27) | 0 | 1 | Built | A purchase | **Merged, off.** Used only if the 10 Jan test fails a field |
| Twelve feeds, collections, creators' lists, Right Now, Trending (H2 to H8, B7) | 0 | 2 | Built (ranking); screens M | Content | **P2** (three feeds), **P3** (the rest) |
| Buzz label (walkthrough item 1, B46) | 0 | 2 | M | Lawful signals; the engine | **P3** |
| Menu, allergen flags on the page (C3 to C5) | 0 | 2 | Built | Venue data, which we lack | **P3**. Profile limits still shape the options in P1 |
| Partner hotels, business feed, opening soon, getaways (O19 to O22) | 0 | 1 | M each, plus sales | Partners | **P3 or later** |
| Alerts, Thursday weekend plan, new near you (Q5, Q6, Q8) | 0 | 2 | Built (notify) | Consent v2, content worth alerting | **P3** |
| Warehouse, tracking plan (Q1, Q2) | 3 | 0 | Built; S to add the Phase 1 events | Nothing | **P1** (it is how we measure) |

### 2.4 Social, reviews, parties, venues, money (catalogue A, G, H, J, K, L, M, N, R)

| Feature | Proof | User | Cost | Waits on | Verdict |
| --- | --- | --- | --- | --- | --- |
| Phone sign-in for the organiser; first name only for friends (A3, GD-3) | 3 | 3 | Built; G5 lightens the guest side | An SMS provider | **P1** |
| Three-tap start, allergies, diet, budget comfort (A4 to A7, P1) | 1 | 2 | Built | Nothing | **P1 narrow**: asked once, skippable, one screen |
| One-question review after the night (G1) | 2 | 1 | In G4, G6; Takes API built | Nothing | **P1 narrow** |
| Full Takes: criteria, tags, voice notes, photos, reactions, replies (G2 to G16) | 0 | 2 | Built (B30, B17) | Enough nights out to have content | **P2** on place pages; voice and photos **P3** |
| Seen feed, follows, find friends, creators (H1, H11, A16) | 0 | 2 | Built | Content and contacts consent | **P3** |
| Profile, settings, privacy, block, report, delete my data (A10, L1 to L4) | 0 | 2 | Built (B17); 1.5 days of routes | Nothing | **P1 narrow**: settings, privacy, report, delete |
| Stamps, streaks, collections, magazine (A12 to A14, H12) | 0 | 1 | M | — | **P3 or cut** |
| Parties and RSVP page, event submission (J2, J4, J10) | 0 | 2 | Built | — | **P3**; hidden until then. Shape D ("I've picked, who's in?") covers the simple case in P1 |
| Venue page: claim, edit, replies (K0 to K3, K8) | 0 | 0 | Built on stand-ins; 17 routes missing | Venues | **P3**, free. Not linked in P1 |
| Venue dashboard, fees, deals, venue agent (K4 to K15, I7) | 0 | 0 | L | — | **Cut** (decision 37) |
| Admin console, queue, agent log (M1, M2) | 2 | 0 | Built | Staff two-factor before beta | **P1**: place fixes, the desk's booking log, the scorecard |
| Cost and quality dashboards, support inbox (M3 to M5) | 0 | 0 | M | — | **P2** |
| Android app, web app (N1, N2) | 3 | 3 | Screens built; builds 3 days | An Expo account; Play account later | **P1** |
| iPhone app from the store or TestFlight (N1) | 1 | 3 | Same code | Apple account (D-U-N-S, 2 to 3 weeks) | **P1 if the account lands**; else iPhone users use the web app |
| Top-10 look, Apple-native feel (walkthrough item 2) | 2 | 3 | L | Founder's taste reviews | **P1 for the Phase 1 screens only**. The rest when its phase comes |
| Affiliate links, link-out tracking (O14) | 0 | 0 | S | Signed deals | **P3** |
| Plus, Plus Group, promoted placements (R2, R3, H14) | 0 | 0 | L | Users first | **P4** |
| Swahili, visitor mode, accessibility filters, low-data mode (A17, A18, B10, B11) | 0 | 2 | M | — | **P3**. The guest page stays under 300 KB in P1 |
| More cities (N6) | 0 | 0 | Built in | — | **P4** |

### 2.5 What the audit says

- **Proof sits in about 15 features.** All are in the group loop, the place base behind the three options, and the measurement.
- **The two biggest costs in today's MVP prove nothing yet:** the always-fresh hub (people hours every week) and the booking agent in code (two Fable workstreams that wait on Meta and on venues saying yes).
- **A lot is already built.** Takes, parties, the venue page, feeds, notifications and payments are merged. Keeping them switched off costs nothing. Polishing and testing them now would cost weeks. So they wait.
- **The founder's own priorities point the same way:** few steps (Simple mode), WhatsApp first (the link, then the one-to-one chat), free and cheap (Phase 1 needs almost no AI model; the shortlist is rules), no venue side.

## 3. Phase 1: the MVP

### 3.1 The core loop, end to end

| # | Step | Where | Notes |
| --- | --- | --- | --- |
| 1 | The organiser says what and when | App or web, 1 screen | Or one message to Tilly on WhatsApp (beta) |
| 2 | Three options that fit the crew, or "Let Tilly pick" one | App or web | From the top 300 checked venues first; rules, not an AI model |
| 3 | One message to share | The crew's own WhatsApp group | A link and a short line. No Plansy number is needed |
| 4 | Each friend taps "I'm in, B works" | Web guest page, no install, first name only | Or one tap in a WhatsApp chat with Tilly (beta) |
| 5 | It decides: most picks at the cutoff, or the organiser picks | Automatic | Silent friends are counted in by name |
| 6 | "It's on" card, with why | Everywhere; an image to post | |
| 7 | Book: "Message the venue" with the text ready, call, or walk in. For a hold, the desk asks by hand | Organiser's own WhatsApp or phone | "Did they say yes?" closes the loop |
| 8 | One reminder with time, place and map link | Push, web or WhatsApp | |
| 9 | "We're here", then "Did you go?" and one question the next morning | App, web or WhatsApp | This is how a night out is counted |
| 10 | "Same again next week?" | The crew link | This is P4 |

### 3.2 Surfaces and data

| Surface | Phase 1 | Not in Phase 1 |
| --- | --- | --- |
| Web guest page | The whole friend side. The most important screen in the product | Swipe, open vote, phone code |
| Mobile app | Organiser's side: Plan (Simple mode), plan home, It's on, booking sheet, a simple Explore and place page, Me and settings. Android test build; iPhone when Apple's account lands | Seen, Activity feed, parties, full Takes, voice Ask, the night extras |
| Web app | The same organiser flow, so an iPhone user without a build loses nothing | The same list |
| WhatsApp, one-to-one | Beta only, if a live number exists: start, JOIN, answer, "It's on", one reminder. At most 4 messages a friend a plan | Groups, Thursday ideas, posters, square up |
| Admin console | Place fixes, the events queue, the desk's booking log, the proof scorecard | Dashboards, support inbox |
| Venue page, landing page | Landing page and waitlist stay as they are | Venue page not linked |

| Data | Phase 1 source | Cost |
| --- | --- | --- |
| Places | Overture and OpenStreetMap, matched; about 6,000 going-out places | $0 |
| The 300 that matter | Desk calls and public pages: group size, how they book, price a head, a contact note (also answers GD-18) | Desk hours |
| Events | Luma, ticket site pages inside robots.txt, forwarded posters, the web form | $0 to a few dollars of model use |
| Ratings | None of our own yet. "See on Google Maps" link. Our one-question reviews start counting | $0 |
| Maps | Open tiles, no key | $0 |
| AI | Shortlist and decisions are rules. One small open model for Ask and poster reading, $30 cap | Under $30 a month |

No Google key, no vendor, no social connectors in Phase 1. The 10 Jan coverage test still runs, and decides what Phase 2 adds.

### 3.3 Workstreams: in, changed, out

**In as planned**

| ID | Workstream | Owns | Model | Size |
| --- | --- | --- | --- | --- |
| B49 (G0) | Group loop spec update | `docs/product/04`, `07`, `11`, `13`; `plan/02`, `plan/03` s8 | Opus | 3 |
| B50 (G1) | Huddle engine v2 (Simple mode rule, shapes, the `why`) | `packages/huddle-engine/` | Opus | 4 |
| B51 (G2) | Schema for the group loop | new `supabase/migrations/` | Opus; Fable reviews | 3 |
| B52 (G3) | Plan lifecycle in the API | `apps/api/src/modules/plans`, `votes`, `pitches`, `crews`; `packages/contracts` | Opus | 7.5 |
| B53 (G4) | Hand-off capture, booking log, check-in | `apps/api/src/modules/bookings/self/`, `approvals/` | Opus; Fable reviews | 3.5 |
| B58 (G9) | Place facts for users, the capture sheet | place page, option cards, `ops/` | Opus; Sonnet | 1.5 |
| B34b | Staging and deploys | `infra/`, `.github/` | Opus | 2 |
| B36 | Test builds, rename to Plansy in the app | `apps/mobile/eas.json`, `store/` | Opus | 3 |
| B43 | Place base: OpenStreetMap load and the matcher | `services/ingest/` | Opus | 2 [E] |
| D9, D10 | Prototype v2 and its review loop | `design/` | Opus | Running |

**In, changed**

| ID | Workstream | Change | Model | Size |
| --- | --- | --- | --- | --- |
| B54 (G5) | Guest page v2 | Simple mode page, late joiner and crew link only. The open vote, slots and Can't wait | Opus | 3 (was 4) |
| B55 (G6) | Mobile and web plan flows | Simple mode, shape D, It's on, booking sheet, plan card, "We're here", "Did you go?", one-question review, "same again". Built on the new UI kit. No open vote | Opus | 6.5 (was 8.5) |
| B59 (G10) | Scenario tests | The Simple mode and self-route rows of `plan/12` section 4 only | Opus; Sonnet | 2 (was 3) |
| B60 (G11) | Pilot | Stage A on paper from 11 Dec. Stage B is the widened alpha from 5 Feb and the beta | Founder, desk; Haiku write-ups | Weeks |
| B42 | API wiring (from the draft `plan/11`) | Only what Phase 1 calls: route table, search, a basic feed, notify drain, events endpoint for the scorecard, storage buckets | Opus | 4 [E] |
| B45 | Web and guest catch-up to real routes | Consumer plan pages and guest page only | Opus | 2 [E] |
| B28 | Tilly go-live | "Tilly lite": the plan shortlist through the real API, and text Ask on our own data with one small open model and caps. No live web, no voice | Opus | 3 (was 5) |
| B38 | Seed and ops | The top 300 list, the call script, the event source list. No collections, creators or hotels | Opus; Sonnet look-ups | 2 (was 3) |
| B37 | Privacy routes | Delete my account and download my data only | Opus | 1.5 [E] |
| B35 | Monitoring | Error tracking, uptime check, one backup drill | Sonnet | 1 (was 2) |
| B39 | Security review | Scoped: sign-in, guest tokens, row rules, the approval gate, webhooks | Fable | 2 (was 3) |
| B40 | Speed | Guest page weight and first screen only | Opus | 1 (was 3) |
| B41 | Readiness sweep | Phase 1 screens, every role, on the founder's link | Opus; Sonnet checkers | 3 |
| WG2 | Free Tilly in one-to-one chats | Phase 1b. Starts after G3's contract. Ships to the beta only if a live number and templates exist by 14 Feb | Opus | 5 |

**New, small**

| ID | Workstream | Owns | Model | Size |
| --- | --- | --- | --- | --- |
| UI-1 | Native UI kit rebuild from Prototype v2: system fonts, real sheets, large titles, haptics, photo-first cards | `packages/ui-native/`, `packages/ui-web/`, `packages/tokens/` | Opus | 4 [E] |
| UI-2 | Re-skin of the Phase 1 screens that G5 and G6 do not rebuild: shell and tabs, Explore, place page, Me and settings | `apps/mobile/src/shell`, `features/explore`, `place`, `me`, `settings`; matching web pages | Opus | 5 [E] |
| PS | Proof scorecard: P1 to P5 and the guardrails on one admin page, by week and by crew | `apps/admin/`, `services/warehouse/` | Opus | 1.5 [E] |
| DK | Desk kit: checklist, booking log screen in admin, consent line, next-day call script | `ops/pilot/`, `apps/admin/` | Opus; Haiku | 1.5 [E] |

**Phase 1 total: about 78 agent-days of building, about 105 with reviews.** The same list without cuts (all of `plan/12`, the WhatsApp workstreams, the rest of `plan/04`, a full UI rebuild) is about 135 to 150.

**Out of Phase 1** (each has a phase in section 4): B56 (G7), B57 (G8), B29 booking agent in code; B16 beyond the plan card; the open vote; B46 buzz; the B26b engine; B27 beyond the merge; live web Ask; full Takes and Seen screens; parties; venue page routes (B44's venue part); WG-T, WG4 to WG6; B61 (G12); live M-Pesa.

### 3.4 Sequence and dates

Day 1 is the founder's yes. Dates assume a yes by Fri 4 Dec and the launch hold lifted for this list only.

| When | Agents | People | Ends with |
| --- | --- | --- | --- |
| **30 Nov to 6 Dec** | Finish and merge the six running branches (section 5). D9, D10 on the 12 core screens. G0 as documents | Founder: decisions in section 6, Meta verification, D-U-N-S request, desk phone and SIM, 3 or 4 crews named | Main has every built screen. Spec is one document |
| **7 to 20 Dec** (wave 1) | G1, G2, B43, B42, B34b, UI-1. Then G3 and G9. DK | **Stage A, the paper pilot:** weekends of 11 and 18 Dec. The founder is the desk. December is the busiest going-out month; use it | Staging link live. First real plans noted on the sheet |
| **21 Dec to 10 Jan** (wave 2) | G4, G5, G6 (Simple mode first), B45, B28 lite, B36, PS, UI-2. B26 runs nightly | Stage A third weekend (1 or 8 Jan). Top 300 calls start. 10 Jan coverage test | The built loop on staging, on a phone and in a browser |
| **11 to 17 Jan** | G10, B37, B35, fixes. Sweep of the loop | Founder walks the loop on his own phone | **M3: Phase 1 feature-complete** |
| **Mon 18 Jan** | Weekly fix rounds | **Friends alpha:** 3 or 4 crews, web link and Android build | Real plans in the event log |
| **18 Jan to 14 Feb** | WG2, B39, B40, weekly fixes from the alpha. From 15 Feb: Phase 2 items that do not touch Phase 1 screens, behind flags | Curator starts 1 Feb. **Fri 5 Feb: alpha widens to 12 crews** (needs GD-17). Advocate review | 14 Feb: the workarounds gate. Which integrations are live for the beta |
| **15 to 28 Feb** | B41 sweep. Freeze | Desk rota for the beta | **M6: beta-ready, signed by the founder** |
| **Mon 1 Mar** | | **Closed beta opens:** 300 testers in crews | |
| **Fri 5 Mar** | | **Gate 1:** the 12 alpha crews, three weekends and 14 days. Go, fix or no-go on P1 to P5 | Phase 2 switched on, or not |
| **Fri 26 Mar** | | **Gate 2:** the beta's first three weekends | The shape of 2 Apr (section 4) |

If something slips, cut in this order: WG2, text Ask, UI-2 for Explore and Me, the iPhone build, events. Never cut: the guest page, Simple mode, the self booking route, "Did you go?", the scorecard.

### 3.5 What the founder must do, by when

| By | Do | Why | Cost |
| --- | --- | --- | --- |
| Fri 4 Dec | Answer section 6 (GD-16 to GD-18 are done, decision 38) | Wave 1 starts on Mon 7 Dec | — |
| Fri 4 Dec | Start Meta business verification under Jenga Labs. Ask for the D-U-N-S number | Meta's and Apple's clocks are the slowest | Free |
| Fri 4 Dec | Name 3 or 4 crews (about 20 people) and get their yes to the alpha line | Stage A | — |
| Mon 7 Dec | A desk phone and a fourth SIM, used by a person only | The desk books by hand | About KSh 100, plus a phone if no spare |
| Fri 11 Dec | Free staging accounts: database, web host, build service. Fix GitHub billing or accept hand-run CI | Staging link | $0 |
| Fri 11 Dec | Meta app, test number, 5 team phones. Try to register the people SIM | Tests on real phones; maybe a live number early | Free |
| Mon 14 Dec | A domain for plan links (after the trademark search, decision 25). SMS provider. Model key with a $30 cap. Apple and Google enrolment | The link in WhatsApp needs a real address; organisers need a sign-in code | About $15 to 40; about $8; $30 cap; $99 a year and $25 once |
| 11 Dec to 9 Jan | Be the desk on three weekends | Stage A | Time: about 4 to 6 hours a weekend |
| Sun 10 Jan | Read the coverage test. Google key or vendor or neither, for Phase 2 | Decision 35 | $0 now |
| Mid January | Advocate booked. Written yes to widen the alpha to 12 crews on 5 Feb | Legal cover for stage B | Fixed quote |
| Mon 18 Jan | Walk the loop on his phone. Say yes or list blockers | Alpha | — |
| Mon 1 Feb | Curator starts, part-time at first: top 300 facts, events queue, the desk | People hours are the real cost | About $350 a month |
| Mon 8 Feb | Managed database for production | Beta | About $35 to 55 a month |
| Sun 14 Feb | The workarounds gate | Beta set-up | — |
| Sun 28 Feb | Sign-off on the sweep | Beta | — |

Money for Phase 1, to 1 Mar: about **$250 to 400** of technology in total, plus one month of the curator. No vendor, no Google billing, no search key.

## 4. The phases after

Each phase has a trigger. Without the trigger it does not start, whatever the date.

| Phase | Name and dates | Trigger | What we add, in order of value | Size | Cost change |
| --- | --- | --- | --- | --- | --- |
| **1** | Prove the loop. Now to 1 Mar | Founder's yes | Section 3 | 78 | About $40 to 100 a month, plus the curator from Feb |
| **2** | Launch pack. Built from 15 Feb behind flags; on after Gate 1 (5 Mar); live by 2 Apr | Gate 1 is "go" | 1. Booking agent in code for venues that said yes by phone (B29, G7, G8). 2. Store builds and listings; push everywhere. 3. Something to browse for people who arrive alone: three feeds (tonight, this weekend, new), events at full source list, the curator's queue. 4. Ratings by source, with the Google key or the vendor as the 10 Jan test decided. 5. Takes on place pages. 6. The night: square up calculator, share my plan, ride link. 7. The open vote and "ask for another place", only if alpha crews asked. 8. Ask on the live web, with caps. 9. Hand-run Plan group test in the beta (WG-T). 10. Legal sign-off and regulator registration | About 45 [E] | WhatsApp fees start (about KES 10 to 30 a plan in chat mode). Search key $0 to 25. Curator at about 30 hours a week. About $460 to 1,000 a month in the launch months (`plan/00`) |
| **3** | Habit and reach. April to July | The 30 Apr four-week review shows P4 holding in public (30% of active crews plan twice in 4 weeks) | 1. Thursday weekend plan and alerts. 2. Repeat tools: weekly auto-repeat, group memory, "our list", share to Plansy (G12). 3. Seen feed, follows, voice and photo Takes. 4. The full freshness engine and the buzz label (B26b, B46). 5. Parties and RSVP. 6. Collections and creators' lists. 7. Free venue claims and edits. 8. Tracked link-outs and the first affiliate deals. 9. Swahili | About 55 [E] | Hub AI about KES 6,500 a city a month. A second curator only if the queue needs it |
| **4** | Money and more places. From August | 10,000 monthly users, and the month-10 gate: link-outs at KES 13 a user a month (Oct 2027) | 1. Promoted placements (Dec 2027, decision 20). 2. Plus, Plus Group and the Plan pass (2028). 3. Paid Plan groups, if the test passed, the badge came and the advocate agreed (WG5, WG6). 4. Square up by STK Push through a licensed partner; deposits. 5. Partner booking systems. 6. Mombasa and Kisumu | 60 or more [E] | Team, not technology, is the cost. Stay in the low case of `docs/business/03` until this gate |

**What each gate can say**

| Gate | Go | Fix | No-go |
| --- | --- | --- | --- |
| Gate 1, Fri 5 Mar | Switch Phase 2 on | Fix the weak step, run one more weekend, look again on 12 Mar | Stop Phase 2. Rethink around what worked, most likely "I've picked, who's in?" |
| Gate 2, Fri 26 Mar | Public launch on 2 Apr as planned | 2 Apr becomes an open beta by invite link, no launch party or press. Public launch moves four weeks | Stay a closed beta. Nothing is announced |

The hub and the finder get their own proof in Phase 2 and 3: coverage of a weekly hand-sampled list (H2), and Ask answer rate and weekly use (H3). They are promises we make to the public, so they must be true before 2 Apr at launch size, not at full size.

## 5. What stops or changes now

### Running

| ID | What | Do now | Why |
| --- | --- | --- | --- |
| B14 | Mobile Plan, Pitch, Huddle, booking (3 review rounds done) | **Merge, then stop.** No more polish | It was built to the old flow in `04`: time slider, six-place vote. G6 replaces the create and vote screens with Simple mode. Its data layer, offline vote queue and booking sheet carry over |
| B13 | Mobile Tonight, Explore, place, event | **Merge.** Phase 1 uses Explore, the place page and the map. Tonight becomes one job: start a plan, your plans, a few picks | Seven sections on one screen is what the founder called cheap and complicated |
| B15 | Mobile Ask and Tilly chat | **Merge.** Text Ask on. Voice and poster upload behind a flag | Runs on a fixture today; B28 lite makes it real |
| B17 | Mobile Takes, Seen, Me, settings | **Merge.** Me, settings, privacy, report and block on. Seen and the Activity feed hidden. Take composer cut to one question | No content to show yet |
| B26 | Discovery go-live | **Merge and run nightly** for events and posters only. No social connectors | Cheap, already built, and events are worth having. It does not carry the proof |
| B27 | Vendor import and kill switch | **Merge as it is, switched off. Stop the review at the round that closes the open blocker.** No purchase | Decision 35 makes it a fallback. More Fable rounds on a switched-off service are poor use of the weekly allowance |
| D9, D10 | Prototype v2 and its review | **Keep. Narrow to the Phase 1 screens** (the core 12 already cover them). Add the Simple mode create screen and the one-tap guest page as the two hero screens | The founder's top priority; these two screens are the product |
| WG7, F1, B26b, workarounds research | Done | Nothing | — |

### Held

| ID | What | Now | Why |
| --- | --- | --- | --- |
| B49 to B55, B58, B59 (G0 to G6, G9, G10) | Group loop | **Release from the hold**, in the order of 3.4, with the cuts in 3.3 | This is Phase 1 |
| B56, B57 (G7, G8), B29 | Booking agent in code, venue templates, desk console | **Hold to Phase 2** | 11 days and two Fable workstreams that wait on Meta, GD-18 and venues. The desk proves the same thing by hand. GD-0a is kept: the booking job is in the pilot, done by a person first |
| B16 | The night and Square up | **Re-scope** into G6: plan card, one reminder, "We're here", "split evenly" text | The rest is comfort, not proof |
| B28 | Tilly go-live | **Re-scope** to Tilly lite (3 days) | The shortlist needs no model; live web search waits |
| B38 | Seed and ops | **Re-scope** to the top 300 and the event sources | Collections, creators and hotels are Phase 3 |
| B34b, B35, B36, B39, B40, B41 | Staging, monitoring, builds, security, speed, sweep | **Release**, scoped to Phase 1 | Needed for any real user |
| WG2 | Free Tilly in one-to-one chats | **Phase 1b**, starts after G3's contract | WhatsApp first is the founder's direction, but it must not block the alpha |
| WG-T | Hand-run Plan group test | **Move to the March beta** | Stage A has 3 or 4 crews; the test wants 6 to 10. Do not load two tests on the same few crews |
| WG4, WG5, WG6 | Badge, paid Plan groups, billing | **Phase 4.** The founder can still apply for the badge when verification lands; it costs nothing | No evidence yet that crews want it |
| B46 | Buzz label | **Phase 3** | Needs the engine and real signals to "provide value" |
| B26b engine build | One discovery engine | **Phase 2 for launch size, Phase 3 in full.** His 13 answers can wait until after 10 Jan | Research is done; nothing here helps the proof |
| B61 (G12), GV | V1 pack, venue's own side | **Phase 3**, as planned | — |
| B42, B44, B45 | From the draft `plan/11` | **B42 and B45 re-scoped and released. B44: privacy routes only** (as B37). Venue and admin action routes wait | Only what the loop calls |
| `plan/11` (draft, not approved) | One-week plan for a 7 Dec alpha | **Do not approve. This plan replaces it** | It builds every screen of the old flow in one week, about 75 agent-days, and would ship the rules `plan/12` then replaces. The alpha moves to 18 Jan on the new loop; the paper pilot covers December |
| UI kit and screen rebuild | After D10 | **Release as UI-1 and UI-2**, Phase 1 screens only | A full rebuild of about 40 screens is about 6 weeks; half of those screens are not in Phase 1 |
| Deck edits | | Stay held | — |

## 6. Decisions for the founder

| # | Decision | Options | Recommended |
| --- | --- | --- | --- |
| M-1 | The one thing Phase 1 proves | The group loop for the organiser (section 1) / all three promises of `docs/product/14` | **The group loop.** The hub and the finder are proved in Phases 2 and 3 |
| M-2 | The proof marks and the decision rule | P1 to P5 as written (this is GD-17) / change | **Approve.** Agree them before the first pilot weekend |
| M-3 | Phase 1 scope | Section 3 / today's full MVP | **Section 3.** About 78 agent-days instead of about 140; built work for later phases stays merged and switched off |
| M-4 | Lift the launch hold for the Phase 1 list only | Yes from Mon 7 Dec / wait for the full UI review | **Yes for wave 1** (engine, schema, API, place base, staging: no screens). Screens wait for his look at Prototype v2 |
| M-5 | The booking agent in code | Phase 2, desk by hand in Phase 1 / build now as `plan/12` lists | **Phase 2.** GD-0a stands: the job is done for the customer from day one, by a person |
| M-6 | The open vote ("More options") | Hold until crews ask for it / build with Phase 1 | **Hold.** Simple mode, "Just pick" and "Let Tilly pick" ship first. This also parks the Maybe-button part of GD-16 |
| M-7 | Free Tilly in one-to-one WhatsApp chats | Phase 1b for the beta, first to be cut / in the alpha / Phase 2 | **Phase 1b.** Needs a live number by 14 Feb |
| M-8 | The draft one-week plan (`plan/11`) | Replace with this plan / approve it | **Replace.** Paper pilot from 11 Dec, built alpha on 18 Jan |
| M-9 | Paper pilot in December with the founder as the desk | Yes, three weekends from 11 Dec / wait for the curator | **Yes.** It costs a phone, a SIM and a few hours, and tests the behaviour before the screens exist |
| M-10 | Widen the alpha to 12 crews on Fri 5 Feb, in writing, before the regulator registration is done | Yes with the advocate's review in hand / wait for the beta | **Yes**, so Gate 1 has an answer by 5 Mar. If no, Gate 1 moves to 26 Mar and Gate 2 to mid-April |
| M-11 | What 2 Apr is if Gate 2 says "fix" | Open beta by link, no launch event / launch anyway | **Open beta by link.** Keep the date, change the noise |
| M-12 | Tabs in Phase 1 | Hide tabs with nothing in them: Tonight, Explore, Plan, Me, with notices behind a bell / keep five (decision 32) | **Hide the empty one** until Phase 3 brings Seen and alerts. Fewer things per screen is his own rule |
| M-13 | B27 vendor import | Merge switched off and stop further review rounds / finish all four rounds | **Merge off, stop.** Finish the review only if the 10 Jan test says buy |
| M-14 | Data in Phase 1 | Open maps, top 300 by phone, events, links out; no Google key, no vendor / add ratings now | **Open and free only.** Ratings by source come in Phase 2 after the 10 Jan test. The 13 data-research answers can wait until then, except partner emails (free, send in December) |
| M-15 | Workarounds (the research report's D-1 to D-12) | Accept its recommended answers / go one by one | **Accept.** D-11's small builds that Phase 1 uses are already in section 3: "Message the venue" link, key-less map, Google Maps links, paste a link, Android test build |
| M-16 | Curator | Part-time from 1 Feb on the top 300, events and the desk / full hub hours from 1 Feb | **Part-time, about 15 to 20 hours a week** until Gate 1. Full hours with Phase 2 |
| M-17 | Money | Low case until the month-10 gate / plan for the base case now | **Low case** (as `docs/business/03` recommends). Phase 1 needs about $250 to 400 of technology in total |

GD-16 to GD-18 are answered (decision 38). M-2 is therefore agreed; M-10 (widening the alpha on 5 Feb) still needs his written yes.

## 7. Risks to this plan

| Risk | What we do |
| --- | --- |
| Three or four crews are too few to read | Stage A gives signals only. The marks are read at 12 crews (Gate 1) and again in the beta (Gate 2) |
| The founder has no time to be the desk in December | One helper on the desk phone; or stage A runs on two weekends. It must not slip past the alpha |
| The UI rebuild eats January | UI-1 starts in wave 1 on the kit, not the screens. G5 and G6 build the two hero screens straight on it. Explore and Me are first to keep the old look |
| Meta is slow | The loop does not need Meta. The link works in any chat; WG2 is the first cut |
| Friends answer in the group chat, not on the link | That is a real finding, not a failure of the build. The organiser counts them in by name (already in Simple mode), and P2 tells us how often |
| Switched-off features rot | They stay in CI and behind flags. Each gets a short check when its phase starts |
| Weekly usage line | Wave 1 is five builders, not eleven. Launch nothing new from 85% |
