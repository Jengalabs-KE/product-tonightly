# 00. Tonightly build plan on a page

Version 1, 29 Nov 2026. Written from `docs/product/` (00–18), `docs/business/` (02, 04, 06, 07), `brand/` and `knowledge/research/`. Prices are list prices seen on 29 Nov 2026 unless marked; **[A]** means assumed, **check** means confirm on the provider's own page before paying.

Nothing in this plan has been bought, signed up for or registered. Every such step is a founder decision (`07-risks-and-decisions.md`).

## The files

| File | What it holds |
| --- | --- |
| `00-BUILD-PLAN.md` | This page: phases, dates, critical path, team, what the founder must do. |
| `01-architecture.md` | Every component, data flow, hosting and cost, environments, security. |
| `02-data-model.md` | The full schema, indexes, retention, warehouse. |
| `03-ai-and-agents.md` | Models per job, guardrails, evals, budgets, and the hard rules: booking, M-Pesa, verification, takedown. |
| `04-workstreams.md` | Brief outlines B07 to B41 (B01–B06 are already running). |
| `05-parallel-schedule.md` | Who runs where, week by week, owner folders, merge order. |
| `06-testing-and-quality.md` | Test strategy, quality bars, review loop, "ready means verified". |
| `07-risks-and-decisions.md` | Technical risks and every founder decision with options and a recommendation. |
| `08-costs.md` | Build and run costs for six months, and the usage cost of the agent workstreams. |

## What we are building (MVP, from `docs/product/14-mvp-scope.md`)

1. **Always fresh:** every Nairobi place and event, found by discovery agents, checked by Tilly and a human queue, each with its source and "last checked".
2. **Finds anything:** the Ask bar. Tilly searches our data first, then the live web, and answers with checked cards.
3. **Decide and go together:** Crew, Plan, Pitch, Huddle vote, "It's on", booking by WhatsApp with opted-in venues, the night handled, Square up, Takes and the Seen feed.

Surfaces: iOS and Android app (one code base), web app with a no-install guest vote page, a light venue page, an admin console with the verification queue, and a narrow Tonightly WhatsApp number.

## The stack in one table (B01–B06 confirmed, with four additions)

