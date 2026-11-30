# 08. Costs: build, run and agent usage

Version 1, 29 Nov 2026; model lines redone on open-weight models on 30 Nov 2026 (founder decision #33, `plan/03` sections 1 and 7). Six months: December 2026 to May 2027.

How to read the numbers:

- **[S]** sourced from the repo's research or business files (prices seen 29 Nov 2026). **[W]** from a web search on 29 Nov 2026, mostly third-party pages, not the provider's own. **[A]** assumed. **[C]** calculated here.
- Anything marked **check** must be confirmed on the provider's own page before paying.
- KSh 129 = $1 [A], as in `docs/business/`.
- Nothing has been bought. Each line is a founder decision.

## 1. Summary

| | Dec | Jan | Feb | Mar | Apr | May | Six months |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Technology (USD)** [C] | 170–230 | 35–80 | 200–375 | 145–370 | 220–530 | 250–615 | **about 1,000–2,200** (was 2,000–3,400) |
| Stage | Build | Build | Hub fill, test builds | Closed beta | Public launch | Growth | |
| Monthly users [A] | 0 | about 20 (friends alpha) | Team | 300 | 1,500–2,500 | 2,500–4,000 | |

Not in the technology line (section 4): the curator, the lawyer, registration fees and the launch budget. In the lean case they add about **KSh 480,000–600,000 ($3,700–4,650)** over the six months [A].

Agent usage for the build (section 5) is covered by the existing subscription allowance. If the same work were paid per token it would be roughly **$9,300** [A].

## 2. Technology costs month by month (USD)

| Line | Dec | Jan | Feb | Mar | Apr | May | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Apple Developer Program | 99 | — | — | — | — | — | Yearly. [S] check |
| Google Play Console | 25 | — | — | — | — | — | Once. [S] check |
| Domains (one main, one short link) | 30–60 | — | — | — | — | — | Yearly. [A] check after the name checks in `brand/NAME.md` |
| Database, Auth, Storage (managed) | 0 | 0 | 25–35 | 25–35 | 25–35 | 25–40 | Free plan for staging. Paid plan for production from 8 Feb: $25 a month plus small compute [W] check |
| API and worker hosting | 0 | 0 | 7–15 | 7–15 | 15–30 | 15–30 | Staging on `jenga-cloud`. One small managed container from February [A]; a second at launch |
| Web hosting, object storage, tiles | 0 | 0 | 0–5 | 0–5 | 0–5 | 0–5 | Free tiers; check that the free tier allows commercial use |
| `jenga-cloud` server | 0 | 0 | 0 | 0 | 0 | 0 | Exists already |
| Model hosts (open models): build, evals and the B28 bake-off | 10–30 | 20–50 | 20 | 10 | 10 | 10 | Fixture runs are free; live runs capped at $5 each; the bake-off is about $10–40 in all (`03`, section 1a). Founder sets a hard limit on each key |
| Model hosts: one-off enrichment of 10,000 places | — | — | 10–20 | — | — | — | 30,000 pages on open tier S [C]. Was $200 on the closed basis |
| Model hosts: hub extraction (one city) | — | — | 5–80 | 10–165 | 10–165 | 10–165 | Low end: the cheap discovery path in `plan/10` on open models. High end: the full schedule in `docs/business/02`, section 4 (about $185 with crawling and collection; was $300) |
| Model hosts and search: Tilly for users | — | 1 | 1 | 12 | 60–100 | 100–160 | $0.04 per monthly user (planning figure; was $0.10) [C] `03`, section 7. Includes live web Asks and their searches |
| Web search and page reading for discovery | 0–10 | 10–25 | 20–50 | 20–50 | 20–50 | 20–50 | [S] `docs/product/16`. One page-reader plan is about $19 a month [S] check |
| Data vendor: one-off Nairobi pull | — | — | 75 | — | — | — | 10,000 venues with 20 reviews each [S]. Only if decision 4 is yes |
| Data vendor: monthly refresh | — | — | 15 | 15 | 15 | 15 | Ratings and counts [S] |
| Curated social collection (vendor) | — | — | 15–30 | 15–30 | 15–30 | 15–30 | About 300 business accounts daily [S]. Founder's risk decision |
| WhatsApp messages | 0 | 0 | 1–4 | 4–9 | 13–35 | 22–52 | About KSh 0.52 each for utility and reply messages after the first 1,000 replies a month per number (Meta, from 1 Oct 2026); group messages are billed per member. Scaled from KSh 0.60 to 0.52 (about 0.87 times), same volumes [S] check Meta's rate card. About 2.65 messages per monthly user [S] |
| SMS sign-in codes | 1 | 2 | 3 | 5 | 15–30 | 15–30 | About KSh 0.4–1.0 each [W] check. About 1.5 codes per new user [A] |
| Phone numbers (3 SIM cards) | 3 | — | — | — | — | — | [A] |
| Mobile build service | 0 | 0 | 0–19 | 19 | 19 | 0–19 | Free plan first; one paid tier is $19 a month plus usage [W] check. Worth it around the beta and launch for faster queues |
| CI (GitHub Actions) | 0 | 0 | 0 | 0 | 0 | 0 | Free allowance for private repos (reported as 2,000 minutes, or a dollar allowance since late 2026) [W] check. We use Linux runners only and run heavy suites on the server |
| Error tracking, uptime checks, analytics | 0 | 0 | 0 | 0 | 0 | 0 | Free plans |
| M-Pesa Daraja | 0 | 0 | 0 | 0 | 0 | 0 | Sandbox is free. No live payments at MVP |
| Push notifications | 0 | 0 | 0 | 0 | 0 | 0 | Free |
| Maps | 0 | 0 | 0 | 0 | 0 | 0 | Open tiles; no paid routes API at MVP |
| **Total** [C] | **170–230** | **35–80** | **199–374** | **144–369** | **218–525** | **247–607** | Rounded; WhatsApp at KSh 0.52 |

### What moves these numbers

| If | Then |
| --- | --- |
| Decision 4 is "no vendor data" | Minus $75 once and about $30–45 a month; the hub is thinner on ratings |
| The founder adds live Google API calls | Plus about $275 a month at 10,000 users [S] `docs/product/08`. Not planned |
| Live web Asks are used twice as much as assumed | Plus about $0.02 per user a month. The $0.50 per-user cap and the daily breaker limit the worst case |
| The bake-off finds no open model passes the booking-reply gate | Rules plus the human desk at no model cost; or, with the founder's yes, a closed model for that one job: about 0.2 calls a user a month, under $0.002 a user |
| An open-model host raises prices or closes | Switch the tier to the second host in `03`, section 1a by config; the planning prices already sit above the cheapest host |
| The hub runs the full schedule from day one | Hub extraction sits at the top of its range |
| A solution provider is used for WhatsApp | Plus a monthly fee, often $50 or more [A] check |
| Launch goes better than planned (10,000 users in May) | Tilly about $400 at the planning figure (about $150 expected); WhatsApp about $80; hosting about $100. About $0.06 a user |

### Free tiers we rely on, and when they run out

| Free tier | Limit to watch | What we do |
| --- | --- | --- |
| Managed database, free plan | About 500 MB; pauses when idle; two projects [W] | Staging only. Production is paid from 8 Feb |
| Edge web host | Request limits; commercial-use terms | Check the terms before the beta; budget $5 for the paid tier |
| Object storage | About 10 GB [A] | Warehouse files and tiles fit for the first year |
| Build service | Low-priority queue, limited builds a month | Pay for March and April |
| CI | The monthly allowance | Linux only, path filters, caching, nightly suites on the server |
| Error tracking and analytics | Event caps | Sample noisy events |
| Model hosts | None (pay per token) | Hard limit on each key |

## 3. One-off purchases and when

| When | What | USD |
| --- | --- | --- |
| By 14 Dec | Apple and Google developer accounts | 124 |
| By 14 Dec | Domains | 30–60 |
| By 14 Dec | Keys for one or two open-model hosts, $30 limit in all for December | up to 30 |
| By 4 Jan | Three SIM cards for WhatsApp numbers | about 3 |
| By 18 Jan | Vendor pull, if confirmed | 75 |
| 8 Feb | Paid database plan and API container start | 32–50 a month |
| February | One-off place enrichment (open model) | about 10–20 |

## 4. People and one-off fees (not technology)

From `docs/business/02` and `04`. The lean ("fun project") case is shown; the steady case is in the business plan.

| Item | When | KSh | USD | Mark |
| --- | --- | --- | --- | --- |
| Curator, about 30 hours a week | Feb–May, KSh 45,000 a month | 180,000 | 1,395 | [S] `docs/business/02` |
| Legal review, one fixed fee | Jan–Mar | 50,000–150,000 | 390–1,160 | [A] get a quote |
| Data controller registration | By 15 Mar | about 4,000 | about 31 | [W] reported for a small entity; check with the regulator |
| Trademark search and filing (Kenya) | When the name is confirmed | 10,000–30,000 | 80–230 | [A] get a quote |
| Launch budget, lean case (half of the steady-case KSh 480,000) | Feb–Apr | 240,000 | 1,860 | [S] `docs/business/04` |
| **Total, lean case** | | **about 484,000–604,000** | **about 3,750–4,680** | [C] |

The founder's own time is not costed.

## 5. The cost of running the agent workstreams

### How much work

| Block | Agent-days | Mark |
| --- | --- | --- |
| B07–B41 building | 134 | [C] `04` |
| Reviews and fixes (about a third) | 46 | [A] |
| B01–B06 (already running) | about 20 | [A] |
| Lead, integrator and merge trains, 13 weeks | about 30 | [A] |
| Beta fixes, March | about 20 | [A] |
| **Total to public launch** | **about 250** | [C] |

An agent-day is one session working through a full day.

### By model

| Model | Used for | Agent-days | If paid per token, per agent-day [A] | Total [C] |
| --- | --- | --- | --- | --- |
| Haiku | Status, inventories, hand-overs | about 10 | $2 | $20 |
| Sonnet | Small fixes, page and link checks, look-ups | about 30 | $10 | $300 |
| Opus | Builds, reviews, design, integration | about 195 | $40 | $7,800 |
| Fable | This plan, B29, and reviews of B08, B23, B27, B39 | about 15 | $80 | $1,200 |
| **Total** | | **about 250** | | **about $9,300** |

The per-day figures are rough guesses. **Measure them in week 1:** note the usage each of the first six sessions takes for a day's work, then correct this table.

### What it really costs

- The build runs on the existing subscription, so the cash cost is **$0 beyond the subscription** while work stays inside the weekly allowance.
- The real limit is the weekly allowance, not money. Rule: launch nothing new from 85%; at 90% commit, push, update the status and stop.
- The schedule in `05` needs about **25–30 agent-days a week in weeks 1 to 7**, then about 10–15.
- If the allowance gives less, the build stretches. At 20 agent-days a week the feature build ends about 31 Jan instead of 17 Jan and still meets M5 on 14 Feb. Below about 16 agent-days a week on average, the 1 Mar beta date slips. [C]
- Order when usage is tight: the longest chain first (B08, B09, B22, B28, B29), then the guest page and Plan screens, then everything else.
- Any overflow onto paid API credits is the founder's call, week by week, with a stated cap.

### Ways to spend less usage

| Lever | Effect |
| --- | --- |
| Opus only where it earns it; Sonnet for fixes and checks; Haiku for status | The biggest lever |
| Tight briefs with an owner folder and a clear "done" | Fewer wasted rounds |
| Stop review rounds when no blocker or major is found | Decision 144 caps |
| Fixture providers for all tests | No model spend in tests |
| Heavy test suites in scripts, not in agent sessions | Sessions read results, not logs |
| Cloud sessions for stand-alone packages | Keeps the server and the Mac free |

## 6. Cost per user at launch, as a check

At 2,500 monthly users in April [A]:

| Line | Per month | Per user |
| --- | --- | --- |
| Tilly (open models, planning figure) | about $100 | $0.04 |
| WhatsApp and SMS | about $50 | $0.02 |
| Hosting | about $60 | $0.024 |
| **User-linked total** | **about $210** | **about $0.08** (was $0.14) |
| Hub (fixed, one city): extraction, fetch, vendor, social | about $60–260 (was $220–400) | — |

$0.08 matches the planning figure in `docs/business/02` (KSh 11 on open models; was KSh 18) and sits well under the product target of $0.30 all in. If it passes KSh 25 for two months, cut features before adding users.

## Sources for prices checked by web search on 29 Nov 2026

Third-party pages unless stated; confirm on the provider's own page before paying.

- Managed database pricing: supabase.com/pricing and third-party guides (free plan limits, $25 paid plan).
- Build service pricing: expo.dev/pricing and docs.expo.dev/billing/plans (free plan; $19 tier).
- WhatsApp pricing: developers.facebook.com/docs/whatsapp/pricing (per-message billing by category; rate card not opened); Kenyan press reports in `knowledge/research/`.
- M-Pesa Daraja go-live steps: community guides only; check the Safaricom developer portal.
- CI allowance: docs.github.com billing pages and third-party reports of a late-2026 change.
- Regulator registration fee: odpc.go.ke guidance and a 2026 third-party guide.
- SMS prices in Kenya: third-party comparisons; no provider rate card seen.
- Open-model prices (30 Nov 2026, host price pages): deepinfra.com/pricing, console.groq.com/docs/models, together.ai/pricing, fireworks.ai/pricing, and OpenRouter model pages. Full list and dates in `plan/03`, section 1a.
