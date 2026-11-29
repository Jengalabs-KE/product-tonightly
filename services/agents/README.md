# Tilly agents service

Tilly is the Tonightly concierge. This service is its core: the ask-anything finder, the booking agent, the plan manager and the review helper. It runs on its own. It needs no other folder in this repo, no API key and no network.

## Status (29 Nov 2026)

**Done.** Brief B04 is built and tested on fixtures.

- 152 tests pass, including the 50-request evaluation set. Type-check is clean. `npm run build` works.
- Everything runs on a recorded-fixture model and mock tools. No real model or vendor was called. Nothing was bought or signed up for.

**Assumptions I made** (no questions were asked mid-run):

1. **Recorded parses are hand-written.** No model key exists, so the 50 "recorded" model answers in `eval/` were written by hand to show what a good model should return. Re-record them once a key exists (see [Refreshing fixtures](#refreshing-fixtures)). The same checks must still pass.
2. **Time zones use a fixed offset per city.** Nairobi is UTC+3 all year. Cities with daylight saving need an IANA time-zone lookup before launch there.
3. **Area neighbours come from a small fixture list** (`src/fixtures/areas.ts`). In production they should come from the place-data service.
4. **Level 3 runs inside the request.** The answer is marked as a follow-up ("I'll message you"). A real background job queue belongs to the infrastructure workstream.
5. **Counter-offers inside the approved window** (for example 9pm when 7:30 to 9pm was approved) are accepted without a new tap, as a follow-up inside the request (doc 07, rule 2). Tilly still asks the venue for a final YES before it says "confirmed". Times outside the window need the organiser's tap.
6. **Live finds are never "good enough" alone.** Their confidence is capped at 0.79. A live find from a venue or ticketing page, or seen on two sources, is labelled Found; anything else is Unconfirmed. Live finds are dropped when the user has diet limits, because a page cannot prove a diet.
7. **Square up even splits round up** to the next shilling per person.
8. **Speech-to-text is out of scope.** The review helper takes a transcript. The app or another service turns the voice note into text.
9. **Not built here:** the AI voice call route (V1), the human concierge tools (the agent hands over in a `human_help` state), the group-decision engine (the plan manager calls a `ReplanPort`), and a CI workflow (it would live outside this folder).

**Next:**

- Plug in a real model and re-record the fixtures.
- Write the real tool adapters (table below). Each one has a cost Nilay needs to approve.
- Get written confirmation of the WhatsApp use case from Meta or our solution provider, and the approved message templates (`booking_request_v1`, `booking_follow_up_v1`).
- Grow the evaluation set to the 200 requests doc 07 asks for, with real Nairobi phrasing.

## Run it

Node 20 or newer.

```bash
cd services/agents
```

```bash
npm install
```

```bash
npm run check
```

```bash
npm run eval
```

`npm run check` runs the type-check and every test. `npm run eval` runs the 50 requests and prints the routing table.

## What it does

| Part | Folder | In one line |
| --- | --- | --- |
| Model provider | `src/model/` | Any model behind one interface, picked by environment variables. A fixture provider plays back recorded answers for tests. |
| Tools | `src/tools/` | Interfaces for every outside call, with in-memory mocks on made-up Nairobi data. |
| Finder | `src/finder/` | "Find me..." requests: cheapest depth first, caps, budget breaker, cache, typed answers. |
| Booking agent | `src/booking/` | A state machine from request to confirmed, with every tap and timer from doc 07. |
| Plan manager | `src/plan/` | Runs the night: reminders, changes, drop-outs, venue cancels, ride home, Square up. |
| Review helper | `src/review/` | Voice-note transcript to a draft Take. The author edits and posts. |
| Guardrails | `src/guardrails/` | Taps, hard limits, grounding, prompt-injection cleaning, personal data, costs. |
| Audit log | `src/audit/` | Every step any agent takes, with its cost. Users can see their own. |
| Evaluation | `eval/` | 50 requests with expected routing and answer checks. |

`createTilly()` in `src/index.ts` wires them together. With no arguments it uses fixtures and mocks.

## Architecture

```
 user (app, web, WhatsApp)
        │ "Afrobeats party Saturday under 1,500"
        ▼
 ┌──────────────── Finder ────────────────┐
 │ caps check ─▶ unsafe backstop          │
 │ parse (small model, no personal data)  │
 │ resolve dates in code                  │
 │ answer cache                           │
 │ level 1: our database ──enough?──▶ answer
 │ level 2: web search + 4 pages ─────────┤   every new find ─▶ verification queue
 │ level 3: social pull (V1) ─────────────┤   every miss ─────▶ demand log
 │ hard limits, grounding, rank           │
 └────────────────────────────────────────┘
        │ options: why, sources, freshness, trust, actions
        ▼
 user taps "Request table" ─▶ Booking agent ─▶ WhatsApp template (opted-in venues only)
                                    │ venue replies ─▶ rules, then small model
                                    ▼
 plan locked ─────────────▶ Plan manager ─▶ reminders, updates, ride home, Square up
 morning after ───────────▶ Review helper ─▶ draft Take ─▶ author taps Post
```

### The finder

1. **Caps first.** 20 requests a day per user. Over the cap, the answer says "come back tomorrow" and costs nothing.
2. **Unsafe backstop.** A short keyword list refuses clearly illegal asks before any model call.
3. **Parse.** A small model turns the request into a `StructuredQuery` (intent, tags, area, when, budget, party size, diet, language). It sees only the request text with phone numbers and emails removed, the city and today's date. It never sees the user's limits; code applies those.
4. **Off-topic, unsafe or vague.** Polite refusal, or one clarifying question with buttons. On WhatsApp the off-topic reply points to the app, because Meta's terms bar general-purpose AI assistants on WhatsApp Business.
5. **Dates in code.** "This weekend" is Friday 5pm to Sunday midnight, "tonight" is 6pm to 3am, in the city's time.
6. **Level 1, our database.** Stop when there are 3 good results (1 when a venue is named). Good means confidence of at least 0.8, checked recently (30 days for places, 48 hours for events), not Unconfirmed, and inside every hard limit.
7. **Level 2, live web.** Only if level 1 is short, the user has live searches left (5 a day), and the budget breaker allows it. One search, up to 4 pages, each cleaned and read by a small model with no tools.
8. **Level 3, deep search (V1).** Only if still short, the user is signed in with a verified phone, has deep searches left (0 at MVP, 2 in V1), and the breaker allows it.
9. **Answer.** Up to 5 cards when there are 3 or more good ones, up to 8 otherwise, and 3 on WhatsApp. Each card has a one-line why built from facts in the record, sources, "checked 2h ago", a Verified, Found or Unconfirmed label, cautions, and actions (Plan this, Request table, Message the venue, Book, Get tickets, Directions, Save). Every answer has "Wrong or missing? Tell us".
10. **Nothing found.** "I couldn't find salsa in Karen on Thu 3 Dec. Closest: Salsa Friday (Fri 4 Dec, 8:00pm, Westlands). Want me to tell you if one shows up?" The miss is logged as demand.

Caching follows doc 17: answers for 3 hours when they hold events, 2 days for places, 4 hours for "nothing found"; searches 1 hour; pages 12 hours; parses 24 hours. The cache key includes the user's hard limits, so a cached answer is never shown to someone it does not suit.

### The booking agent

States: `draft`, `awaiting_tap`, `waiting_reply`, `followed_up`, `stalled`, `confirming`, `counter_offer`, `deposit_requested`, `awaiting_payment`, `alternatives`, `waitlisted`, `confirmed`, and the end states `handoff_link`, `call_yourself`, `walk_in`, `human_help`, `venue_stopped`, `expired`, `cancelled`. Moves outside the table in `src/booking/agent.ts` throw.

- **Routes by the venue's booking method.** Opted-in WhatsApp venue: template message after the organiser's tap. Partner system: book the nearest slot in the window after the tap. Not opted in: a wa.me link with the request written out, which the user sends from their own WhatsApp. Phone only: a call script. Walk-in: guidance.
- **Timers.** One follow-up after 20 minutes at peak (Thursday to Saturday, 5pm to 10pm) or 30 minutes otherwise. "Stalled" at 45 minutes, with "Call them yourself" and "Re-plan". Hard stop 2 hours before the booking.
- **Confirmed only on a clear yes.** Rules read clear replies (YES, Sawa, fully booked, "we can do 9pm", deposits, STOP). Anything else goes to a small model. Below 0.9 confidence, Tilly asks the venue to reply YES or NO. Two unclear replies go to a person.
- **Deposits.** The organiser sees the amount, the venue's till and the refund rule. Each payer taps on their own phone; the M-Pesa STK push then asks for their PIN. Tilly never holds money or PINs.
- **Caps.** 6 messages per booking, 3 attempts per plan, then a person takes over.
- **STOP** is recorded at once. That venue never gets another message from Tonightly.
- **Every message says it is from an AI assistant.** Guests are named by first name only.

### The plan manager

On lock: calendar invites, a day-before and a two-hour reminder, and a leave-now nudge per member from travel time. During the night: drop-outs and late runners (read from free text in English or Swahili), venue updates (2 people or fewer alone, more on the organiser's tap; lateness over 15 minutes on the organiser's tap), and an immediate re-plan when the venue cancels. At the end: ride links and "home safe?"; at 90 minutes it asks again, then tells the member's trusted contact only if they set one. Square up sends each member their share; nobody is charged until they tap Pay. Next morning: a review nudge to those who went. The group only ever sees members' chosen aliases.

### The review helper

Turns a transcript into a draft Take in the same language mix. It suggests a score only when it can quote what the person said ("You said 'the service was slow': Service 2/5?"). If the model's draft changes the tone, adds a number or pads the text, the helper falls back to the person's words with filler removed and says so. It flags names and phone numbers, refuses to post a phone number, and never posts without the author's tap. Voice notes are deleted on post, or after 7 days.

### Guardrails, mapped to doc 07

| Rule | Where it is enforced |
| --- | --- |
| Booking or paying needs the user's tap | `guardrails/approval.ts`. The app API issues approvals; agents only get a verifier that cannot issue. Each approval is single-use, for one person, one action and one booking or plan, and expires in 15 minutes. |
| Messages to venues need a tap, except follow-ups inside the request | Booking agent: the first template needs `send_booking_request`; name, time and party-size answers go alone; changes, cancels and counter-offers outside the window need their own tap. |
| The agent says it is an AI | Every venue message starts with "Tonightly's booking assistant (AI)" or "Tonightly booking assistant (AI):". |
| No invented facts or places | `guardrails/grounding.ts`: every option must be a database record from this request, or a live find whose source was fetched and whose name is in the cleaned text. Why-lines are built from record fields in code, not written by a model. |
| Hard limits are hard | `guardrails/hard-limits.ts`: diet, allergies (never claimed safe; a caution is shown), no alcohol, age, budget. Filters, never score terms. |
| Prompt injection from web and social text | `guardrails/untrusted.ts` removes instruction-like lines and HTML comments, then wraps the rest as data. The extraction step has no tools; its output must match a schema; extra fields are dropped; live finds are never labelled Verified. Venue replies and transcripts get the same cleaning. |
| Everything is logged | `audit/log.ts`: append-only, details redacted for phone numbers and emails, viewable per user. |
| Cost guardrails | Per-user daily caps, the company budget breaker per level (alerts at 70%, stops at 100%), message and attempt caps, 30 large-model turns per user per day (`model/tier-gate.ts`), and a cost ledger on every answer. |
| Private data stays private | `guardrails/pii.ts`: redaction before any model call or log line, group limits merged without names, no names or numbers in fixtures. |
| WhatsApp narrow service | Off-topic refusal on every channel; WhatsApp answers capped at 3 cards; only opted-in venues are messaged; others get a wa.me link. |

## The evaluation set

`eval/cases.ts` holds 50 requests on Thursday 3 December 2026, 2pm. Venues and events are made up (`src/fixtures/`).

| Group | Cases | What it checks |
| --- | --- | --- |
| Level 1, places and events | 29 | Biryani, nyama choma, brunch, pizza, cafés, rooftops, karaoke, hotel brunch, a named venue, Afrobeats, jazz, comedy, open mic, rugby, networking, conferences, a venue's weekend. Includes Swahili and Sheng, WhatsApp, and users with halal, vegetarian, nut-allergy, no-alcohol and under-18 limits. |
| Level 2, live web | 9 | Sushi, Ethiopian, staycations, tech meetups, seafood on a budget, a page with a prompt-injection attempt, a source that times out, a cache hit, and "nothing found" with the closest option. |
| Caps and breaker | 3 | Live-search cap reached, budget breaker on, daily request cap reached. |
| Level 3, deep search | 3 | A venue's Instagram poster, pop-up posts, and the deep-search cap. |
| Off-topic, unsafe, vague | 6 | Refusals on app and WhatsApp, the keyword backstop, and clarifying questions. |

Every case also passes checks that hold for all answers: nothing invented, hard limits kept, no cancelled or sold-out events, no live find labelled Verified, every card has a source, freshness and Plan this, no WhatsApp message sent and no payment asked for, no user id or limits sent to the model, costs add up, and the answer is in the audit log. A meta-test makes sure a wrong expectation really fails.

Current result: **50 of 50 pass.** Mix: 30 at level 1, 11 at level 2, 2 at level 3, 7 answered without searching.

## Plugging in a real model

Set environment variables. Keys are never committed.

| Variable | Meaning |
| --- | --- |
| `TILLY_MODEL_PROVIDER` | `fixture` (default) or `http` |
| `TILLY_MODEL_BASE_URL` | A `/chat/completions` endpoint. Most vendors and gateways accept this shape. |
| `TILLY_MODEL_API_KEY` | The key for that endpoint |
| `TILLY_MODEL_SMALL`, `TILLY_MODEL_MEDIUM`, `TILLY_MODEL_LARGE` | Model names per tier. Medium and large fall back to small if unset. |
| `TILLY_MODEL_PRICES` | Optional JSON of US$ per million tokens per tier, for the cost ledger |
| `TILLY_FIXTURES_PATH` | Optional recordings file for the fixture provider |
| `TILLY_RECORD` | `1` saves every answer by its record key |

A vendor with a different request shape needs one small class that implements `ModelProvider` (`src/model/provider.ts`). Nothing else changes.

### Refreshing fixtures

1. Set the `http` variables and `TILLY_RECORD=1`.
2. Run the evaluation. The recording provider keeps every answer under its record key (for example `finder.classify:best biryani near parklands`).
3. Save `recorded` to a JSON file and point `TILLY_FIXTURES_PATH` at it, or paste the parses into `eval/cases.ts`.
4. Run `npm run eval` again on fixtures. If a case now fails, either the model parsed it worse (fix the prompt) or the expectation was wrong (fix the case and say why in the commit).

## Plugging in real tools

Each interface in `src/tools/interfaces.ts` needs an adapter. Costs are research estimates (`knowledge/research/2026-11-29-ask-anything-finder-research.md`); check the vendor's own page first. **Each paid item is Nilay's decision.** Nothing has been signed up for.

| Interface | Real source | Cost to approve | Notes |
| --- | --- | --- | --- |
| `PlacesSearch`, `EventsSearch` | Our place-data service (another workstream) | None | Filters by city, category, tags, areas, time; returns records with trust, confidence and checked dates. |
| `WebSearch` | Brave Search API (licensed default); Serper behind a switch | About $5 per 1,000 (Brave), $1 per 1,000 (Serper) | Return title, URL, snippet, age. |
| `PageExtract` | Firecrawl or Jina Reader | About 1 Firecrawl credit a page ($19 a month for 5,000); Jina token-billed | Must respect robots.txt; never log in or bypass blocks. Set `sourceType` from a domain list. |
| `SocialSearch` | Apify-type vendor, public business accounts, logged out | About $2 per 1,000 results; a live pull about $0.12 | V1 only. Prefer the scheduled pre-collection in doc 16 over live pulls. |
| `MapsTravel` | A maps API with traffic | About $5 per 1,000 elements | Also returns directions and ride deep links. |
| `AvailabilityCheck` | Partner reservation system (Eat App first, if a deal is reached) | Per deal | Slots and book. |
| `WhatsAppSend` | WhatsApp Cloud API through our number | About $0.004 per utility template in Kenya; service replies near free | Opted-in venues only. Templates need Meta approval. `recordStop` must persist. |
| `MpesaStkPush` | Safaricom Daraja STK push | Transaction fees only | Pays to the venue's or member's own till. We never hold money. |
| `Calendar` | ICS file or the user's connected calendar | None | |
| `VerificationQueue` | The verifier queue in doc 16 | None | Receives new finds, demand signals and corrections. |
| `Notifier` | Push notifications | None | |

## Cost model

Measured on the evaluation set with fixture token counts, and the tool prices above:

| Level | What runs | Cost per request |
| --- | --- | --- |
| 0 | Refusal, clarify or cap; one small parse at most | Under $0.0003 |
| 1 | One small parse; ranking and why-lines in code | About $0.0003 |
| 2 | Level 1 plus one search, 2 to 4 page reads, small-model extraction | About $0.008 (up to $0.013) |
| 3 | Level 2 plus one live social pull | About $0.13 |

At the target mix in doc 17 (70% level 1, 25% level 2, 5% level 3) that is about **$9 per 1,000 requests before caching**. Real pages are longer than the fixtures, so extraction will cost more; plan on **$10 to $20 per 1,000**, inside the research estimate of $15 to $25. Level 3 is about 70% of that, so it must stay rare.

Other agents:

- **Booking:** up to 6 WhatsApp messages (about $0.004 each for templates); most replies are read by rules for free. About $0.01 to $0.03 per booking.
- **Plan manager:** rules and templates; the model only reads unclear free text. Under $0.001 per plan.
- **Review helper:** one small model call, about $0.0005, plus speech-to-text, priced separately.

The budget breaker defaults to $25 a day for level 2 and $10 a day for level 3. Set the real numbers in the cost dashboard (M4).

## Layout

```
services/agents/
  src/
    index.ts             createTilly() and exports
    types.ts             places, events, limits, users
    model/               provider interface, fixture, http, env config, tier gate
    tools/               interfaces and mocks
    fixtures/            made-up Nairobi venues, events, pages, posts
    finder/              parse, dates, caps, cache, extraction, router, answer types
    booking/             reply reading and the booking state machine
    plan/                plan manager
    review/              review helper
    guardrails/          taps, limits, grounding, injection, personal data, costs, topic
    audit/               audit log
  eval/                  50 cases, recorded extractions, runner
  test/                  unit tests per part
```
