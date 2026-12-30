# ask (B28: Tilly go-live)

The Ask bar, Tilly chat, voice Asks, the Take helper and Tilly's picks for a Plan, on top of
`services/agents`. People get answers from our own places and events first, then the live web, inside
per-person caps and company budget breakers (plan/03 section 7).

## Routes

| Route | Who | What |
| --- | --- | --- |
| `POST /ask` | anyone | The answer as a stream of newline-delimited JSON events: `run` → `heard` (voice) → `understood` → `searching` (ours) → `options` (1) → `searching` (web) → `options` (2) → `answer`, or `error`. Body `AskBody` in `contract.ts`. |
| `GET /ask/quota` | anyone | `{ asksLeft, asksPerDay, liveLeft, livePerDay }` |
| `POST /ask/:runId/feedback` | members | "Wrong or missing? Tell us." Missing becomes a demand signal (parsed intent only); wrong goes to the verification queue. 10 an hour. |
| `POST /ask/voice-uploads` | members | A one-time upload link for a voice note (M4A or PCM WAV, 60 s and 2 MB at most; 30 a day), bucket `voice-notes`. Every link is written in `ask_voice_uploads`; `sweepVoiceNotes` deletes every path again once its link has expired (3 hours). |
| `POST /ask/take-drafts` | members | The Take helper: notes or a voice note to a draft Take. Never posts (posting is B30's). 10 a day. |
| `POST /plans/:planId/tilly-picks` | Plan members | Up to 3 picks that fit the whole group, as pitches by Tilly, through the engine's pitch rules (pool of 12, at most 3 of Tilly's active). Once, then 2 "More ideas", which first retire Tilly's picks nobody said In to. A Plan in `gathering` moves to `voting`, as with any pitch. |

