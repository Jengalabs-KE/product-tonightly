# Open-model bake-off: which model for which job, and the cheapest way to run it

30 Nov 2026. Tracker row B47 (founder decision #33: open-weight models by default; a paid closed model only where tests show the open ones break a hard rule, and only with Nilay's yes).

This note builds on `plan/03` section 1a, which lists the candidates and prices from 30 Nov. It adds a pick for each job, the cheapest ways to run each one, and the cost per 1,000 tasks. It also explains how to run the bake-off now that the harness exists (`services/agents`, `pnpm bakeoff`).

**How sure the numbers are.** The host price pages could not be opened from this session; the network blocked them. Prices come from `plan/03` section 1a (read on the hosts' pages earlier on 30 Nov) and from search-result snippets today. Each one is marked:

- **[P3]** `plan/03` section 1a, host page, 30 Nov 2026.
- **[S]** search-result snippet today. Confirms or updates [P3], but the page itself was not read.
- **[A]** our own estimate.
- **[C]** worked out from the numbers above.

Check each price on the host's page before relying on it. No model was called and nothing was bought or signed up for.

## The answer in short

| Job | Pick (open) | Runner-up | Run it on | Cost per 1,000 tasks [C] |
| --- | --- | --- | --- | --- |
| Event and place extraction to JSON (page, caption, feed item) | **Gemma 4 26B A4B** (tier S) | Mistral Small 3.2 24B, Qwen3.5 9B | Hosted pay-per-token; batch mode where the host has one. Second opinion on DeepSeek V4 Flash (tier L) | **$0.31** a page; $0.09 a caption |
| Poster reading (image) | **Gemma 4 26B A4B** first; **Gemma 4 31B** when a field is missing or unclear | Qwen3.5 9B, Mistral Small 3.2 (both take images) | Hosted | **$0.18** a poster first pass; $0.42 on 31B |
| Tilly finder: routing (parse an Ask) | **Gemma 4 26B A4B** | gpt-oss-20b on Groq (text only, very fast), Qwen3.5 9B | Hosted | **$0.12** |
| Tilly finder: answers and chat | **Gemma 4 26B A4B**; **DeepSeek V4 Flash** for thin results and multi-step plans | gpt-oss-120b, Qwen3 235B A22B | Hosted | **$0.35** (S), $0.34 (L) |
| Booking-message parsing (venue replies) | **Rules first.** Model only if it passes the zero-false-confirmed gate: try **DeepSeek V4 Flash** and **Gemma 4 26B A4B** | gpt-oss-120b | Hosted. Never the CPU box: replies need an answer in seconds | **$0.06** (about 500 tokens in, 60 out) |
| Take drafting (voice note to draft) | **Whisper large-v3-turbo** for speech, then **Gemma 4 26B A4B** | Voxtral Mini (speech); Qwen3.5 9B | Hosted (Groq for speech) | **$0.80** (speech $0.67 + draft $0.13) |
| Fallback when the budget breaker trips | **Gemma 4 E4B** or **Qwen3.5 4B** at 4-bit | Ministral 3 3B or 8B | Our ARM64 server, llama.cpp, no GPU | $0 cash; about 1–2 minutes a page |

Defaults match `plan/03` section 1a. The bake-off decides; this table is the starting order.

**Money is not the constraint.** Every job costs well under $1 per 1,000 tasks on open models. The choice turns on the hard rules, on Swahili and Sheng, and on staying up. That is why the harness puts the hard rules first.

## 1. The models (2026)

| Family | 2026 models that matter to us | Licence | Images | Notes |
| --- | --- | --- | --- | --- |
| **Gemma 4** (Google) | E2B, E4B (edge), 26B A4B (MoE, about 3.8B active), 31B (dense) | Apache 2.0 | Yes | Pre-trained on 140+ languages, 35+ supported out of the box; Swahili not named [S: ai.google.dev/gemma/docs/core/model_card_4; blog.google Gemma 4 post] |
| **Qwen3.5** (Alibaba) | Small dense models 0.8B, 2B, 4B, 9B (released 2 Mar 2026), plus larger MoE (35B A3B) | Apache 2.0 | Yes, natively | Claims 201 languages (one source, check) [S: artificialanalysis.ai/articles/qwen3-5-small-models] |
| **Mistral** | Ministral 3 (Dec 2025: 3B, 8B, 14B, all with image understanding); Small 3.2 24B; Small 4 (16 Mar 2026, about 119B MoE, text and images) | Apache 2.0 | Yes | Small 4 is far too big for our CPU box [S: mistral.ai/news/mistral-3, mistral.ai/news/mistral-small-4] |
| **DeepSeek** | V4 Flash (284B total, 13B active, text only); V4.1 Flash (about Sept 2026, takes images, active size unclear) | MIT | V4 no; V4.1 yes (check) | Very cheap for its strength [S: docs.vultr.com/models/deepseek-v4/deepseek-v4-flash; deepinfra.com/blog/deepseek-v4-1-flash-pricing-guide] |
| **gpt-oss** (OpenAI open weights) | 20b, 120b | Apache 2.0 | No | Text only. Fast on Groq [P3] |
| **Llama 4** (Meta) | Scout, Maverick (Apr 2025). Nothing newer found | Llama community licence: 700M monthly-user limit; EU limits on the multimodal models | Yes | Not Apache. Only worth testing if it wins on Swahili [S: techcrunch.com, 5 Apr 2025] |

**Swahili and Sheng.** Public evidence is thin and mostly favours closed models. Artificial Analysis' Swahili index lists only closed models in its top five [S: artificialanalysis.ai/models/multilingual/swahili]. The Uhura benchmark found closed models ahead of open ones, and every model did better in English [S: arxiv.org/abs/2412.00948]. A 2026 pilot found small open models (3B and smaller) **answered in English 14% to 68% of the time when asked in Swahili** [S: neurips.cc/virtual/2026/162776]. No public test covers Sheng. So:

- Our own eval sets decide. A third of the finder and venue-reply sets are Swahili, Sheng or mixed, and the harness reports each language on its own line.
- Take drafting must keep the writer's language. The helper already falls back to the person's own words when a draft changes them. Watch the "draft kept" rate by language.

## 2. Ways to run them

### 2a. Hosted open-model APIs (the default)

All of these accept the OpenAI-style `/chat/completions` request, so one adapter covers them. Change hosts by changing `TILLY_MODEL_BASE_URL`.

| Host | Base URL | Notes |
| --- | --- | --- |
| DeepInfra | `https://api.deepinfra.com/v1/openai` | Cheapest for Gemma 4 and DeepSeek V4 Flash [P3, S] |
| Groq | `https://api.groq.com/openai/v1` | Fastest; gpt-oss and Whisper. Structured outputs have limits (all fields required, no streaming with it) [S: requesty.ai blog] |
| Together | `https://api.together.ai/v1` (older docs: `api.together.xyz/v1`) | Qwen, gpt-oss [P3] |
| Fireworks | `https://api.fireworks.ai/inference/v1` | gpt-oss, DeepSeek [P3] |
| OpenRouter | `https://openrouter.ai/api/v1` | One key for many hosts; can send a request only to hosts that support JSON schema [S: openrouter.ai/docs/guides/features/structured-outputs]. Adds its own margin on some routes |
| Cerebras | `https://api.cerebras.ai/v1` | Fast; no per-token prices seen on 30 Nov [P3] |

Base URLs come from secondary sources [S: inworld.ai, deepwiki.com]; check each one in the host's docs.

**Prices used** (US$ per million tokens, input / output):

| Model | Host | Price | Status |
| --- | --- | --- | --- |
| Gemma 4 26B A4B | DeepInfra | $0.07 / $0.34 | [P3], confirmed [S: deepinfra.com/blog/gemma-4-pricing-benchmarks-cost-scenarios; computeprices.com, checked 16 Nov 2026] |
| Gemma 4 26B A4B | OpenRouter, cheapest route | $0.011 / $0.034 shown on the model page; another tracker shows $0.06 / $0.33 | [S], **unclear**: probably one promotional or cached route. Do not plan on it. [P3] said $0.05 / $0.18 |
| Gemma 4 31B | DeepInfra | $0.20 / $0.40 | [P3] |
| Qwen3.5 9B | DeepInfra; Together | $0.10 / $0.15; $0.17 / $0.25 | [P3] |
| Mistral Small 3.2 24B | DeepInfra | $0.075 / $0.20 | [P3] |
| gpt-oss-20b | Groq | $0.075 / $0.30 | [P3] |
| gpt-oss-120b | Groq, Together, Fireworks | $0.15 / $0.60 | [P3] |
| DeepSeek V4 Flash | DeepInfra | $0.09 / $0.18 (cached input $0.018) | [P3], confirmed [S: requesty.ai] |
| DeepSeek V4.1 Flash (images) | DeepInfra | $0.20 / $0.60 (flex $0.16 / $0.48) | [S], check |
| Qwen3 235B A22B 2507 | DeepInfra | $0.09 / $0.55 | [P3] |
| Control (closed): Gemini 2.5 Flash-Lite | Google | $0.10 / $0.40 | [P3] |
| Whisper large-v3-turbo | Groq | $0.04 an hour of audio | [P3] |

### 2b. Serverless GPUs (pay per second, run the model ourselves)

| Service | GPU price | Source |
| --- | --- | --- |
| Modal | L4 about $0.80 an hour; A10 $1.10; L40S $1.95; A100 40 GB $2.10; A100 80 GB $2.50; H100 $3.95 (billed per second) | [S: modal.com/pricing and third-party copies; date not shown] |
| RunPod serverless | Figures disagree between pages: for example L4 about $0.00019 a second ($0.68 an hour) flex; A100 80 GB $0.0013 a second | [S], check docs.runpod.io/serverless/pricing |
| Replicate | Not checked | — |

**What 1,000 page extractions would cost on an L4** [A]: Gemma 4 26B A4B at 4-bit fits in the L4's 24 GB. With vLLM batching, 1,000 pages (about 3.3 million tokens in, 0.3 million out) might take 20 to 40 minutes, so **about $0.30 to $0.55**, plus cold starts of 1 to 3 minutes each. That is no cheaper than DeepInfra's $0.31, and it means looking after images, model files and scaling.

**Verdict:** not worth it at Nairobi volumes. Keep it as an option if hosts raise prices by a lot, or for a model no host serves (for example a Swahili fine-tune).

### 2c. Our ARM64 server (`jenga-cloud`: 4 cores, 24 GB, no GPU)

No benchmark exists for exactly this box with these models. The closest:

- Same box shape (Oracle A1, 4 cores, 24 GB), Qwen2.5 3B at 4-bit: about **10.6 tokens a second** writing the answer on stock llama.cpp. About 13.4 with Ampere's build and 15.5 with Ampere's own 4-bit format [S: quartoblog-52a.pages.dev; community.amperecomputing.com]. Prompt reading speed was not given.
- Qwen3 30B A3B (an MoE like Gemma 4 26B A4B) at 4-bit on an 8-thread ARM board: about 27 tokens a second reading the prompt and 17 writing [S: forum.radxa.com]. Our 4 cores will be slower.

**Our estimate** [A]: a 4B-active MoE or a 4B dense model at 4-bit reads a prompt at roughly 30 to 80 tokens a second and writes at 5 to 10. One page (3,000 in, 300 out) then takes **about 1 to 2 minutes**, and 1,000 pages take **about 17 to 33 hours** of the whole server.

- Cash cost: $0. The real cost is the server's time, which the agent sessions and the discovery pipeline also need.
- Memory: Gemma 4 26B A4B at 4-bit needs about 15 to 16 GB. That fits, but leaves little room. Gemma 4 E4B, Qwen3.5 4B or Ministral 3 3B need 3 to 5 GB.
- Not for anything a user waits on: Asks, chat, venue replies.

**Verdict** (same as `plan/10` section 5): embeddings yes; a small model only as the breaker fallback for the non-urgent extraction backlog. Run `llama-bench` on the box before trusting any of these numbers.

## 3. Cost per 1,000 tasks, per job [C]

Token sizes per task: from `plan/03` section 7 and `plan/10` section 10, except venue replies. Their real prompt is about 500 tokens in and 60 out; `plan/03` budgets 4,000 / 500, which is very safe.

| Job (tokens in / out) | Gemma 4 26B A4B | Mistral Small 3.2 | Qwen3.5 9B | gpt-oss-20b | DeepSeek V4 Flash | Gemma 4 31B | gpt-oss-120b | Closed control (Flash-Lite) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Page extraction (3,000 / 300) | $0.31 | $0.29 | $0.35 | $0.32 | $0.32 | $0.72 | $0.63 | $0.42 |
| Caption extraction (600 / 150) | $0.09 | $0.08 | $0.08 | $0.09 | $0.08 | $0.18 | $0.18 | $0.12 |
| Poster, image (about 1,800 / 150) | $0.18 | $0.17 | $0.20 | no images | no images (V4.1: $0.45) | $0.42 | no images | $0.24 |
| Finder parse (1,000 / 150) | $0.12 | $0.11 | $0.12 | $0.12 | $0.12 | $0.26 | $0.24 | $0.16 |
| Answer or chat turn (3,000 / 400) | $0.35 | $0.31 | $0.36 | $0.35 | $0.34 | $0.76 | $0.69 | $0.46 |
| Venue reply (500 / 60) | $0.06 | $0.05 | $0.06 | $0.06 | $0.06 | $0.12 | $0.11 | $0.07 |
| Take draft (600 / 250), plus 1 minute of speech at $0.67 per 1,000 | $0.80 | $0.77 | $0.77 | $0.79 | $0.77 | $0.89 | $0.91 | $0.83 |

Formula: (tokens in × input price + tokens out × output price) ÷ 1,000, in dollars per 1,000 tasks.

- **Batch mode** (often 50% off) and **cached input** (DeepSeek: 80% off repeated system prompts) lower the nightly extraction further.
- **On the CPU box** every row is $0 cash, but about 1 to 2 minutes a task.
- **On a serverless L4** [A]: about the same as hosted for bulk extraction; worse for one-off calls because of cold starts.

**Monthly view at the `plan/10` full run** (15,000 pages, 12,000 captions, 2,000 posters) on Gemma 4 26B A4B [C]: 15 × $0.31 + 12 × $0.09 + 2 × $0.18, which is **about $6 a month**, or about $3 in batch. That agrees with plan/10's $5–10.

## 4. Recommendation per job

1. **Event and place extraction to JSON.** Gemma 4 26B A4B on a hosted API, batch mode at night. Code reads JSON-LD and iCal first, so the model sees only what rules could not read. Low confidence, or two passes that disagree, go to DeepSeek V4 Flash. Keep Mistral Small 3.2 as the second host and model. Pass marks (`plan/03` section 6): date, time and venue 95%; price 90%.
2. **Poster reading.** Gemma 4 26B A4B first; Gemma 4 31B when a required field is missing. Test Qwen3.5 9B and Mistral Small 3.2 as well: both take images and cost about the same. The harness has a poster suite. It needs a folder of posters we may use (made up, or forwarded with consent) with the true fields; images are not committed. Watch the **invented** column: a poster reader that fills in a date the poster does not show is worse than one that leaves it blank.
3. **Tilly finder routing and answers.** Gemma 4 26B A4B for the parse and for most answers. DeepSeek V4 Flash when level 1 is thin or the request has many limits. gpt-oss-20b on Groq is the speed option for the parse if level-1 answers miss 3 seconds, but it takes no images.
   - **Finding from the harness:** limits typed into the request ("vegan", "nut allergy", "under 1,500") reach the finder only through the model's parse. A model that drops one shows results that break it. Profile limits are enforced in code and are safe. Suggest a small follow-up: a code keyword check for allergy, diet and budget words in the request, as a backstop to the parse, like the existing unsafe-words backstop.
4. **Booking-message parsing.** Rules first: most replies are clear. The model reads only the rest, and only if it passes the **zero-false-confirmed gate** (`plan/03` section 1a rule 3) on the 300-reply set. Run the gate on DeepSeek V4 Flash and Gemma 4 26B A4B. Cost is trivial ($0.06 per 1,000), so pick the safest model, not the cheapest. If no open model passes: rules plus the human desk. A closed model is used only with Nilay's yes. The harness checks this twice: on the model alone, and in the real booking agent (a false yes must never reach `confirmed`).
5. **Take drafting.** Whisper large-v3-turbo on Groq for speech ($0.04 an hour), then Gemma 4 26B A4B for the draft. Pass mark: 95% of drafts kept, 0 changes of opinion. Watch Swahili and Sheng closely: small models often answer in English.
6. **Our CPU server.** Embeddings (multilingual-e5 or bge-m3), and Gemma 4 E4B or Qwen3.5 4B as the fallback for the nightly backlog when the breaker trips. Not for live Asks or venue replies.

**Keys** (Nilay creates them; nothing is signed up for here): one DeepInfra key covers every default (Gemma 4 26B A4B, Gemma 4 31B, DeepSeek V4 Flash, Qwen3.5 9B, Mistral Small 3.2). A Groq key adds Whisper and gpt-oss. Same $30 December limit as in `plan/08`.

## 5. How to run the bake-off (once a key exists)

The harness lives in `services/agents/eval/bakeoff/`. The agents README section "Model bake-off" has the exact commands. In short:

1. Point the tiers at a host: `TILLY_MODEL_PROVIDER=openai-compat`, `TILLY_MODEL_BASE_URL`, `TILLY_MODEL_API_KEY`, `TILLY_MODEL_SMALL`, `TILLY_MODEL_LARGE`, optionally `TILLY_MODEL_VISION` and `TILLY_MODEL_PRICES`.
2. Set a spend cap: `TILLY_EVAL_MAX_USD=0.50`. One full pass of today's sets is about 160 model calls, **under $0.05** on the defaults.
3. Run `pnpm --filter @tonightly/agents bakeoff`. The report lands in `services/agents/eval/reports/`. It shows each hard rule first (pass or fail with examples), then quality by language, JSON validity, cost per 1,000 and speed for each job.
4. Repeat per candidate. Choose by the bake-off rules in `plan/03` section 1a: hard rules, then quality, then cost, then speed.
5. With `TILLY_RECORD=1` the run also saves every answer, so the hand-written fixtures can be replaced with real ones.

**What the sets hold today:** finder 50 requests; venue replies 36 (13 Swahili, Sheng or mixed; 5 injection attempts); Takes 10; posters (a folder you supply). The beta sizes in `plan/03` section 6 are 200, 300, 60 and 150. Grow the sets before trusting a close result.

## Sources

Host pages could not be opened from this session; [S] means a search-result snippet.

- Gemma 4 model card and launch: ai.google.dev/gemma/docs/core/model_card_4; blog.google/innovation-and-ai/technology/developers-tools/gemma-4/
- Gemma 4 prices: deepinfra.com/blog/gemma-4-pricing-benchmarks-cost-scenarios; computeprices.com/providers/deep-infra/models/gemma-4-26b-a4b-it; openrouter.ai/google/gemma-4-26b-a4b-it; llmreference.com/model/gemma-4-26b-a4b-it/openrouter
- Qwen3.5 small models: artificialanalysis.ai/articles/qwen3-5-small-models; rits.shanghai.nyu.edu/ai/qwen-3-5-small-models-9b-parameters-that-beat-120b/
- Mistral: mistral.ai/news/mistral-3; mistral.ai/news/mistral-small-4/
- DeepSeek V4 and V4.1 Flash: docs.vultr.com/models/deepseek-v4/deepseek-v4-flash; requesty.ai/models-new/deepinfra/deepseek-v4-flash-0424; deepinfra.com/blog/deepseek-v4-1-flash-pricing-guide
- Llama 4: techcrunch.com/2025/04/05/meta-releases-llama-4-a-new-crop-of-flagship-ai-models
- OpenAI-compatible endpoints: inworld.ai/resources/openai-compatible-inference-apis; openrouter.ai/docs/guides/features/structured-outputs; requesty.ai/blog/structured-outputs-across-llm-providers-the-compatibility-mess
- Serverless GPUs: modal.com/pricing; docs.runpod.io/serverless/pricing; blog.runpod.io/runpod-serverless-pricing-update
- CPU inference: quartoblog-52a.pages.dev/blog/tech/benchmark local llm; community.amperecomputing.com/t/new-quantization-methods-for-llama-cpp/3064; community.amperecomputing.com/t/qwen3-5-35b-a3b-benchmarks-on-ampereone/3336; forum.radxa.com/t/llama-cpp-benchmarks/27813; blogs.oracle.com/ai-and-datascience/introducing-meta-llama-3-on-oci-ampere-a1
- Swahili: artificialanalysis.ai/models/multilingual/swahili; arxiv.org/abs/2412.00948 (Uhura); neurips.cc/virtual/2026/162776
- Earlier prices: `plan/03` section 1a (deepinfra.com/pricing, console.groq.com/docs/models, together.ai/pricing, fireworks.ai/pricing, aistudio.google.com/docs/pricing; 30 Nov 2026)
