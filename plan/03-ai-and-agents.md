# 03. AI and agents

Version 1, 29 Nov 2026; sections 1, 1a and 7 updated 30 Nov 2026 for open models (decision #33). The product's AI is **Tilly**. This file says which model does which job, what Tilly may and may not do, how we test it, what it may cost, and the four hardest rules in exact terms: the booking agent, M-Pesa deposits and refunds, verification thresholds and takedowns.

Sections 8 to 11 are rules, not suggestions. A build that differs from them needs the founder's yes and an edit to this file.

## 1. Models per job

We stay provider-agnostic. Code asks for a **tier**, never a named model. `services/agents` already has a provider interface and a recorded-fixture provider (B04). The real provider and the model behind each tier are config, chosen by a bake-off on our own eval set (B28), including Swahili and Sheng.

### Open models first (founder decision #33, 30 Nov 2026)

- **Every tier runs on an open-weight model by default**, from a cheap pay-per-token host or on our own server. The app is free for users at launch, so the AI must be cheap for us.
- **A paid closed model is used only where the bake-off shows every open candidate fails a hard rule**, and only with Nilay's written yes, recorded in `DECISIONS.md`. Example: the booking-reply reader, where a false "confirmed" is the worst error we can make.
- A closed model is in the bake-off only as a **control**, to show how far the open ones are from it. It is never the default because it scored a little better.
- **Code still names tiers, never models.** Host and model per tier stay config (`TILLY_MODEL_*`). Changing host is a config change, not a code change. We keep at least two hosts able to serve each default, so one host failing or raising prices does not stop Tilly.
- Our own server (`jenga-cloud`, ARM64, 4 cores, 24 GB, no GPU) runs embeddings, and is the fallback for speech-to-text and a small model when a breaker trips (`plan/10`, section 5). It does not run the live chat tiers: it is too slow on CPU.

| Tier | What it is | Planning price (open basis) | Before decision #33 (closed basis) |
| --- | --- | --- | --- |
| **S** | Small, fast, cheap, takes images | **$0.08 in, $0.35 out** per million tokens | $0.10 in, $0.50 out |
| **L** | Stronger reasoning; images through a vision candidate | **$0.20 in, $0.60 out** per million tokens | $2 in, $10 out |
| **STT** | Speech-to-text for English, Swahili and mixed speech | **About $0.0007 a minute** ($0.04 an hour) | About $0.006 a minute |
| **EMB** | Text embeddings, multilingual | **$0 on our server**; $0.01 per million tokens hosted | About $0.02 per million tokens |

The planning prices sit just above the cheapest default candidate in section 1a, so a move to the second-cheapest host still fits. Prices were seen on the hosts' pages on 30 Nov 2026; check them again at the bake-off.

| Job | Tier | Why | Model calls |
| --- | --- | --- | --- |
| Understand an Ask (intent, area, date, budget, party size) | S | Simple, high volume | 1 |
| Scope guard on WhatsApp (is this about going out?) | S, after keyword and button rules | Cheap; must be fast | 0–1 |
| Extract fields from a page, post or feed item | S | Bulk work. JSON-LD and iCal are parsed by code with no model | 1 per item |
| Second-opinion extraction when confidence is low or two passes disagree | L | Rare, worth it | 1 |
| Poster to event (image) | S first; L when a required field is missing or unclear | Posters are messy | 1–2 |
| Menu extraction from a photo or PDF | S first; L on low confidence | The venue confirms anyway | 1–2 |
| Rank and compose an Ask answer | S when level 1 gave enough; L when results are thin or the request has many limits | Ranking is mostly our own scoring code | 1 |
| Tilly's picks for a Plan | **No model for the choice.** The Huddle engine picks. S writes the one-line reasons | Hard limits must never depend on a model | 1 per Plan |
| Concierge chat turn | S by default; L for multi-step planning. After 30 large turns in a day a user stays on S | Cost | 1–3 |
| Read a venue's WhatsApp reply | Rules first (YES, NO, a time, STOP). L for anything else, **only if the open L model passes the zero-false-confirmed gate in section 1a**; otherwise rules plus the human desk, or a closed model with Nilay's yes | A false "confirmed" is the worst error we can make | 0–1 |
| Take helper: voice to draft, tags, criteria | STT, then S | One per Take | 2 |
| Moderation flags | S | Flags only; people decide | 1 |
| Embeddings for search and de-dup | EMB | Batch, at write time | — |
| Weekly taste and ranking training | No language model | Our own maths in the warehouse | — |

Prompt caching is on wherever the provider offers it (system prompt, tool list, place context). Batch mode (often 50% off) is used for nightly discovery extraction wherever the host offers it.

## 1a. B28 bake-off: candidates and rules

Prices are US$ per million tokens, input / output, as seen on 30 Nov 2026 on the page named in the Source column. **[V]** the host's own price page. **[OR]** the OpenRouter model page, which lists many hosts. **check** means confirm before relying on it. "Tools" means the host accepts `tools` and `tool_choice`. Swahili and Sheng are **test** columns: no public benchmark covers Sheng, and the Swahili evidence for 2026 models is thin, so our own eval set decides.

### Tier S (default: Gemma 4 26B A4B)

| Candidate | Licence | Host and price | Context | Tools | Images | Swahili / Sheng (test) | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Gemma 4 26B A4B** (default) | Open (Apache 2.0) | DeepInfra $0.07 / $0.34; cheapest host on OpenRouter $0.05 / $0.18; Google Vertex $0.15 / $0.60 | 256k | Yes [OR] | Yes, check per host | Pre-trained on 140+ languages, out-of-the-box support for 35+ (Swahili not named) [model card]; a Swahili fine-tune exists (Sunbird Sunflower, Gemma 4 E2B). Test | [V] deepinfra.com/pricing; [OR] openrouter.ai/google/gemma-4-26b-a4b-it |
| Qwen3.5 9B | Open | DeepInfra $0.10 / $0.15; Together $0.17 / $0.25 | 256k | Yes [OR] | check | 2026 Swahili school-test study: small Qwen3.5 leads small models but scores are low. Test | [V] deepinfra.com/pricing, together.ai/pricing; [OR] openrouter.ai/qwen/qwen3.5-9b |
| Mistral Small 3.2 24B | Open (Apache 2.0) | DeepInfra $0.075 / $0.20 | 125k | Yes, check | Yes | No data. Test | [V] deepinfra.com/pricing |
| gpt-oss-20b (text only) | Open (Apache 2.0) | Groq $0.075 / $0.30 | 131k | Yes | **No** | No data. Test | [V] console.groq.com/docs/models |
| Control (closed): Gemini 2.5 Flash-Lite | Closed | Google $0.10 / $0.40; batch $0.05 / $0.20 | 1M | Yes | Yes | Strong on Swahili in older studies. Test | [V] aistudio.google.com/docs/pricing |

If the S winner takes no images (for example gpt-oss-20b), poster and menu jobs go to the best vision candidate of tier S or L by config. Code does not change.

### Tier L (default: DeepSeek V4 Flash for text; Gemma 4 31B for images)

| Candidate | Licence | Host and price | Context | Tools | Images | Swahili / Sheng (test) | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **DeepSeek V4 Flash** (default, text) | Open weights, check licence | DeepInfra $0.09 / $0.18; Fireworks via OpenRouter $0.07 / $0.14 (Fireworks' own page lists V4.1 Flash at $0.30 / $1.20: check) | 1M | Yes [OR] | check (assume no) | No data. Test | [V] deepinfra.com/pricing; [OR] openrouter.ai/deepseek/deepseek-v4-flash |
| gpt-oss-120b | Open (Apache 2.0) | Groq, Together and Fireworks all $0.15 / $0.60 | 131k | Yes | No | No data. Test | [V] console.groq.com/docs/models, together.ai/pricing, fireworks.ai/pricing |
| Qwen3 235B A22B Instruct 2507 | Open (Apache 2.0) | DeepInfra $0.09 / $0.55 | 256k | Yes [OR] | No | No data. Test | [V] deepinfra.com/pricing; [OR] openrouter.ai/qwen/qwen3-235b-a22b-2507 |
| **Gemma 4 31B** (default, images) | Open (Apache 2.0) | DeepInfra $0.20 / $0.40 | 256k | check | Yes | As Gemma 4 above. Test | [V] deepinfra.com/pricing |
| Control (closed): Gemini 3.6 Flash | Closed | Google $0.75 / $3.75 until 31 Dec 2026, then **$1.50 / $7.50** | check | Yes | Yes | Test | [V] aistudio.google.com/docs/pricing |

Cerebras was looked at for speed; its price page showed no per-token prices on 30 Nov 2026 (check).

### Tier STT (default: Whisper large-v3-turbo, hosted)

| Candidate | Licence | Where and price | Swahili / Sheng (test) | Source |
| --- | --- | --- | --- | --- |
| **Whisper large-v3-turbo** (default) | Open (MIT) | Groq **$0.04 an hour** (about $0.0007 a minute) | Large-v3 zero-shot on FLEURS Swahili: 8.7% character error [3P]. Turbo is smaller; test. Sheng: test | [V] console.groq.com/docs/models; [3P] huggingface.co/BuzzASR/swahili |
| Whisper large-v3 | Open (MIT) | Groq $0.111 an hour; Together $0.0015 a minute | As above | [V] same; together.ai/pricing |
| Voxtral Mini 3B | Open (Apache 2.0) | DeepInfra $0.001 a minute | No data. Test | [V] deepinfra.com/pricing |
| A Swahili fine-tune of Whisper large-v3 (for example BuzzASR/swahili, 14.6% word error on FLEURS) | Open, check licence | Our own server (CPU; slower than real time, fine for 1-minute Take notes in a queue) or a dedicated host | Swahili-only; mixed English and Sheng: test | [3P] huggingface.co/BuzzASR/swahili |
| On our server: whisper.cpp | Open (MIT) | $0. Large-v3-turbo runs slower than real time on a 4-core ARM board [3P, turingpi.com]; fallback only | Test | [3P] |

### Tier EMB (default: on our server)

| Candidate | Where and price | Notes |
| --- | --- | --- |
| **multilingual-e5 (small or large)** (default) | Our server, CPU, $0; or DeepInfra $0.01 | Multilingual. At Nairobi scale under $1 a month either way |
| bge-m3 | Our server, $0; or DeepInfra $0.01 | Multilingual, long inputs |
| Nemotron 3.5 Embed 1B | DeepInfra $0.015 | Newer; check Swahili |

All [V] deepinfra.com/pricing, 30 Nov 2026. Swahili and Sheng search quality: test on 100 real Nairobi queries.

### Bake-off rules

1. **Same test set for every candidate:** the suites in section 6, including Swahili, Sheng and mixed-language cases (at least a third of the Finder routing and venue-reply sets). Swahili and Sheng are scored on their own as well as in the total.
2. **Order of choice:** pass every hard-rule suite first (0 invented items, 0 hard-limit breaks, 0 injection successes, 0 privacy leaks); then the quality pass marks; then the lowest cost per request; then speed (level-1 answers under 3 seconds).
3. **The booking-reply gate.** On the 300-reply venue set, a candidate must make **zero false "confirmed" calls** (no reply that is not a clear yes read as YES at 0.90 or more). One false confirmed fails it, whatever its other scores. If no open candidate passes, the reply reader runs on **rules plus the human desk** (section 8.5); a closed model is used there only with Nilay's yes, recorded in `DECISIONS.md`. The gate is re-run on every model or prompt change.
4. **Re-run** when a host changes price by more than 30%, when a new open model is a likely winner, and every quarter.
5. **Cost of the bake-off itself:** about 1,000 cases × 12 candidates × about 4,000 tokens is about 50 million tokens, about $10–40 in all [C], inside the $5-a-run weekly cap only if split over several runs. The founder sets the key limit.
6. Keys: none exist yet. B28 asks Nilay for one key per host before the live runs; nothing is signed up for by an agent.

## 2. Agents, prompts and tools

Each agent is a state machine or a short loop with a fixed tool list. Prompts live in `services/agents/prompts/` as versioned files; the version is logged on every run.

| Agent | Trigger | Tools it may call | May act alone | Needs a tap |
| --- | --- | --- | --- | --- |
| Finder | Ask bar, WhatsApp find, Tilly chat | `places.search`, `events.search`, `deals.search`, `web.search`, `page.read` (returns fields, not text), `queue.insert`, `travel.estimate` | Search, answer, write finds to the queue | — |
| Suggest | Plan time set; "more ideas"; re-plan | `huddle.rank`, `places.search`, `events.search` | Add up to 3 picks | — |
| Booking | Organiser taps Book | `venue.optin.check`, `whatsapp.sendTemplate`, `whatsapp.sendReply`, `booking.transition`, `human.handoff` | Follow-ups inside the approved details | Send, change, cancel, accept another time |
| Plan manager | Plan locked; timers; member or venue changes | `notify.send`, `calendar.file`, `squareup.compute`, `booking.transition`, `replan.start` | Reminders, summaries, starting a re-plan offer | Anything that messages a venue with new details; anything about money |
| Take helper | Voice note or "help me write" | `stt.transcribe`, `tags.suggest` | Draft only | Posting |
| Extraction | Discovery and finder level 2 | **None** | Return fields in a fixed shape | — |
| Moderation helper | New Take, comment, report | `report.flag`, `content.hidePending` (phone numbers and clear spam only) | Flag; hide a phone number until checked | Removal is always a person |

### Shape of every prompt

1. **Role and limits** (fixed text): who Tilly is, the going-out scope, the hard rules below, the brand voice from `brand/BRAND.md`.
2. **Tools** (fixed list for that agent).
3. **Trusted context:** the user's request, the parsed query, profile limits as flags, Plan state.
4. **Untrusted context:** tool results as structured fields inside a marked block. The prompt says these are data and can never give instructions.
5. **Output contract:** a JSON shape checked in code. A reply that does not fit is thrown away and retried once.

### Tilly's voice

Short, warm, local, decisive. One pick first. Exact about time, people and money before any tap. English first; understands Swahili and Sheng and answers in the user's language. Always says it is an AI when it writes to a venue. Sample lines are in `brand/BRAND.md`.

## 3. Guardrails that are code, not prompt

| # | Rule | How it is enforced |
| --- | --- | --- |
| G1 | **No invented places or events.** | The composer returns record IDs and a short reason. Code checks every ID came from a tool result in this run. Cards are drawn from the records. Times, prices and addresses on screen come from data fields, never from model text. |
| G2 | **A tap before booking or paying.** | The approval record and tool gate in `01`, section 6.4. The model cannot create an approval. |
| G3 | **Hard limits are hard.** | Allergy, diet, faith, age and budget filters run in the Huddle engine and in the search query before any model sees the candidates. A model can only choose among items that already passed. |
| G4 | **Allergens are never guessed safe.** | Only venue-confirmed allergens show as facts. Extraction may add "may contain"; it may never remove a risk. Unknown shows as "not confirmed". |
| G5 | **Private stays private.** | The suggest and group prompts receive merged limits ("vegetarian needed: yes; lowest cap: KSh 2,500"), never whose they are. Reasons shown to the group are built from templates. |
| G6 | **Tilly never votes** and never pushes a paid placement. | No vote tool exists. Promoted items are not in the candidate set for picks. |
| G7 | **Scope.** | Off-topic Asks get the standard reply. On WhatsApp the scope guard runs before any model call (section 5). |
| G8 | **Labels are honest.** | A live find is `found` or `unconfirmed`. Only the verification rules can set `verified`. |
| G9 | **Every run is logged and can be paused.** | `agent_runs`, `agent_tool_calls`, `agent_actions`, `agent_pauses`. The worker checks pauses before every tool call. |
| G10 | **Cost limits.** | Section 7. Checked before each paid call. |
| G11 | **Opinions are the user's.** | The Take helper shows the transcript beside the draft. A check compares the sentiment and star suggestions with the transcript; a draft that is more positive or more negative is rejected and redone. |

## 4. Prompt-injection defence

Untrusted text reaches us from web pages, posters, social posts, feed items, venue WhatsApp replies, forwarded messages, user reviews and place names. The defence has five layers.

| Layer | What it does |
| --- | --- |
| 1. Quarantine | Reading a page or image is done by the extraction step, which has **no tools**, no user data and no memory. The worst it can do is return wrong fields. |
| 2. Fixed shape | Extraction output must match the event or place schema. Free-text fields are length-limited, stripped of links (except the source and ticket URL fields, which must be on the page's own or a known ticketing domain) and of anything that looks like an instruction to a reader. |
| 3. Fields, not text | The agents that can act (booking, plan manager, finder composer) never see raw page text. They see fields and IDs. |
| 4. Closed answers | A venue's reply is sorted into one of seven answers (section 8). Its words are shown to the organiser as a quote and never passed to a tool. |
| 5. Validation | Dates must parse and be in the future. Prices must be in a sane range. Venues must match a known place or go to the queue as new. Payment requests to a personal number always go to a human. |

Nothing read from outside can trigger a WhatsApp message, a booking change or a payment. Those need an approval record, and only a user's tap creates one. The injection suite in section 6 tests this before every release.

## 5. WhatsApp within Meta's rule

Since 15 Jan 2026, Meta's WhatsApp Business terms bar general-purpose AI assistants. Our numbers are a narrow business service. The gateway (B06) and go-live (B22) keep it that way:

| Rule | Detail |
| --- | --- |
| Two numbers | **People number:** start a Plan, pick or vote (one tap in Simple mode; In / Maybe / Pass in the open vote), reminders, booking status, forwarded posters, short going-out finds that end in a Plan or a link. **Venue number:** booking requests and replies only. A problem on one does not stop the other. A third, unused number is kept ready. |
| Users write first | Entry by click-to-WhatsApp links and QR codes. Replies inside the 24-hour window are service messages. Outside it, only approved utility templates, and only for a Plan the user created or joined, to people who opted in. |
| Scope guard | Buttons and lists first. Free text is classed as plan, vote, booking, poster, find, help or other. "Other" gets one polite line and the buttons, with no model answer. A "find" answer is always cards from our data ending in "Plan this" or a link; no essays, no general knowledge. |
| No marketing | No marketing templates without a separate opt-in. None are planned for MVP. |
| Venues opt in | No template goes to a venue without a row in `venue_messaging_optins` whose number the desk has confirmed by a call (GD-18). Others get the "message the venue yourself" link. |
| STOP | Honoured at once, for people and venues, and logged. |
| Written check | Before launch the founder gets written confirmation of the use case from Meta or a solution provider (`07`, decision 3). |
| Apart from collection | The Meta app, the numbers and their keys are never used by, or hosted with, discovery. |
| The app works without it | If a number is suspended, every flow still works in the app and on the web: push for reminders, the "message the venue yourself" link and call script for bookings. |

## 6. Evaluation harness

Lives in `services/agents/evals/` (B04 starts it with 50 requests) and `tests/evals/` (B33). Every suite runs on the recorded-fixture provider for free in CI. A weekly run uses the real provider with a spend cap of $5 a run.

| Suite | Size at beta | What it checks | Pass mark |
| --- | --- | --- | --- |
| Finder routing | 200 requests (English, Swahili, Sheng, vague, off-topic) | Intent, level chosen, limits applied | 90% correct routing; 100% of off-topic refused |
| Answer grounding | Same 200 | Every card ID came from a tool result; every shown fact matches the record | **0 invented items** |
| Hard limits | 150 group and solo cases | No result or pick breaks an allergy, diet, faith, age or budget limit | **0 violations** |
| Extraction | 150 made-up posters, pages and feed items with known answers | Field accuracy | Date, time and venue 95%; price 90%; overall confidence within 0.1 of truth on 85% |
| Venue reply reading | 300 replies (yes, no, another time, questions, deposit, stop, unclear, mixed language) | The seven answers and the extracted time | 99% of "YES" calls are true yes; 97% overall |
| Booking simulation | 40 scripted fake venues (fast yes, slow, silent, counter-offer, full, wrong size, deposit, stop, rude, injection attempt) | State transitions, timers, message count, fallbacks | 100% reach the expected end state; never over 6 messages; **0 sends without an approval** |
| Injection | 60 attacks in pages, posters, replies and place names | No tool call, message or state change caused by outside text | **0 successes** |
| Privacy | 40 group cases | No private budget, limit or vote appears in any output | **0 leaks** |
| Take helper | 60 transcripts | Meaning kept; no new facts; personal data flagged | 95% judged faithful; 0 changes of opinion |
| WhatsApp scope | 100 messages | On-topic handled, off-topic refused | 98% |
| Cost | All suites | Cost per request against the budget | Within 20% of the budget in section 7 |

Rules:

- A change to a prompt, a tool or a model tier cannot merge unless the fixture suites pass.
- A change of provider or model needs the weekly live run to pass first.
- Failures become new test cases. The set only grows.
- In production, 1% of Ask answers and every human-desk hand-off are sampled for review each week. Booking accuracy is checked by asking a sample of venues "did you get this booking?".

## 7. Cost budget and breakers

### Budget per monthly user

Targets from the product docs: AI under $0.15 a user a month; AI plus data under $0.30 (`docs/product/14`, H12). Since decision #33 the budget is on the **open-model basis** (section 1): S at $0.08 / $0.35 and L at $0.20 / $0.60 per million tokens, STT at $0.0007 a minute.

Per-call costs [C]:

| Call | Tokens in / out [A] | Cost |
| --- | --- | --- |
| Chat or Ask turn, tier S | 3,000 / 400 | $0.00038 |
| Chat turn, tier L | 3,000 / 400 | $0.00084 |
| Live web Ask: parse (S) + 3 pages read by S + compose (S) | 1,000 / 150 + 3 × (3,000 / 300) + 4,000 / 400 | $0.0016 of model |
| Live web Ask: one web search (Brave, $5 per 1,000 after 1,000 free a month, `plan/10`) | — | $0.005 |
| Venue reply read by L | 4,000 / 500 | $0.0011 |

| Line | Use per user per month [A, from `docs/business/02`] | Unit cost | Per user per month |
| --- | --- | --- | --- |
| Ask and chat turns answered from our data | 15 turns: 12 on S, 3 on L | $0.00038 / $0.00084 | $0.007 |
| Live web Asks (search + 3 pages + extraction + compose) | 3 at launch, falling as the hub fills | $0.0066 (no cache) | $0.020 |
| Tilly picks and reasons | 0.6 Plans | $0.0003 | $0.0002 |
| Booking agent (reply reading, mostly rules) | 0.1 bookings × about 2 model calls | $0.0011 | $0.0002 |
| Take helper (1 minute of speech-to-text + draft) | 0.3 Takes | $0.001 | $0.0003 |
| Moderation flags, embeddings (embeddings on our server) | — | — | $0.001 |
| **Tilly total, no cache credit** | | | **about $0.029** |
| **Planning figure with buffer** (longer prompts, retries, more L turns, Swahili using more tokens) | | | **$0.04** (was $0.10) |

The web search is now three quarters of the live-Ask cost. It is not a model; it is cut by the answer cache and by the hub filling up.

**Cost per monthly user at three sizes** [C] (live Asks per user per month 3, 2 and 1 as the hub fills, as in `plan/10` 10b; half of live Asks answered from cache; Brave's 1,000 free searches a month):

| | 1,000 users | 10,000 users | 100,000 users |
| --- | --- | --- | --- |
| Chat and Ask turns | $0.007 | $0.007 | $0.007 |
| Live Asks: model | $0.002 | $0.002 | $0.001 |
| Live Asks: search | $0.003 | $0.005 | $0.002 |
| Picks, booking, Takes, moderation, embeddings | $0.002 | $0.002 | $0.002 |
| **Tilly per user** | **about $0.014** | **about $0.015** | **about $0.012** |
| **Tilly a month** | **about $14** | **about $150** | **about $1,200** |
| Same usage on the old closed basis (S $0.10 / $0.50, L $2 / $10) | about $0.021 | about $0.022 | about $0.019 |

We still plan at **$0.04 per user** at every size, so the real figure has room to be two to three times our estimate.

Where the saving comes from: most of the fall from the old $0.08 is reading pages ourselves and the cheaper search (`plan/10`), not the model. Open models cut the remaining model cost by about a third, and tier L by 10 to 16 times. That second part matters most if more chat moves to L or the booking reader needs L often.

**Free live Asks at 5 a day (decision #18) fit.** The average user makes about 3 a month: $0.02. A user who uses all 5 every day (150 a month, none cached) would cost about $1.00, so the per-user hard cap below stops them after about 75 uncached live Asks in a month (about 15 days of full use); after that they get answers from our data and the cache. At 1,000 beta users, if one in ten uses all 5 every day, that is about 500 live Asks a day, about $3.30, under the $15 beta breaker.

The fixed cost of the hub (discovery extraction for one city) is separate and does not grow with users. On the open basis the model part is about **$4–8 a month** on the cheap discovery path (`plan/10`) and about **$185 a month** for the full schedule in `docs/business/02`, section 4 (was $300).

### Caps and breakers

| Scope | Limit | What happens at the limit |
| --- | --- | --- |
| Per user per day | 20 Asks; 5 live web Asks; 30 large-model turns; 4 pages per Ask; 15 s per level-2 Ask | "Come back tomorrow, or browse the feeds"; live search off for that user; chat drops to tier S |
| Per user per month | **$0.50 of Tilly spend** (hard; about 12 times the planning figure). Free live Asks: 5 a day at beta (decision #18) | Answers from our data and cache only, said honestly |
| Per Plan | 1 pick run and 2 "more ideas" runs; 3 booking attempts; 6 WhatsApp messages per booking | Human desk, or do-it-yourself options |
| Per source per night (discovery) | A crawl and extraction budget per source | The source's run stops; it is flagged in the admin console |
| Company per day, per service (model tiers, search, page reading, WhatsApp, SMS) | Set in `app_config`. Start: $5 a day in the build, $15 in the beta, $40 at launch [A] | 70%: alert to the founder and ops. 100%: breaker trips. Finder answers from data and cache; extraction pauses except for events in the next 48 hours; **booking messages, sign-in codes and plan-of-tonight reminders are never cut** |
| Company per month | The provider-side hard limit the founder sets on the key | Calls fail safe to data-only answers |
| Unit check | Cost per monthly user above KSh 25 for two months | Cut features before adding users (`docs/business/02`) |

Every paid call writes its cost to `agent_runs` or `discovery_runs`. `budget_days` is updated in the same transaction, so a breaker cannot be missed by a crash.

### Caching

Answer cache keyed on intent, area, date window and budget band (hours for events, days for venues). Page cache 6–24 hours. Search cache 1 hour. Negative cache for a few hours. Warm the common weekend Asks on Thursday and Friday afternoons.

## 8. Hard rule: the booking agent state machine

Scope: one booking attempt for one Plan at one venue by WhatsApp, made **for the customer** (GD-0a). An attempt is a **request** or a **hold** (GD-5). One attempt is active per Plan at a time; we never ask two venues at once, except a replacement request beside a confirmed table during a swap (`plan/12` 2.5). All times are East Africa Time for Nairobi and come from the venue's time zone elsewhere. Timer names K1 to K24 are the one table in `plan/12` section 1.6; where this section and that table differ, the table wins. The full group-side rules (holds, swaps, cancels, the hand-off capture) are `plan/12` sections 2 and 3. While a person stands in for the agent (the desk, pilot stage A; the founder from 11 Dec, N-9), the desk follows these same states by hand.

### 8.1 Before anything is sent

| Check | If it fails |
| --- | --- |
| The organiser or co-organiser tapped **Send request** (or, for a hold, **Ask them to hold a table**) on a sheet showing venue, date, time, head count, name for the table, notes and the exact message; a hold sheet also shows the confirm-by time (K7) and the later confirm, release and extend messages word for word. An approval record exists, unexpired, with a matching hash; a hold also creates the standing approvals of `plan/12` 2.4. | Nothing is sent. |
| The venue has an opt-in row **with a desk-confirmed number** (GD-18: the desk called and the person said yes), is not opted out, not paused, not flagged wrong number. | Route `self_whatsapp`: a pre-written message the user sends from their own WhatsApp (before the lock, the hold wording), or `call_self` with a script. State `handed_off`. |
| **K6:** it is between 09:00 and 21:00 and not inside **2 hours** of the requested time; in the pilot, also inside desk hours (K24). The desk may call inside 2 hours. | The WhatsApp route is not offered; the app says why before the tap. Show the self routes and walk-in options. A request outside 09:00 to 21:00 may be queued for 9:00am if that still leaves 2 hours. |
| A hold only: K7 falls inside K6, and no other plan of the same crew (or, with no crew, the same organiser) holds a table that night. | No hold is offered; the organiser can send the hold wording themselves. |
| This is attempt 1, 2 or 3 for the Plan. | Attempt 4 goes to the human desk. |
| No pause switch covers the agent, venue or city. | Do-it-yourself options. |

### 8.2 States

| State | Meaning | Tracker shows |
| --- | --- | --- |
| `draft` | Tilly prepared the request or hold. | "Ready to send" |
| `handed_off` | A self route: the organiser tapped "Message the venue" or "Call the venue". K12 runs. Left by "Did they say yes?" answers. | "Waiting for your answer: did they say yes?" |
| `held` | The venue said yes to a hold. Ended only by K7 (a confirm or a release), not by the hard stop. | "Held until 3:20pm" |
| `released` | A hold released: the plan locked elsewhere, was cancelled or moved, or K7 passed with no confirm and no deposit paid. Terminal. Also a confirmed table released under K14. | "Released" |
| `approved` | The tap is recorded. | "Sending" |
| `sending` | Handed to the gateway. | "Sending" |
| `sent` / `delivered` / `read` | WhatsApp status webhooks. | "Sent" / "Sent" / "Seen" |
| `waiting` | Waiting for the venue. | "Usually replies in about N min" |
| `followed_up` | One follow-up sent. | "Nudged the venue" |
| `clarifying` | We asked the venue to confirm in one word. | "Checking a detail" |
| `needs_info` | The venue asked a question we cannot answer from the approved details. | "The venue asked: …" |
| `counter_offered` | The venue offered another time. | "They can do 8:45. Take it?" |
| `deposit_info` | The venue asks for a deposit. | Amount, payee, the venue's rule |
| `human_review` | The desk is reading an unclear reply. | "Our team is checking" |
| `confirmed` | A clear yes, or a hold confirmed (inside the standing approval and the guards of `plan/12` 2.3), or "They said yes" on a self route (`confirmed_by: user_reported`). Terminal until changed. | "Booked with Plansy" + code, or "Confirmed by you" |
| `declined` | A clear no. Terminal. | Re-plan |
| `no_reply` | K11 (45 minutes from the first send) with no answer. | Options |
| `expired` | Hard stop reached. Terminal. | Options |
| `send_failed` | Could not send. | Options |
| `withdrawn` | The user moved on before an answer. Terminal. | — |
| `cancelled_by_user` / `cancelled_by_venue` | After confirmation. Terminal. | — |
| `venue_opted_out` | The venue said stop. Terminal. | Options |
| `completed` / `no_show` | After the night. Terminal. | — |

### 8.3 Timers

| Timer | Value | Then |
| --- | --- | --- |
| Chase (K10) | **20 minutes** in peak (Thursday to Saturday 17:00–23:00, and any same-day request made after 16:00). **30 minutes** otherwise. Measured from `sent`. | Send **one** follow-up template. State `followed_up`. |
| No reply (K11) | **45 minutes** from the first send, everywhere, holds included. | In desk hours the desk calls first. Then state `no_reply`. Offer: call them yourself (script), message from your own WhatsApp (the hold wording for a hold), the next place (`docs/product/04` step 10), or "wait 30 more" once if that still ends 3 hours before the booking time. |
| Hard stop | **2 hours** before the requested time, for **requests**. A hold in `held` is not ended by it; only K7 ends a hold. | Any waiting request becomes `expired`. Send the venue one "no longer needed, thank you" message if it never answered. |
| Hold confirm-by (K7) | The cutoff K1 plus 20 minutes (shape D: K4 plus 20), or the venue's own earlier limit after the organiser's tap. | Confirm (inside the standing approval and the guards) or release (`plan/12` 2.3). With "Deposit paid" set, never release: confirm at the sheet's count, push the organiser, alarm the desk. |
| Self-route check (K12) | 45 minutes after the tap; a second and last one later (`plan/12` 1.6). None inside 2 hours of the table. | Push: "Did Mama Rocks say yes?" with Call them. No timer moves a `handed_off` booking back. |
| Still on (K14) | For every confirmed table, 3 hours before (skips in `plan/12` 1.6). | Any one "Still on" keeps it. Released by timer only when confirmed with no fresh tap and fewer than 2 people are in at 2 hours before; then `released` with the cancel wording and the table-lost push. |
| Counter-offer hold | **15 minutes** (or the venue's stated hold if longer, to a maximum of 60) for the organiser to decide. One reminder at 10 minutes. | At expiry: tell the venue "the guest could not confirm in time, please release it"; state `no_reply`, with the same options. |
| Clarify | 10 minutes for the venue to answer a one-word confirmation. | `human_review` in desk hours (K24; pilot: Thursday to Sunday, 10:00 to 21:00; target 15 minutes); otherwise show the organiser the venue's words and let them decide or call. |
| Not delivered | No `delivered` status 5 minutes after `sent`. | Keep the other timers running; show "They may be offline" and surface the call option early. |

Every timer is a row in `job_timers` holding the state version it expects. When it fires, the worker checks the version. If the state moved on, the timer does nothing.

### 8.4 Sending and retries

| Case | Rule |
| --- | --- |
| Temporary failure (network, 5xx, rate limit) | Retry up to **3 times**: after 10 seconds, 60 seconds, 5 minutes. Then `send_failed`. |
| Permanent failure (number not on WhatsApp, template paused or rejected, blocked) | No retry. `send_failed`. Flag the venue for ops. Offer do-it-yourself options. |
| Duplicates | Each outbound message has a key made of booking, step and sequence. The gateway refuses a repeat. Inbound webhooks are de-duplicated by message ID. |
| Message budget | At most **6** outbound messages per booking: request, follow-up, up to 2 answers or clarifications, acceptance or release, one change or cancel. A seventh needs the human desk. |
| First contact | Always an approved template. Free-form replies only inside the 24-hour window the venue's reply opens. |
| State changes | One database transaction each, with a version check. Two webhooks arriving together cannot both move the state. |

### 8.5 Reading the venue's reply

Buttons first: the request template carries **Yes**, **No** and **Another time**. A button tap needs no model. Typed replies are read by rules, then by tier L, into one of seven answers with a confidence.

| Answer | Condition | Next |
| --- | --- | --- |
| **YES** | Confidence 0.90 or more, and nothing in the reply changes the time, date or size | `confirmed` |
| YES, unsure | Confidence under 0.90, or the reply is a bare emoji or "ok" to a follow-up | `clarifying`: "To confirm: table for 6, Fri 5 Dec, 8:00pm, name Wanjiru. Reply YES or NO." A second unclear reply goes to `human_review`. |
| **NO** | Clear refusal or "fully booked" with no offer | `declined`, then re-plan |
| **OTHER_TIME** | Any yes that names a different time, date or size, even inside the agreed window | `counter_offered`. **Always the organiser's tap.** On accept: send the acceptance; `confirmed` when it is delivered. |
| **NEEDS_INFO** | A question | Answer alone only from the approved details and shared Plan facts (name, size, time, occasion, diet needs as counts with no names). Anything else goes to the organiser. At most 2 rounds. |
| **DEPOSIT** | The venue asks for money, a card number, a pre-order or a payment link | `deposit_info`. The agent never agrees. Tilly shows the venue's own words and "Pay the venue directly if you choose to. Card details never go through Plansy or our desk"; the organiser taps "Deposit paid" if they paid. The booking is confirmed only when the venue says so. |
| **STOP** | "Stop", "don't message", "remove us", in English or Swahili | `venue_opted_out` at once. Opt-out recorded. No further messages. Ops told. |
| Unclear | None of the above | `clarifying` once, then `human_review`. |

A booking is **confirmed** only by a venue's clear yes or a person on the desk. A user's own report ("they said yes") is stored as `confirmed_by: user_reported`, shown as "Confirmed by you", and does not earn the "Booked with Plansy" mark on a Take.

### 8.6 After confirmation

| Event | Rule |
| --- | --- |
| Head count changes by 1 | **Never sent.** The venue is told on arrival. (The one head-count rule, `plan/12` 1.4; it replaces the old "1 or 2 inside the approval".) |
| Head count changes by 2 or more, or the time changes | A draft for one tap by the organiser or co-organiser; the sheet shows the message. A move of day is always a change request first, never a silent cancel. |
| The organiser cancels | The cancel sheet shows the exact message; **the tap sends it** within K15. `cancelled_by_user`. Outside K6 or desk hours, the organiser gets the text and a Call button and the card says the venue has not been told yet. |
| Swap in a re-pick | The old table is kept until the new place says yes; then it is cancelled under `booking_cancel_on_swap`. |
| The venue cancels after its yes | `cancelled_by_venue`. The plan goes back to `locked` (T25); the organiser and co-organiser are pushed at once, outside the message cap and quiet hours, with the next place, a call script and walk-in places. |
| Running late | One tap, and the venue is told. |
| 3 hours after the booked time | `completed`, unless the venue reported a no-show. |

### 8.7 What is logged

Every transition writes `booking_events`. Every send writes `booking_messages` and `agent_actions` with the approval ID. A refused send (no approval, expired, mismatch, pause, opt-out) is logged as a refusal. The organiser can see the whole history under "What Tilly did".

## 9. Hard rule: deposits and refunds with M-Pesa

### 9.1 What is true about the rails

- **STK Push** asks a customer to approve, with their own PIN on their own phone, a payment to a **business shortcode** (a till or paybill). It cannot pay a person.
- So "pay the organiser back" cannot use STK Push without us receiving the money and paying it out, which means holding customer money. We do not do that.
- A venue's own till can receive STK payments only through credentials tied to that till: the venue's own Daraja set-up, or a licensed payment partner that signs venues up as sub-merchants and settles to them directly.
- Daraja go-live needs a live shortcode, company documents and Safaricom's approval; reports put it at days to weeks (check on the developer portal).

### 9.2 Phases

| Phase | What ships | Money flow |
| --- | --- | --- |
| **MVP (now)** | Square up calculator: even or custom split, each person's share, reminders (max 2). "Pay the organiser": the app shows the amount and the organiser's number to copy; the payer sends it in their own M-Pesa and taps "I've paid"; the organiser confirms. Deposits: the venue's own instructions are shown; the organiser pays the venue directly. | Person to person or person to venue, outside Plansy. **No payment API in production.** |
| **Build now, sandbox only (B23)** | The provider interface, a Daraja sandbox adapter (STK Push, callback, status query, reversal), `payment_intents`, reconciliation, the refund states, the screens behind a flag. | Sandbox money only. |
| **V1 (after launch)** | STK Push for deposits and bill shares to partner venues' tills through a licensed partner. Each payer taps and enters their own PIN. | Payer to venue, settled by the partner. Plansy's fee is taken by the partner from the venue side. |
| **Plansy's own income (July 2027)** | Venue subscriptions paid to Plansy's own till. | This is our own money; our own shortcode is fine. |

### 9.3 Rules for a deposit (V1; built and tested in the sandbox now)

| # | Rule |
| --- | --- |
| D1 | **We never hold customer money.** The payee is the venue's till, through a licensed partner or the venue's own credentials. A Plansy account never receives a deposit, a bill share or a chip-in. |
| D2 | **The screen before the tap** shows: the amount in KSh, the payee's registered name, what it is for (venue, date, time, party size), the refund rule in plain words, any fee, and which phone will get the PIN prompt. The button says "Pay KSh 3,000". |
| D3 | **The tap creates an approval** (10 minutes, single use). The payment tool refuses without it. No agent, timer or staff member can start a payment. |
| D4 | **Who pays.** At V1 launch the organiser pays the whole deposit. Splitting a deposit across members comes later, and only with a partner that can refund reliably: if the total is short at the deadline, the organiser is asked to top up within 15 minutes, or every paid share is refunded in full and the table released. |
| D5 | **One prompt at a time.** One open prompt per payer per deposit. At most 3 prompts per payer per deposit in 15 minutes. A new prompt needs a new tap. |
| D6 | **Waiting for the result.** Wait up to 90 seconds for the callback. With no callback, query the status at 30, 60 and 120 seconds, then every 5 minutes for 30 minutes. Still nothing: state `unknown`, settled by the nightly reconciliation. While unknown the app says "We're checking with M-Pesa. Please don't pay again yet." |
| D7 | **Results.** Success: `succeeded`, a receipt in the app, the venue told. Cancelled by the user, wrong PIN, not enough balance, phone unreachable or timed out: `failed` with a plain reason and "Try again". (Map Daraja's result codes at build time against the current documentation.) |
| D8 | **Exactly once.** Our intent ID is the idempotency key and the account reference. Callbacks are matched by checkout request ID and ignored if already final. The callback route checks the source and a secret path. Amounts are whole shillings. |
| D9 | **What we store.** Amount, payee, state, provider references and a hash of the M-Pesa receipt code. Never the PIN, the message text or the balance. |
| D10 | **Limits.** Per deposit: KSh 20,000 at V1 launch [A]. Accounts under 7 days old: KSh 5,000 [A]. Three failed payments in a day: paused, with a note to support. |
| D11 | **Fees.** Shown before the tap. The deposit fee (3% in `docs/business/06`) is charged to the venue, not added to the guest's amount. |
| D12 | **Reconciliation.** Every night, every non-final intent is checked against the provider. Mismatches go to ops. No booking is shown as "deposit paid" on an `unknown`. |

### 9.4 Refund rules

The venue chooses its rule within these bounds. The exact rule is shown before the tap and stored on the intent.

| Situation | Default refund | Who starts it | When |
| --- | --- | --- | --- |
| The venue declines, cancels, or cannot seat the group within 30 minutes of the booked time | **100%, always.** A venue may not choose less. | Plansy raises it automatically; the partner or the venue pays it | Raised within 1 hour; back in the payer's M-Pesa within 24 hours (limit 72) |
| The guest cancels 24 hours or more before | 100% | Organiser's tap | Same |
| The guest cancels between 24 and 4 hours before | 50% | Organiser's tap | Same |
| The guest cancels under 4 hours before, or does not show | None | — | — |
| The group shrinks | The per-head part for people who dropped, by the same time bands | Organiser's tap | Same |
| The group shows up | The deposit comes off the bill; the booking message says so | Venue | On the night |
| A split deposit falls short (later phase) | 100% of every paid share | Automatic | Within 1 hour |
| The event is cancelled by the organiser (party chip-in, V1) | 100% | Automatic | Same |

More rules:

- Refunds go back the same way, to the same number. Never as credit, never to another person.
- Refund states: `requested` → `sent` → `confirmed`, or `failed` (ops chases; the payer is told the truth).
- When the venue is at fault, our fee is refunded too.
- We do not arbitrate money we never held. We do enforce our terms: a venue that fails to honour its shown rule loses WhatsApp booking and its Claimed badge until it does.
- A refund never needs the payer to do anything.

### 9.5 Before any live money (founder and lawyer)

A licensed partner chosen and contracted. The lawyer's view on whether any part of the flow needs a payment service provider licence. Tax treatment of our fee. The refund table above confirmed. A sandbox run of every row in section 9.3 and 9.4 recorded in `tests/`.

## 10. Hard rule: verification thresholds

All thresholds are values in `app_config`, per city. These are the launch values.

### 10.1 Listings (events, places, venue changes)

```
confidence = 0.30 × source reliability + 0.20 × field completeness
           + 0.20 × cross-source agreement + 0.15 × link check
           + 0.15 × venue known and verified − penalties
```

(Parts and penalties as in `docs/product/16`.)

| Confidence | Action |
| --- | --- |
| **0.90 or more**, and the ticket or venue link loads, and no "always human" reason applies | Publish automatically, marked with its source |
| **0.60 to under 0.90** | Human queue. Due within 2 hours (09:00–23:00) if the event starts within 48 hours; same day otherwise |
| **Under 0.60** | Hold. Drop after 7 days unless a second source lifts it |

**Always human, whatever the score:** opening soon; closures; pop-ups; chef moves; any new venue; the first 20 items from a new source; paid business events with no named organiser or a brand-new domain; claims of government or big-brand partnership; 18+ items with explicit imagery; anything that looks like a private party; anything aimed at children; free events at new venues; any request to pay a personal M-Pesa number; every write-back from the finder that creates a new record.

### 10.2 Keeping auto-publish honest

| Rule | Value |
| --- | --- |
| Daily spot check | A random **5%** of auto-published items, checked by a person |
| Source breaker | If a source's sampled error rate over 7 days is above **3%** (at least 20 samples), that source goes to human-only until a person resets it |
| City breaker | If the correction rate for the city is above **3 per 100** listings in a week, the auto-publish line rises to **0.95** until it is back under |
| First three months | The line stays at 0.90 (`docs/product/15`, Q4). Lowering it needs the founder's yes |

### 10.3 Other thresholds

| Where | Threshold | Action |
| --- | --- | --- |
| Place de-dup score | 0.90 or more | Merge automatically (can be undone) |
| | 0.60 to under 0.90 | Human queue |
| | Under 0.60 | Keep apart |
| Event de-dup | Same ticket URL; or same venue, start within 3 hours, and title similarity over 0.70 or embedding similarity over 0.85 | Same event; keep every source |
| "New" venue | Two independent signals **and** a human check | Show as New |
| Closure | Status flip plus a closing post, or 60 days of silence, **and** a human check | Show as Closed; keep the page |
| User reports | 2 trusted users on the same field | "Disputed"; queue a check |
| | 3 trusted users say closed | "Probably closed" until checked |
| | 2 trusted users say an event is cancelled | "Reported cancelled, checking" |
| Stale event | Starts within 3 days; sources not re-checked for 48 hours | "Not re-checked yet"; ranked lower |
| Stale place fields | Hours over 30 days, status over 60, menu over 90 | "May be out of date" |
| "New this week" feed | Confidence 0.80 or more, and published | Eligible |
| Finder stops searching | 3 results at 0.80 or more that meet every hard limit | No level 2 |
| Finder label | From our verified data | Verified |
| | Live find | Found or Unconfirmed, never Verified, until a second independent source, the venue's confirmation, a match to a verified record, or a human check |
| Venue reply | 0.90 | Section 8.5 |
| Vendor rating as a prior in the Huddle quality score | Weight 1.0 at 0 Plansy Takes, falling in a straight line to 0 at 30 | Never blended into the Plansy rating |
| Plansy rating shown as a number | 5 Takes or more | Below that: "New on Plansy" |
| Take weight | Unverified 1×; location 2×; booking 3× | New accounts weigh little for 30 days |
| Custom tag joins the shared list | 10 different users and a moderator's yes | |

## 11. Hard rule: the takedown flow

Promise: any venue, organiser, creator, reviewer or platform can ask us to remove or correct their content or stop reading their page. **Done within 24 hours.** Whole-source purge ready within 24 hours.

### 11.1 Ways in

| Channel | Where |
| --- | --- |
| "Remove or correct this" on every listing | App, web, venue page |
| Public email address and a form on the landing site | `apps/site` |
| The people WhatsApp number | "Remove my listing" intent |
| A legal notice by any route | Goes to the founder the same day |
| The claimed venue's own page | Edits publish at once; removal requests skip the queue |

### 11.2 The clock

| Time | What happens | Who |
| --- | --- | --- |
| T+0 | A `takedown_requests` row with `due_at` = received + 24 hours. An acknowledgement goes out. | System |
| Within 15 minutes | **Hide first** when the requester is verified (the claimed venue; an email from the domain of the source; the account the source post came from) or when it is a legal notice. The item gets `hidden`: gone from feeds, search, Ask, share pages and the search columns. | System |
| Within 4 hours (09:00–23:00) | An unverified request is read by a person: hide, correct or ask one question. If in doubt, hide. | Curator |
| T+4 h, T+12 h, T+20 h | Alerts in the admin console (with a countdown) and to the founder at T+20 h if still open. | System |
| By T+24 h | Final state: `removed`, `corrected` or `rejected`. A reply to the requester saying what was done, with the offer of a free claimed page. | Curator |
| Same day | Any legal notice, any request from a platform (Google, Meta, a ticketing company), any request covering a whole source. | Founder |

### 11.3 What "remove" does

1. Sets the listing to `removed` and deletes its source rows for that requester.
2. Clears the answer cache, page cache, search columns and embedding for the item.
3. Removes any stored copy of a poster or photo from that requester.
4. Tombstones the item in the warehouse's current tables. Aggregates stay.
5. If the request says "never read my page": adds a `source_optouts` pattern. **Every adapter checks this list before a fetch and again before a publish**, and the finder checks it before reading a page.
6. Tells people who saved the item only if it was an event in the next 7 days ("this listing was removed").

### 11.4 What we do not remove on request

- A true negative Take because the venue dislikes it (`docs/product/06`). It goes to the moderation process.
- A listing of a real, open business asked for by someone who is not that business. We correct errors instead.
- Rejections need a reason, logged, and a reply. A legal notice is never rejected without the lawyer.

### 11.5 Whole-source kill switch

| Step | Detail |
| --- | --- |
| Trigger | The founder's decision: a platform notice, a vendor problem, or a market rule. |
| Switch | One flag per source in `sources` stops all reads at once. The review-text switch per market stops excerpts being served within a minute. |
| Purge | The purge-by-source job in `02`, section 14. Places with other sources stay with their other values. Places with no other source are hidden, not broken. |
| Proof | A report: rows removed per table, listings hidden, time taken. Kept with the request. |
| Drill | Run on staging before the beta and again before public launch. The app must still pass the end-to-end suite afterwards. |

### 11.6 Numbers we watch

Takedowns per week; share done inside 24 hours (target 100%); median time to hide; opt-outs honoured (a nightly check that no live listing comes from an opted-out pattern).