The answer is B04's `FinderAnswer` with `runId` (= `requestId`) and these additions B15 asked for:
`category`, `subtitle`, `venueName` on each card; `searched`, `leftOut`, `followUps` on the answer.
`savedNeeds` on a `no_results` answer: the asker's own saved food needs, sent only when they are why nothing
is left, and only to that person (never for a Plan or on WhatsApp). The screens show "Change your food needs".
`toCheck` on a `no_results` answer: places that meet every limit of the Ask but a diet they do not list,
each with a caution. They are never mixed into `closest` or `options`, which only hold what fits.
Costs and run details are not sent. Follow-up chips ("Cheaper", "Tomorrow instead", "Anywhere in
town", "This weekend instead") are sent back as `text` with `followUpOf`; they are applied in code, with
no model call.

## Who gets what

| | Asks a day | Live web Asks a day | Voice |
| --- | --- | --- | --- |
| Member | 20 | 5 (founder decision #18), within $0.50 of Tilly a month | 20 notes |
| Web guest in a Plan | 20 | 0 | no |
| Signed-out visitor | 10 per device (200 per IP as a backstop; 10 per IP with no device id) | 0 | no |

## Money rules

- **Per person:** `usage_counters` (meters `asks`, `live_asks`, `deep_asks`, `voice_seconds`), counted
  in one statement (`private.b28_usage_take`). The $0.50 month is hard: every paid step books its
  estimate first (`private.b28_month_reserve`, one person at a time) and swaps it for the real cost
  after (`b28_month_settle`), even when the step fails.
- **Voice:** the note's real length is read from the file (the M4A sample table, or the WAV header)
  before any host is paid; other formats, and anything over 61 s, are refused. That length is booked.
- **Takedowns:** every answer is checked again just before it is sent (cached answers too): places
  must still be live and open, events live, and live finds must not come from a source in
  `sources` (off or paused), `source_optouts` or `discovery_optouts`.
- **Company:** `budget_days`, one row per service per Nairobi day: `tier_s`, `tier_l`, `stt`, `search`,
  `pages`, `social`. Before any paid step the estimate is booked for every service it uses, all or none
  (`private.b28_budget_reserve`, into `reserved_micro_usd`); afterwards it is swapped for the real cost
  on the same day (`b28_budget_settle`). Caps come from `app_config`: `budget.company_day_usd` for
  `budget.stage` (build $5, beta $15, launch $40) per service, or `tilly.service_day_usd` per service.
  State and alerts follow settled spend only: 70% logs a warning alert once (`alert_70_at`); when
  settled spend leaves no room for the next step the service trips for the day and the 100% alert is
  logged once (`alert_100_at`).
- **Tripped:** tier S tripped means the Ask is read by rules and answered from our data, with a plain
  note; search or pages tripped means no live web. Ops can trip a service by hand:
  `select private.b28_budget_force(current_date, 'tier_s', true);` (release with `false`).
- **Every run** is a row in `agent_runs` (cost, tiers, tokens, level, parsed intent, outcome) and, for
  members, the redacted words in `ask_texts` (kept 90 days).

## Set-up (no keys yet)

Everything defaults to off or fixtures: with no model key every Ask is read by rules and answered from
our data; web search and the page reader stay off. Settings (`services/agents/src/live/config.ts`):

| Setting | Values |
| --- | --- |
| `TILLY_MODEL_PROVIDER`, `TILLY_MODEL_BASE_URL`, `TILLY_MODEL_API_KEY`, `TILLY_MODEL_SMALL` (tier S), `TILLY_MODEL_LARGE` (tier L), `TILLY_MODEL_PRICES` | any `/chat/completions` host (open-weight models, decision #33) |
| `TILLY_STT_PROVIDER=compat`, `TILLY_STT_BASE_URL`, `TILLY_STT_API_KEY`, `TILLY_STT_MODEL`, `TILLY_STT_PRICE_PER_MIN`, `TILLY_STT_MIN_SECONDS` | any `/audio/transcriptions` host |
| `TILLY_SEARCH_PROVIDER=brave`, `TILLY_BRAVE_API_KEY` | Brave Search API |
| `TILLY_READER=own`, `TILLY_READER_USER_AGENT`, `TILLY_READER_OPT_OUT` | our polite page reader |
| `EMBEDDINGS_URL`, `EMBEDDINGS_API_KEY`, `EMBEDDINGS_MODEL` | tier EMB, B25's embedder |
| `TILLY_FIXTURE_WEB=1` | tests and local runs only: made-up web pages |

## A person's own no

After a recorded no to Tilly (`ai_assistant`) a question and a Take draft are refused as at a pause, before the words
are read or a voice note is listened to, and the waiting note is deleted (`said-no.ts`). Only a recorded no refuses: no
answer goes through, but by rules only. Words reach the model, the web search or speech to text only after a saved yes;
with no answer, and signed out, nothing goes to an outside provider and a voice note is refused. The error line then carries `code: "consent_needed"`, so a newer app asks again; older ones show
the message. If the record cannot be read, a signed-in person's words wait too.

## Pause switches

Staff can pause an agent, a city or everything (console, Agents). `src/lib/agent-pause.ts` asks the database
each time, before the work starts: `finder` stops Ask, `suggest` stops Tilly's picks, `take_helper` stops Take
drafts, `extraction` stops reading submissions and web pages. People read "off for now", never the reason, and
nothing is counted against their day.

## Mounting (B09)

`src/app.ts` needs one line: `mountAsk(app, deps)` from `./modules/ask`. The submission reader for B31:
`setSubmissionReader(new TillySubmissionReader(deps))` at API and worker start-up.

## Tests

On the module's own database `tonightly_b28` (never the shared one):

```bash
cd apps/api && npx vitest run --config src/modules/ask/vitest.config.ts
```

31 tests: stream order and run logging, the web step and its breaker spend, follow-up chips, caps
(daily, live, monthly, two at once), the breaker demo (tier S tripped, search tripped, 70% then cap, no
model key), visitors, voice, feedback, Take drafts, Tilly picks.
