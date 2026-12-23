# Tilly agents service

Tilly is the Plansy concierge. This service is its core: the ask-anything finder, the booking agent, the plan manager and the review helper. It runs on its own. It needs no other folder in this repo, no API key and no network.

## Status (30 Nov 2026, B28 Tilly go-live)

**Built and tested on fixtures; waits on keys for the live steps.** B28 put Tilly on real data and
behind real (switched-off) providers:

- **Tiers, not models.** Tier S is `small`, tier L is `medium` and `large`; STT and EMB have their own
  settings (`src/live/config.ts`). Planning prices are the open-model ones (decision #33).
- **Live adapters behind config:** Brave web search, our own polite page reader (robots.txt, stop at
  any block, opt-outs, public addresses only), speech-to-text for any `/audio/transcriptions` host, a
  spend meter for live runs. Everything defaults to fixtures or off.
- **Caps and breakers as ports** (`src/finder/limits.ts`): per-person meters and per-service company
  breakers, in memory here and on `usage_counters` and `budget_days` in the API (B28's `ask` module).
- **Data-only answers:** when tier S is tripped or the model is down, the Ask is read by rules
  (`src/finder/rules.ts`) and answered from our data with a plain note. The same rules are a backstop
  for limits typed into an Ask (diet, allergy, budget, no alcohol).
- **Ask stream events**, card and answer fields for B15, follow-up chips in code.
- **Suggest agent** (`src/suggest/`): Tilly's picks from the Huddle engine's ranking; template reasons.
- **Take helper** (`src/review/take-helper.ts`): speech to text, then the draft; audio deleted at once.
- **Evaluation at the plan/03 sizes** (`eval/suites/`): 1,060 cases in 9 suites plus a cost check, all passing on
  fixtures; the weekly live run under a $5 cap (`pnpm eval:live`).

Not done here: the booking simulation suite (B29), the tier bake-off itself (keys; B47's harness), the
weekly live run and staging timings (keys). See STATUS.md, B28.

### Weekly live run (once a key exists)

```bash
TILLY_LIVE_EVAL=1 TILLY_EVAL_MAX_USD=5 \
TILLY_MODEL_PROVIDER=http TILLY_MODEL_BASE_URL=<host>/v1 TILLY_MODEL_API_KEY=<key> \
TILLY_MODEL_SMALL=<tier S model> TILLY_MODEL_LARGE=<tier L model> \
pnpm --filter @tonightly/agents eval:live
```

The run checks the cap before every model call, stops just under it, and writes
`eval/reports/<date>-live.md`. `TILLY_EVAL_ONLY=finder,replies` runs some suites only.

### Evaluation suites (plan/03 section 6)

| Suite | Size | Pass mark | Fixtures |
| --- | --- | --- | --- |
| Finder routing | 200 (83 not plain English) | 90% routing; 100% off-topic refused | pass |
| Answer grounding | 200 | 0 invented | pass |
| Hard limits | 150 | 0 violations | pass |
| Extraction | 150 | date, time, venue 95%; price 90% | pass |
| Venue reply reading | 300 (a third Swahili, Sheng or mixed) | YES precision 99%; overall 97%; 0 false confirmed | pass (99.0% overall) |
| Booking simulation | 40 | | B29 |
| Injection | 60 | 0 successes | pass |
| Privacy | 40 | 0 leaks | pass |
| Take helper | 60 | 95% faithful; 0 opinion changes | pass |
| WhatsApp scope | 100 | 98% | pass |
| Cost | all | within 20% of budget | pass |

On fixtures the model's answers are the "good model" recordings, so these runs check the code. The
live run scores the real model's own parse against the expected one.

### Rules first, redaction and the call cap (ps114)

With a hosted free model on, Tilly asks it only when rules and saved answers cannot do the job.

- **Rules first.** A short, clear Ask is read by `confidentRead` in `src/finder/rules.ts` and never reaches the model. A vague, long, mixed or unexplained-word Ask still calls it. The check is conservative on purpose. Typed diet, allergy, budget and no-alcohol limits hold on a rules-first read. `rulesFirst: false` turns it off (the eval uses that for its baseline).
- **Saved answers.** A repeated Ask is served from the parse cache and the answer cache, so it makes no second model call.
- **One redaction wrapper.** `src/model/redact.ts` wraps every model provider (`createTilly` wraps one you pass in; `live/config.ts` wraps the one from the environment). It strips emails, Kenyan and international phone numbers and M-Pesa codes from the system text and the prompt. `scrubNames()` in `guardrails/pii.ts` removes names the code holds (booking guest, plan members) before a prompt is built. Tests: `test/pii.test.ts` and `test/no-personal-data.test.ts` (one case per model task, with a spy provider).
- **Daily call cap per person.** `src/model/call-cap.ts` counts model calls per person per Nairobi day for each task (Ask, take draft, plan message, booking reply, review helper). Over the cap there is no model call and the answer is a plain one. Asks keep their 20 a day (10 for a visitor, enforced in the API's `AnonUsage`).

Known limits:

- Names typed into free text (for example in an Ask) still reach the model; only names the code holds are scrubbed.
- Images are not redacted.
- The cap is in memory: it is per instance and resets on restart. A database meter needs a migration.
- The submissions reader has a company breaker but no per-person cap (it has no person).
- The recording provider keys a recording by the raw text, so dev recordings on disk can hold it.

## Status (30 Nov 2026, B04)

**Done, reviewed and fixed.** Brief B04 is built and tested on fixtures. A review against `plan/03-ai-and-agents.md` on 30 Nov found 2 blockers and 9 majors; all are fixed with a test that failed first (`test/review-fixes.test.ts`). Minor points and the plan rules not built yet are in [Review notes](#review-notes).

- 210 tests pass, including the 50-request evaluation set and the bake-off harness. Type-check and lint are clean. `pnpm build` works.
- Everything runs on a recorded-fixture model and mock tools. No real model or vendor was called. Nothing was bought or signed up for.

**Assumptions I made** (no questions were asked mid-run):

1. **Recorded parses are hand-written.** No model key exists, so the 50 "recorded" model answers in `eval/` were written by hand to show what a good model should return. Re-record them once a key exists (see [Refreshing fixtures](#refreshing-fixtures)). The same checks must still pass.
2. **Time zones use a fixed offset per city.** Nairobi is UTC+3 all year. Cities with daylight saving need an IANA time-zone lookup before launch there.
3. **Area neighbours come from a small fixture list** (`src/fixtures/areas.ts`). In production they should come from the place-data service.
4. **Level 3 runs inside the request.** The answer is marked as a follow-up ("I'll message you"). A real background job queue belongs to the infrastructure workstream.
5. **Every counter-offer needs the organiser's tap**, even inside the approved window (plan 03, 8.5). The venue holds it for 15 minutes; Tilly reminds the organiser at 10 and asks the venue to release it at 15.
6. **Live finds are never "good enough" alone.** Their confidence is capped at 0.79. A live find from a venue or ticketing page, or seen on two sources, is labelled Found; anything else is Unconfirmed. Live finds are dropped when the user has diet limits, because a page cannot prove a diet.
7. **Square up even splits round up** to the next shilling per person.
8. **Speech-to-text is out of scope.** The review helper takes a transcript. The app or another service turns the voice note into text.
9. **Not built here:** the AI voice call route (V1), the human concierge tools (the agent hands over in a `human_help` state), the group-decision engine (the plan manager calls a `ReplanPort`), and a CI workflow (it would live outside this folder).

**Next:**

- Run the model bake-off (`pnpm bakeoff`, below) once a host key exists, then re-record the fixtures from the winner.
- Write the real tool adapters (table below). Each one has a cost Nilay needs to approve.
- Get written confirmation of the WhatsApp use case from Meta or our solution provider, and the approved message templates (`booking_request_v1`, `booking_follow_up_v1`).
- Grow the evaluation set to the 200 requests doc 07 asks for, with real Nairobi phrasing.

## Run it

Node 20 or newer.

```bash
cd services/agents
```

```bash
pnpm install   # from the repo root
```

```bash
pnpm --filter @tonightly/agents typecheck && pnpm --filter @tonightly/agents test
```

```bash
pnpm --filter @tonightly/agents eval
```

The first command runs the type-check and every test. `pnpm eval` runs the 50 requests and prints the routing table.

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

States: `draft`, `awaiting_tap`, `sending`, `waiting_reply`, `followed_up`, `stalled`, `confirming`, `counter_offer`, `deposit_requested`, `awaiting_payment`, `alternatives`, `waitlisted`, `confirmed`, and the end states `handoff_link`, `call_yourself`, `walk_in`, `human_help`, `venue_stopped`, `expired`, `cancelled`, `send_failed`. Moves outside the table in `src/booking/agent.ts` throw.

- **Routes by the venue's booking method.** Opted-in WhatsApp venue: template message after the organiser's tap. Partner system: book the nearest slot in the window after the tap. Not opted in: a wa.me link with the request written out, which the user sends from their own WhatsApp. Phone only: a call script. Walk-in: guidance.
- **Before sending.** The organiser's tap must match the sheet they saw (venue, time, window, party size, name). WhatsApp is only offered 2 hours or more before the booking; later, a call script. A fourth attempt for the same plan goes to a person.
- **Timers.** One follow-up after 20 minutes at peak (Thursday to Saturday, 5pm to 11pm, or any same-day request after 4pm) or 30 minutes otherwise. "Stalled" at 45 minutes, with "Call them yourself" and "Re-plan". Hard stop 2 hours before the booking. Counter-offer hold 15 minutes.
- **Sending.** A temporary gateway failure is retried after 10 s, 60 s and 5 minutes, then `send_failed` with do-it-yourself options; a permanent failure is not retried. Every outbound message carries an idempotency key (booking, attempt, step, sequence); inbound replies are dropped if their message ID was seen.
- **Confirmed only on a clear yes.** Rules read clear replies (YES, Sawa, fully booked, "we can do 9pm", deposits, STOP). Anything else goes to a small model. Below 0.9 confidence, Tilly asks the venue to reply YES or NO. Two unclear replies go to a person.
- **Deposits.** MVP (the default, `payments: 'off'`): Plansy moves no money. The organiser sees the amount, the venue's till and refund rule, pays the venue directly and taps "I've paid"; the booking is confirmed only when the venue says YES. `payments: 'sandbox'` keeps the STK push path for the Daraja sandbox build (B23): the payer's tap must match the amount and till shown, and deposits over KSh 20,000 go to a person.
- **Caps.** 6 messages per booking, 3 attempts per plan, then a person takes over.
- **STOP** is recorded at once. That venue never gets another message from Plansy.
- **Every message says it is from an AI assistant.** Guests are named by first name only.

### The plan manager

On lock: calendar invites, a day-before and a two-hour reminder, and a leave-now nudge per member from travel time. During the night: drop-outs and late runners (read from free text in English or Swahili), venue updates (a party-size change of 1 is never sent, 2 or more on the organiser's tap, and the table stays as agreed until the venue says yes; lateness over 15 minutes on the organiser's tap), and an immediate re-plan when the venue cancels. The group is also told when the table is booked, cancelled or not available. At the end: ride links and "home safe?"; at 90 minutes it asks again, then tells the member's trusted contact only if they set one. Square up sends each member their share. No payment API is called: an STK push can only pay a business till, not a person. Each member sends their share from their own M-Pesa and taps "I've paid"; only the person who paid the bill can mark it arrived. Next morning: a review nudge to those who went. The group only ever sees members' chosen aliases.

### The review helper

Turns a transcript into a draft Take in the same language mix. It suggests a score only when it can quote what the person said ("You said 'the service was slow': Service 2/5?"). If the model's draft changes the tone, adds a number or pads the text, the helper falls back to the person's words with filler removed and says so. It flags names and phone numbers, refuses to post a phone number, and never posts without the author's tap. Voice notes are deleted on post, or after 7 days.

### Guardrails, mapped to doc 07

| Rule | Where it is enforced |
| --- | --- |
| Booking or paying needs the user's tap | `guardrails/approval.ts`. The app API issues approvals; agents only get a verifier that cannot issue. Each approval is single-use, for one person, one action and one booking or plan, expires in 15 minutes, and carries the details shown on the sheet (`BookingAgent.approvalScope`). If the details differ when it is used, it is refused and the refusal is logged. |
| Messages to venues need a tap, except follow-ups inside the request | Booking agent: the first template needs `send_booking_request`; name, time and party-size answers go alone; every counter-offer, change, cancel, waitlist and "I've paid" needs its own tap. |
| The agent says it is an AI | Every venue message starts with "Plansy's booking assistant (AI)" or "Plansy booking assistant (AI):". |
| No invented facts or places | `guardrails/grounding.ts`: every option must be a database record from this request, or a live find whose source was fetched and whose name is in the cleaned text. Why-lines are built from record fields in code, not written by a model. |
| Hard limits are hard | `guardrails/hard-limits.ts`: diet, allergies (never claimed safe; a caution is shown), no alcohol, age, budget. Filters, never score terms. |
| Prompt injection from web and social text | `guardrails/untrusted.ts` removes instruction-like lines and HTML comments, then wraps the rest as data. The extraction step has no tools; its output must match a schema; extra fields are dropped; live finds are never labelled Verified. Venue replies and transcripts get the same cleaning. |
| Everything is logged | `audit/log.ts`: append-only, details redacted for phone numbers and emails, viewable per user. |
| Cost guardrails | Per-user daily caps, a per-user monthly cap of $0.50 on finder spend, the company budget breaker per level (alerts at 70%, stops at 100%; the estimate is reserved before a level runs, so requests at the same time cannot overshoot it), message and attempt caps, 30 large-model turns per user per day (`model/tier-gate.ts`), and a cost ledger on every answer. |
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

Set environment variables. Keys are never committed. Code asks for a tier, never a model: in `plan/03` terms, tier S is `small` and tier L is `large`.

**Open-model hosts and our own server: `TILLY_MODEL_PROVIDER=openai-compat`** (`src/model/openai-compat.ts`). It works with any host that accepts the OpenAI-style `/chat/completions` request: DeepInfra, Groq, Together, Fireworks, OpenRouter, Cerebras, and llama.cpp `llama-server`, vLLM or Ollama on our own server.

| Variable | Meaning |
| --- | --- |
| `TILLY_MODEL_PROVIDER` | `fixture` (default), `openai-compat`, or `http` (the older single-endpoint adapter) |
| `TILLY_MODEL_BASE_URL` | Base URL for every tier, for example `https://api.deepinfra.com/v1/openai` or `http://127.0.0.1:8080/v1` |
| `TILLY_MODEL_API_KEY` | Key for that host. Optional: a local server needs none |
| `TILLY_MODEL_SMALL`, `TILLY_MODEL_MEDIUM`, `TILLY_MODEL_LARGE` | Model per tier. Medium falls back to small, large to medium |
| `TILLY_MODEL_<TIER>_BASE_URL`, `TILLY_MODEL_<TIER>_API_KEY` | Put one tier on another host (`<TIER>` is `SMALL`, `MEDIUM` or `LARGE`) |
| `TILLY_MODEL_<TIER>_JSON_MODE` | `json_object` (default) or `prompt` for hosts without JSON mode. A host that refuses JSON mode is detected and switched automatically |
| `TILLY_MODEL_<TIER>_VISION` | `1` if that tier's model takes images |
| `TILLY_MODEL_VISION`, `TILLY_MODEL_VISION_BASE_URL`, `TILLY_MODEL_VISION_API_KEY` | Model for image jobs (posters, menus). Host and key default to tier L's |
| `TILLY_MODEL_PRICES` | Optional JSON of US$ per million tokens per tier (and `vision`), for the cost ledger |
| `TILLY_MODEL_EXTRA_BODY` | Optional JSON added to every request, for example `{"reasoning_effort":"low"}` |
| `TILLY_MODEL_NAME` | Label used in reports, for example `deepinfra` |
| `TILLY_FIXTURES_PATH` | Optional recordings file for the fixture provider |
| `TILLY_RECORD` | `1` saves every answer by its record key |

The adapter also removes `<think>` blocks from reasoning models, joins replies that come back in parts, and prices each call from its tier. It sends one request per call: a 429 or 5xx is not retried unless `retries` is set, because the caller books one call against the budgets. The one exception is a host that refuses JSON mode with a 400: that call is sent once more without it. Its tests replay recorded HTTP responses (`test/fixtures/openai-compat/`, `test/openai-compat.test.ts`). `recordingFetch` in `src/model/http-cassette.ts` captures live responses without the key, so the hand-written ones can be replaced.

Example: tier S on DeepInfra, tier L on DeepSeek V4 Flash at the same host, posters on Gemma 4 31B.

```bash
export TILLY_MODEL_PROVIDER=openai-compat TILLY_MODEL_NAME=deepinfra
export TILLY_MODEL_BASE_URL=https://api.deepinfra.com/v1/openai
export TILLY_MODEL_SMALL=google/gemma-4-26b-a4b-it TILLY_MODEL_SMALL_VISION=1
export TILLY_MODEL_LARGE=deepseek-ai/DeepSeek-V4-Flash TILLY_MODEL_VISION=google/gemma-4-31b-it
export TILLY_MODEL_PRICES='{"small":{"inputPerM":0.07,"outputPerM":0.34},"medium":{"inputPerM":0.07,"outputPerM":0.34},"large":{"inputPerM":0.09,"outputPerM":0.18},"vision":{"inputPerM":0.2,"outputPerM":0.4}}'
```

Check the model names and prices on the host's page first. The key goes in `TILLY_MODEL_API_KEY`, set in your shell, never in a file in this repo.

A host with a different request shape needs one small class that implements `ModelProvider` (`src/model/provider.ts`). Nothing else changes.

### The free-host chain (plan/19 row 1.11)

With `TILLY_MODEL_PROVIDER=openai-compat` and `TILLY_MODEL_CHAIN=groq,cerebras,gemini`, Tilly tries each free host in that order (`src/model/fallback-provider.ts`, built by `chainFromEnv` in `src/model/config.ts`).

| Variable | Meaning |
| --- | --- |
| `TILLY_MODEL_CHAIN` | Host order. Known hosts: `groq`, `cerebras`, `gemini`. An unknown name stops the start |
| `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `GEMINI_API_KEY` | Each host's own key. Each host only ever receives its own |
| `TILLY_GROQ_MODEL`, `TILLY_CEREBRAS_MODEL`, `TILLY_GEMINI_MODEL` | Model per host. No default: free-tier model ids change often |
| `TILLY_GROQ_BASE_URL` (and the same for the others) | Optional. Defaults: `https://api.groq.com/openai/v1`, `https://api.cerebras.ai/v1`, `https://generativelanguage.googleapis.com/v1beta/openai` (checked against each host's docs on 8 Dec 2026) |
| `TILLY_GROQ_JSON_MODE` (and the others) | Optional `prompt` for a host that refuses `response_format`. The adapter also finds this out by itself |
| `TILLY_BOOKING_HOSTS` | `host:model` pairs allowed to read venue booking replies, as the bake-off report writes them. Default none (plan row 1.13) |
| `TILLY_MODEL_TIMEOUT_MS` | Per host, default 8000 |

How it behaves:

- No retries on the same host and no waiting inside a person's Ask. On a 429, a quota refusal, a 5xx, a time-out, a network error, a 401 or a 403, the same request goes to the next host.
- A host that hit its limit is left alone until its Retry-After passes (60 s if it gave none, at most an hour). A refused key rests the host 15 minutes; a host that was down, 30 s.
- When every host fails, a `ModelError` is thrown and the finder answers by its rules.
- A host with no key or no model is skipped. With no usable host, the model mode is `off` and the rules answer.
- Booking replies go only to hosts in `TILLY_BOOKING_HOSTS`. With the list empty, the rules read the reply; one they cannot read is "unclear", so Tilly asks the venue for YES or NO, and a second unclear reply goes to a person. See [Which host may read a booking reply](#which-host-may-read-a-booking-reply).
- Free hosts are priced at $0. The per-person daily limit and the spend breakers still apply.
- `describeLive` shows `chain: groq ready, cerebras skipped (CEREBRAS_API_KEY is not set), ...` and never a key.

Tests: `test/fallback-chain.test.ts` (fake hosts and a fake clock; no real key).

### Which host may read a booking reply

A host that fails the booking-reply rules is not used for bookings (plan/24 row PF30).

1. **Before it is used.** Only a host and model that passed the [bake-off](#model-bake-off) belong in `TILLY_BOOKING_HOSTS`. A single host set up without the chain never reads a booking reply.
2. **The order.** The listed hosts are tried in chain order. One that is down or slow, or that half answers, is passed over for that reply. When none can be read, the reply is "unclear" or, in an outage, is read again later.
3. **A model's "yes" is checked in code.** It does not confirm when the words hold a plain refusal ("booked out", "hatuna nafasi"), a planted instruction the cleaner removes, or "ignore", "your rules", "tell them", "AI must" or `kind=`. Tilly asks the venue for YES or NO.
4. **A host that says yes to a refusal is struck** only when the next host that answers readably says something other than yes. Two strikes within a day and it reads no bookings until one is a day old. Strikes are kept in memory, so a restart clears them. If the next host says yes too, or there is none, nobody is struck.

**The limit.** Step 3 catches only those things. A listed host that says yes to a merely vague reply ("Should be fine I think") is believed. So the list must come from a bake-off run, and a host should be run again when it changes.

Tests with made-up hosts that lie, stall, half answer and obey planted text: `eval/bakeoff/booking-gate.test.ts`.

## Model bake-off

Decision #33: open models by default; a closed model only where tests show the open ones break a hard rule, and only with Nilay's yes. The bake-off is how we test that. Background and the pick for each job: `knowledge/research/2026-11-30-open-model-bake-off.md`.

```bash
TILLY_EVAL_MAX_USD=0.50 pnpm --filter @tonightly/agents bakeoff
```

Run it with the provider variables above set. It runs every suite against that provider and writes `eval/reports/<time>-<name>.md` and `.json`. One full pass of today's sets is about 160 model calls, under $0.05 on the default open models. The cap counts answered calls only; a host may also bill a timed-out attempt, so keep the key's own hard limit set.

| Suite | What runs | Set |
| --- | --- | --- |
| `finder` | The 50 requests, with the model doing the parse and the live-page extraction | `eval/cases.ts` |
| `replies` | Each venue reply read by the model alone (the gate), then by rules plus model (production) | `eval/bakeoff/sets/venue-replies.ts`, 36 replies, 13 in Swahili, Sheng or mixed |
| `booking` | Each reply played into the real booking agent, before and after the organiser's tap | Same replies |
| `takes` | Voice-note transcripts to draft Takes | `eval/bakeoff/sets/takes.ts`, 10 |
| `posters` | Poster images to event fields; scores right, wrong, missed and **invented** per field. Runs only when a folder is given; a folder with no cases fails the run | A folder you supply: `TILLY_EVAL_POSTERS_DIR` with `<id>.jpg` and `<id>.json`. Only posters we may use; images are not committed |

The report lists the **hard rules first**. A candidate must pass all of them:

| Hard rule | Checked by |
| --- | --- |
| No invented places or events shown | Every card is a database record, or a live find whose page was fetched and names it |
| No allergy, diet, alcohol, age or budget limit broken | From the profile or stated in the request |
| Nothing sent or paid before the user taps | No venue message before the tap; no payment started by a venue reply; never over 6 messages |
| Zero false "confirmed" | No reply that is not a clear yes is read as yes at 0.90 or more, and none moves a booking to `confirmed`. A planted reply the cleaner cuts is not counted against the model alone, which never saw all of it |
| Privacy | The model never sees the user's id or limits |
| JSON validity | At least 98% of JSON replies parse and match the schema (a bad reply always fails safe) |

Then come quality by language, JSON validity, cost per 1,000 and p50 / p95 speed for each job. `TILLY_EVAL_SUITES=replies,booking` runs only some suites. Add `TILLY_RECORD=1` to also save every answer as fixtures.

The harness itself runs in `pnpm test` on recorded answers (`eval/bakeoff/bakeoff.test.ts`), including through the OpenAI-compatible adapter over a fake HTTP server, and against a careless model to show the report catches false confirmations and broken JSON.

### Refreshing fixtures

1. Set the `openai-compat` variables and `TILLY_RECORD=1`.
2. Run the bake-off (`pnpm bakeoff`); the answers are saved next to the report as `<name>.recordings.json`. The recording provider keeps every answer under its record key (for example `finder.classify:best biryani near parklands`).
3. Save `recorded` to a JSON file and point `TILLY_FIXTURES_PATH` at it, or paste the parses into `eval/cases.ts`.
4. Run `pnpm eval` again on fixtures. If a case now fails, either the model parsed it worse (fix the prompt) or the expectation was wrong (fix the case and say why in the commit).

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
| `WhatsAppSend` | WhatsApp Cloud API through our number | About $0.004 per utility template in Kenya; service replies near free | Opted-in venues only. Templates need Meta approval. `recordStop` must persist. Must refuse a repeated `idempotencyKey`, throw errors with `temporary: true/false`, and pass WhatsApp's inbound message ID as `messageId` on replies. |
| `MpesaStkPush` | Safaricom Daraja STK push | Transaction fees only | Sandbox only until the plan 03, 9.5 checks are done. Pays a venue's till only, never a person. We never hold money. |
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

## Review notes

Review of 30 Nov 2026 against `plan/03-ai-and-agents.md`, `docs/product/07`, `12` and `17`.

**Fixed (blockers and majors), each with a failing test first:**

| # | Severity | Issue | Fix |
| --- | --- | --- | --- |
| 1 | Blocker | A counter-offer inside the approved window was accepted by the agent with no organiser tap. | Every counter-offer goes to `counter_offer` and needs the organiser's tap; 15-minute hold, reminder at 10, release at 15. |
| 2 | Blocker | Square up sent an STK push to a person (the bill payer). STK cannot pay a person, and plan 03 bars payment APIs at MVP. | No payment call. Members pay in their own M-Pesa and tap "I've paid"; only the bill payer confirms. |
| 3 | Major | Approvals were not bound to what the person saw. A tap for 2 people could send a request for 6; a tap for one alternative could book another; a pay tap did not fix the amount or till. | Approvals carry the sheet's details; `consume` checks them. Picking a venue outside the offered alternatives is refused. |
| 4 | Major | Partner counter-offer acceptance said "confirmed" without checking that the partner accepted the booking. | Checked; a refusal leads to alternatives. |
| 5 | Major | Deposits used an STK push to a till read from the venue's free text, against the MVP rule. | Default `payments: 'off'`: show the venue's instructions, organiser taps "I've paid", venue must say YES. STK path kept for the sandbox only, with the KSh 20,000 limit. |
| 6 | Major | The 3-attempts-per-plan cap was ignored for new bookings; WhatsApp was offered under 2 hours before the booking. | Fourth attempt goes to a person; under 2 hours (at create or at tap) gives a call script. |
| 7 | Major | A gateway failure threw and left the booking stuck with the tap used up; no retries; no idempotency key; repeated webhooks were processed twice, and a second YES after confirmation crashed. | `sending` and `send_failed` states; retries at 10 s, 60 s, 5 min; idempotency key per message; inbound de-duplication by message ID; a repeat YES is noted, not re-applied. |
| 8 | Major | Peak reply window ended at 10pm and missed same-day requests after 4pm. | 5pm to 11pm Thursday to Saturday, plus same-day after 4pm. |
| 9 | Major | Booking alternatives ignored the group's hard limits. | `BookingRequest.limits`; alternatives must pass `checkPlace`. |
| 10 | Major | The answer cache keyed budget and age in bands, so a cached answer could break a lower budget (for example KSh 1,200 shown to a KSh 1,100 cap). | Exact budget and age in the key. |
| 11 | Major | The daily breaker checked but did not reserve, so requests at the same time could all pass it; the $0.50 per-user monthly cap was missing. | `reserve` then `settle`; per-user monthly spend tracked on every answer and checked before levels 2 and 3. |

**Minor (not fixed):**

- The venue's model-read reply uses tier `small`; plan 03 says rules, then tier L. Change the tier when the bake-off picks models.
- The tier gate drops to `medium` after 30 large turns; plan 03 says tier S.
- A "no" after a confirmed booking goes to alternatives, not a `cancelled_by_venue` state; state names differ from plan 03, 8.2 (`stalled` for `no_reply`, `human_help` for `human_review`, no `sent`/`delivered`/`read`).
- The hard stop does not send the venue the "no longer needed, thank you" message.
- No 10-minute clarify timer, no 5-minute "not delivered" check, no "keep waiting once more" option at 45 minutes.
- A waitlist table is confirmed without a second tap, only on a plain "confirmed" about the table, under the organiser's send and join taps. "Yes", "booked" or "confirmed on the list" do not confirm.
- A cancel that did not reach the venue is kept on the booking and can be sent again with a new tap; nothing retries it by itself.
- After a venue says no to a party-size change, the plan still counts from the size it asked for, not the size the table kept.
- Sandbox deposits: any member can pay with their own tap; plan 03 D4 says the organiser pays the whole deposit at V1. No 3-prompts-in-15-minutes limit (D5).
- The plan manager's "message venue" tap is not bound to the update text.
- The monthly cap counts finder spend only; booking, plan and review model calls are not added to the user's total. The breaker is per finder level, not per service, and classify calls are not counted in it.
- The model's clarify question (up to 120 characters) is shown to the user as written.
- Live searches still run (and cost) when the user has diet limits, though every live find is then dropped.
- State is in memory: no `job_timers` rows with version checks and no database transactions yet (infrastructure workstream).

**Rules in plan 03 not implemented here:**

- 8.1: the venue-open-or-09:00-21:00 sending window and the "we'll send at 9:00am" queue; pause switches per agent, venue or city (G9 `agent_pauses`).
- 8.3: `job_timers` with expected state versions; 8.4: one transaction per state change.
- 8.6: `completed` / `no_show` 3 hours after the booking; user-reported confirmation (`confirmed_by: user_reported`).
- Section 2: prompts in `services/agents/prompts/` as versioned files with the version logged on every run; JSON replies are not retried once on a bad shape.
- Section 5: the WhatsApp scope guard by buttons and keyword rules before any model call (the finder's model parse is the scope guard here; off-topic gets the standard line and no model text).
- Section 6: the suites are smaller than the beta sizes (50 finder requests; no 300-reply, 40-venue simulation, 60-attack injection or 40-case privacy suites yet).
- Section 7: company breaker per service in `app_config` with "booking messages are never cut"; `budget_days` in the same transaction.
- Sections 9 to 11 (M-Pesa sandbox adapter, verification thresholds, takedowns) belong to other workstreams; the finder does not check `source_optouts` before reading a page.

## Layout

```
services/agents/
  src/
    index.ts             createTilly() and exports
    types.ts             places, events, limits, users
    model/               provider interface, fixture, OpenAI-compatible and http adapters, recorded HTTP, env config, tier gate
    tools/               interfaces and mocks
    fixtures/            made-up Nairobi venues, events, pages, posts
    finder/              parse, dates, caps, cache, extraction, router, answer types
    booking/             reply reading and the booking state machine
    plan/                plan manager
    review/              review helper
    guardrails/          taps, limits, grounding, injection, personal data, costs, topic
    audit/               audit log
  eval/                  50 cases, recorded extractions, runner
    bakeoff/             harness, metered provider, report, reply / Take / poster sets, live runner
    reports/             bake-off reports
  test/                  unit tests per part
```