| Layer | Choice | Status |
| --- | --- | --- |
| Monorepo | pnpm workspaces + Turborepo, TypeScript | B01, **confirmed** |
| Mobile | Expo with expo-router, one code base | B01, **confirmed** |
| Web | Next.js App Router: consumer web, guest page, venue page | B01, **confirmed** |
| Admin | A second Next.js app, `apps/admin`, deployed apart from the public web | **Added** (security and owner-folder reasons) |
| Database | Postgres with PostGIS and pgvector on Supabase (Auth, Storage, Realtime) | B01, **confirmed**; managed Supabase for production (`01`) |
| API | One TypeScript service, `apps/api`, for every write that carries a rule. Simple reads go straight to Postgres under row-level security | **Added** |
| Jobs and timers | A `worker` process beside the API, using a Postgres job queue | **Added** |
| Group logic | `packages/huddle-engine` (pure TypeScript) | B03, **confirmed** |
| Tilly | `services/agents` (TypeScript): finder router, booking and plan-manager state machines | B04, **confirmed** |
| Discovery | `services/discovery` (Python 3.12): adapters, normaliser, de-dup, confidence, queue, freshness, takedown | B02, **confirmed** |
| WhatsApp | `services/whatsapp` (TypeScript): Cloud API webhook, sender, templates, opt-in, scope guard, cost meter | B06, **confirmed** |
| Landing site | `apps/site`: public page and waitlist, static | B05, **confirmed** |
| Ingest | `services/ingest` (Python + DuckDB): Overture and OpenStreetMap | B01, **confirmed**; grows into the warehouse builder |
| Search | Postgres full text + trigram + pgvector + PostGIS. No separate search engine at MVP | **Decided here** |
| Maps | MapLibre with open tiles; travel time by distance at MVP | B01, **confirmed** |
| Warehouse | DuckDB over Parquet files in object storage, rebuilt nightly | **Decided here** (extends B01's DuckDB) |
| UI kits | `packages/ui-native` and `packages/ui-web`, both fed by `packages/tokens` | **Added** |

Nothing in B01–B06 is replaced. How they merge is in `05-parallel-schedule.md`, "Merge train 1".

## Phases and dates

Day 1 is Monday 30 Nov 2026. Dates match the launch playbook in `docs/business/04-go-to-market-nairobi.md` (hub fill from 1 Feb, closed beta 1 Mar, public launch weekend of Fri 2 Apr 2027).

| Phase | Dates | What happens | Ends with |
| --- | --- | --- | --- |
| 0. Foundations | Mon 30 Nov – Sun 6 Dec 2026 | B01–B06 finish and merge. Schema v1, API contracts, design system, M-Pesa package, test fixtures and legal pack start. Founder opens the long-lead accounts. | **M1** main has the skeleton, engine, agents, gateway, discovery and site; checks are green. |
| 1. Walking skeleton | Mon 7 – Sun 20 Dec | API and phone sign-in. App shell. Plan, Pitch and Huddle end to end on made-up data. Guest vote page. Admin queue v0. | **M2** on the staging link: sign in, see Nairobi on the map, start a Plan, share the link, a guest votes in the browser, the Plan locks. |
| 2. Feature build | Mon 21 Dec – Sun 17 Jan 2027 | Every MVP screen and role. Tilly on a real model. Discovery on live sources into the queue. Venue page. Notifications. Search and feeds v1. Takes. Warehouse v0. | **M3** feature-complete alpha on staging. |
| 3. Integrations and hardening | Mon 18 Jan – Sun 14 Feb | WhatsApp production number and templates. Vendor import (if bought). Store test builds. Security review, performance pass, full end-to-end suite, eval pass marks. Hub fill starts 1 Feb with the curator. | **M4** (1 Feb) hub fill starts; test builds on phones. **M5** (14 Feb) hardening done. |
| 4. Beta readiness | Mon 15 – Sun 28 Feb | The "ready means verified" sweep: every screen for every role on the link the founder uses. Top 500 venues hand-checked. 20 venues opted in to WhatsApp booking. | **M6** beta-ready, signed off by the founder. |
| 5. Closed beta | Mon 1 – Sun 28 Mar | 300 testers in friend groups. Booking pilot with 20 venues. Fix the top problems weekly. Legal review, regulator registration, store submissions by 15 Mar. | **M7** (1 Mar) beta opens. **M8** (15 Mar) stores submitted, legal done. |
| 6. Public launch | Fri 2 Apr 2027 | Public Nairobi launch weekend. | **M9** launch. |
| 7. After launch | Apr – May | Weekly fixes, four-week review on 30 Apr, V1 planning (paid venue dashboard for July 2027, STK Push deposits, deep search). | **M10** (30 Apr) review and V1 plan. |

Optional early step: a **friends alpha** on Mon 18 Jan (the founder and about 20 friends, on test builds and the web link). It costs nothing extra and gives six weeks of real use before the beta.

## Milestones

| # | Date | Milestone | How we know (verified, not claimed) |
| --- | --- | --- | --- |
| M0 | Mon 30 Nov 2026 | Plan approved; next six workstreams start | Founder's yes; six sessions visible; rows added to `TRACKER.md`. |
| M1 | Sun 6 Dec | Merge train 1 done | `pnpm check` green on `main`; Nairobi places on the web map on the Mac. |
| M2 | Sun 20 Dec | Walking skeleton | The core loop passes end to end on the staging link, on a phone and in a browser. |
| M3 | Sun 17 Jan 2027 | Feature-complete alpha | Every MVP screen in `docs/product/11-screens-and-flows.md` opens for its role on staging. |
| M4 | Mon 1 Feb | Hub fill starts | Curator working the queue daily; first live WhatsApp template approved; test builds installed. |
| M5 | Sun 14 Feb | Hardening done | Security review clean of blockers and majors; eval pass marks met (`03`); end-to-end suite green. |
| M6 | Sun 28 Feb | Beta-ready | The sweep in `06` passes on the founder's link. |
| M7 | Mon 1 Mar | Closed beta opens | 300 invites sent; booking desk staffed Thu–Sat. |
| M8 | Mon 15 Mar | Stores submitted; legal done | Store review started; lawyer's notes closed; regulator registration filed. |
| M9 | Fri 2 Apr | Public launch | Apps live in both stores; launch checklist in `06` signed. |
| M10 | Fri 30 Apr | Four-week review | Scorecard from `docs/product/13-metrics.md`. |

## Critical path

The code is not the long pole. Agents can finish the build by mid January. These five chains set the dates:

| # | Chain | Why it is slow | Latest start |
| --- | --- | --- | --- |
| 1 | **WhatsApp:** legal entity → Meta business verification → two numbers → template approval → written use-case check → 20 venues opted in | Business verification and template review are Meta's clock (days to weeks). Venues opt in one visit at a time. | Verification: week of 30 Nov. Numbers and templates: by 4 Jan. |
| 2 | **App stores:** Apple and Google developer accounts → test builds → store review | An organisation account needs a company number check. Google's rules for new accounts can require a tester period before production (check). Nightlife and alcohol content means a mature age rating. | Accounts: by 14 Dec. |
| 3 | **Hub fill:** vendor decision → import → curator hired → top 500 venues checked → 12 collections, recurring events table, source list | Human hours: about 31 a week (`docs/product/16`). Four weeks of checking before the beta. | Vendor decision by 18 Jan; curator from 1 Feb. |
| 4 | **Core loop in code:** B01 → schema v1 → API and auth → Plan screens and guest page → booking agent on the gateway → end-to-end tests | One chain of dependencies; everything else hangs off it. | Running now. |
| 5 | **Legal:** privacy and legal pack → lawyer review → regulator registration → founder's written risk acceptance | The lawyer's calendar. Needed before **public** launch, not before the closed beta (`docs/product/15`, Q1). | Lawyer chosen by 18 Jan. |

M-Pesa is **not** on the MVP critical path. At MVP, Square up is a calculator plus "pay the organiser" from each person's own M-Pesa. The Daraja integration is built against the sandbox now and goes live in V1 behind a licensed partner (`03`, section 9).

## Team

### Agents

| Role | Model | Runs on | Job |
| --- | --- | --- | --- |
| Lead | Opus | Mac | Runs the board, launches sessions, keeps `STATUS.md` true. |
| Integrator | Opus | Mac | The only writer of `main`. Runs merge trains after review. |
| Architect | Fable | Mac | This plan. The hardest rules: booking agent, payments, data licensing, row-level security review. |
| Builders | Opus | Server and cloud | One workstream each, one owner folder each. |
| Reviewers | Opus (Fable for B08, B23, B27, B29, B39) | A different session from the builder | Review rounds until a round finds no blocker or major. |
| Fixers and checkers | Sonnet | Anywhere | Small fixes, page checks, web look-ups. |
| Status and hand-over | Haiku | Anywhere | Inventories, status lines, hand-over notes. |

### Humans

| Who | From | Hours | Job |
| --- | --- | --- | --- |
| Founder | Now | About 5–8 a week through January; more in February and March | Decisions, accounts, money, taste reviews on the Mac, venue visits, sign-off at each milestone. |
| Curator (verifier) | 1 Feb 2027 | About 30 a week | Works the verification queue, checks the top 500 venues, keeps sources healthy (`docs/product/15`, Q4). |
| Venue partnerships | 8 Feb (the founder at first) | Part-time | Venue opt-ins for WhatsApp booking, partner hotels, promoters. |
| Lawyer (Kenya, data protection and platforms) | By 18 Jan | One-off review | Reviews `docs/product/08`, `12`, `16`, `17` and the legal pack (B37). |
| Booking desk | 1 Mar | Thu–Sat 5pm–midnight | Stuck bookings and big groups during the beta. The curator and the founder share it at first. |
| Beta testers | 1 Mar | — | 300 people in friend groups. |

## What the founder must do

### Accounts and keys (he creates them; agents never do)

| # | Account or key | Needed for | By | Cost |
| --- | --- | --- | --- | --- |
| 1 | Decide the legal entity that owns Tonightly's accounts | Every account below | 4 Dec | — |
| 2 | Meta business portfolio, business verification, WhatsApp Business account | WhatsApp gateway (B06) and go-live (B22) | Start 30 Nov | Free; messages billed per template |
| 3 | Two new phone numbers not used on WhatsApp (one for people, one for venue bookings), plus one spare | B22 | 4 Jan | About KSh 100 each [A] |
| 4 | Apple Developer Program (organisation) | iOS builds (B36) | 14 Dec | $99 a year (check) |
| 5 | Google Play Console (organisation) | Android builds (B36) | 14 Dec | $25 once (check) |
| 6 | Expo account | Build service (B36) | 14 Dec | Free plan first |
| 7 | Model provider API key, with a hard monthly spend limit | Tilly, extraction, evals (B26, B28) | 14 Dec | Pay as you go; cap $50 in December |
| 8 | Web search API key and page-reader key | Finder level 2 (B28) | 21 Dec | About $0–25 a month in build |
| 9 | Managed database organisation (two projects: staging, production) | `01` | Staging 7 Dec; production 8 Feb | Free, then about $25–35 a month |
| 10 | Domain and DNS account | Plan links, web app, email | 14 Dec | About $15–40 a year per domain (check) |
| 11 | Error tracking and product analytics accounts (free plans) | B35, B32 | 21 Dec | Free |
| 12 | SMS provider account and sender name | Sign-in codes (B09) | 14 Dec (sender names take days) | About KSh 0.4–1.0 per SMS (check) |
| 13 | Safaricom Daraja developer portal login | M-Pesa sandbox (B23) | 21 Dec | Free |
| 14 | Data vendor account (Apify-type) | Vendor import (B27), if confirmed | 18 Jan | About $75 once, then about $15 a month |
| 15 | Google and Apple sign-in credentials | Sign-in (B09) | 21 Dec | Free |
| 16 | Regulator (ODPC) registration | Public launch | File by 15 Mar | Reported KSh 4,000 for a small entity (check) |

### Money to approve (totals in `08-costs.md`)

- Build months (Dec–Jan): about **$230–380** in total for accounts, domains and API keys.
- Hub fill and beta (Feb–Mar): about **$310–640 a month** for technology, plus the curator.
- Launch months (Apr–May): about **$460–1,000 a month** for technology, plus people and the launch budget in the business plan.
- Six months of technology: about **$2,000–3,400**. People and one-off fees in the lean case: about **KSh 480,000–600,000**.
- One-off legal review: **[A] KSh 50,000–150,000**; ask for a fixed quote.

### Decisions (full list with options in `07-risks-and-decisions.md`)

The five to make first:

1. **Dates and MVP cut:** closed beta 1 Mar 2027, public launch 2 Apr 2027, with Square up as a calculator and web at "core loop" parity.
2. **Hosting:** managed database (free for staging, paid for production from February), the public web on a free edge host, discovery and staging workers on `jenga-cloud`.
3. **WhatsApp set-up:** start Meta business verification now; direct Cloud API; two numbers; written use-case confirmation before launch.
4. **Place data:** vendor data only at MVP with no Google Maps Platform key; review text on in the closed beta, off at public launch; buy the pull by 18 Jan.
5. **Payments:** never hold customer money; pick a licensed payment partner for V1 deposits; Daraja stays in the sandbox until then.

### Reviews the founder owns

- Taste review of the design system and each screen flow, on the Mac, on the link he uses.
- Sign-off at M2, M3, M6 and M9. "Ready" is only said after the checks in `06`.

## Rules every workstream follows

These repeat the repo rules file so each brief can point here.

1. One owner folder per workstream. Never edit outside it. Ask the integrator for a one-line change elsewhere.
2. Branches: `oracle/tonightly-<task>` on the server; the cloud prefix from the repo rules file for cloud sessions. Push only your branch. Never force-push. `main` moves only on the Mac.
3. Commit and push after every finished step. No AI credit line in commits or pull requests.
4. No personal data in git. Fixtures use made-up people, venues and numbers.
5. No account creation, purchases or sign-ups. Leave an interface, a mock and a line in `.env.example`.
6. Preview servers on ports 5180–5189 only (table in `05`). Stop only your own PID. Never `pkill -f` or `killall`.
7. Explicit model on every launch: Haiku for reading and status, Sonnet for small fixes and checks, Opus for builds and reviews, Fable for the hardest rules.
8. Usage line: launch nothing new from 85% of the weekly allowance; at 90% commit, push, update `STATUS.md` and stop.
9. Review rounds repeat until one finds no blocker or major issue, within the caps (small 1, normal 2, large 3, high-risk 4). Minor items go to the open items list.
10. The product's AI is called **Tilly**. Docs say "the model provider". No provider or assistant brand names in code, comments, screens or commits.
11. Never say ready or done until verified on the link the founder uses, for every screen and role (`06`).
