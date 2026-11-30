# 07. Risks and decisions

Version 1, 29 Nov 2026. Product and legal risks are in `docs/product/08`, `12`, `16` and `docs/business/07`. This file covers the **technical** risks of the build, then **every decision the founder must make**, each with options and a recommendation. Decisions already made on 29 Nov 2026 (D-A to D-H in `docs/product/15`) are taken as given.

## Part 1. Technical risks

Likelihood and impact: L low, M medium, H high.

| # | Risk | L | I | What we do about it |
| --- | --- | --- | --- | --- |
| R1 | **Parallel agents collide:** two sessions edit the same file, or build against different ideas of a type or table. | H | M | One owner folder each; one writer for shared files; append-only migrations; `packages/contracts` and `plan/02` as the written contract; weekly merge trains; the integrator is the only writer of `main` (`05`). |
| R2 | **The schema is wrong and many branches already depend on it.** | M | H | B08 goes first and gets four review rounds with a Fable pass. Later changes are new migrations, never edits. History tables and per-field provenance are in from v1 so we do not have to add them under load. |
| R3 | **A private answer leaks** (budget, allergy, who voted Pass). | M | H | Private data lives in its own tables with owner-only policies. Members read vote totals from a view. Policy tests try every wrong role. The privacy eval checks Tilly's outputs. A manual check is in the readiness matrix. |
| R4 | **Tilly books, messages or pays without a tap.** | L | H | Not left to the prompt. Approval records and a tool gate that recomputes a hash (`01`, 6.4). No approval tool exists for the model. A test and an eval prove zero sends without approval. |
| R5 | **A false "You're booked".** | M | H | Buttons on the request template; rules before the model; 0.90 confidence line; one-word confirmation; human desk; user-reported bookings labelled as such; a weekly check with a sample of venues. Target 99%. |
| R6 | **Prompt injection** through a page, poster, post or venue reply. | M | M | Tool-less extraction; fixed output shapes; fields not text for acting agents; venue replies sorted into seven fixed answers; a 60-case injection suite that must score zero. |
| R7 | **Tilly invents a place or a fact.** | M | H | The composer returns IDs only; cards are drawn from records; facts on screen come from data fields. A grounding eval must score zero invented items. |
| R8 | **WhatsApp number suspended, templates rejected, or the venue request classed as marketing.** | M | H | Narrow scope with a guard before any model call; users write first; opt-in for every venue; two numbers plus a spare; written use-case confirmation; the app works fully without WhatsApp ("message the venue yourself", call script, push). |
| R9 | **Meta business verification or template approval is slow.** | M | M | Start in week 1. Build and test on the simulator and Meta's test number. The beta can start on the do-it-yourself routes. |
| R10 | **Store review trouble:** alcohol and nightlife content, third-party review text, sign-in rules, a tester period for new accounts. | M | H | Mature age rating and an 18+ gate; review text off at public launch; Apple sign-in beside Google; reviewer notes and a demo account; accounts opened in December; test tracks from January; web app as the fallback for the beta. |
| R11 | **Vendor or source data must be removed fast.** | M | H | Field-level provenance; per-source and per-market switches; a purge job; a drill before the beta and before launch; the app must pass its end-to-end suite after a purge. |
| R12 | **Discovery publishes wrong listings.** | H without checks | H | 0.90 auto-publish line; the "always human" list; 5% daily spot checks; source and city breakers; freshness stamps on every card; "wrong or missing" on every listing. |
| R13 | **Costs run away** (live search, extraction, a loop in an agent). | M | M | Per-user, per-Plan, per-source and company daily caps; breakers at 100%; a hard limit on the provider key; caching; small model by default; cost logged in the same transaction as the call. |
| R14 | **The model provider changes price, quality or terms, or goes down.** | M | M | Tiers, not named models; a provider interface with a fixture provider; a bake-off we can rerun; data-only answers when the provider is off; a runbook. |
| R15 | **Swahili, Sheng and mixed speech are handled badly.** | M | M | They are in every eval set and in the bake-off. Voice Takes show the transcript for the user to fix. Booking templates are in English with a Swahili variant. |
| R16 | **The no-install guest page is too heavy or the link preview is poor,** so the WhatsApp loop fails. | M | H | Its own route group and layout; a 300 KB budget tested on a throttled profile; a share card per Plan; a Playwright flow timed at under 60 seconds. |
| R17 | **Sign-in codes do not arrive** (sender name not approved, routes blocked, cost). | M | H | Sender name applied for in December; a second SMS provider behind the same hook; WhatsApp authentication template as a later channel; Google and Apple sign-in. |
| R18 | **The managed database's free tier pauses or fills up; no region near Kenya.** | M | M | Staging only on the free tier; production on the paid tier from 8 Feb; region chosen with the lawyer's note on cross-border transfer; all rule logic in our API so we can move hosts. |
| R19 | **`jenga-cloud` is overloaded** (6 sessions on 4 cores plus Docker plus discovery). | H | M | Heavy jobs at night; one shared database stack; pure-TypeScript work moves to cloud sessions; never production personal data on it. |
| R20 | **Timers and jobs are lost on a restart.** | M | H | Timers are rows with an expected state version; the worker sweeps them; every job is safe to run twice. Time-travel tests cover each timer. |
| R21 | **Two events at once corrupt a booking or a Plan** (two webhooks, a vote at the deadline). | M | H | State changes in one transaction with a version check; idempotency keys on every outbound message; webhooks de-duplicated by message ID. |
| R22 | **Payments edge cases:** a callback never comes, a double prompt, a refund stalls. | M | H | Not in the MVP's live path. Rules D1–D12 are built and tested in the sandbox now; reconciliation nightly; `unknown` is a real state; no live money before a licensed partner and the lawyer. |
| R23 | **Low-end Android and patchy data.** | H | M | A low-data mode, cached plan card, image limits, the performance pass (B40), test devices that match the market. |
| R24 | **Design drift** between the prototype, the app and the web. | M | M | Two UI kits from one token file; galleries; a design review separate from the code review; the founder's taste check on each train. |
| R25 | **Secrets leak from an agent session.** | L | H | Keys never in git or prompts; narrow keys; a scan on every push; rotation at beta and launch; sessions never print secrets. |
| R26 | **Scope: 152 "MVP" features is too many.** | H | M | `docs/product/14` is the cut. This plan adds three cuts (web parity, Square up as a calculator, deep search in V1). Anything not needed for the core loop, the hub or the Ask bar yields first (section "If we must cut" below). |
| R27 | **The human side is not ready when the code is:** curator, venue opt-ins, top-500 check. | H | H | Dated in `00`: curator from 1 Feb, vendor decision by 18 Jan, venue visits from 8 Feb. The schedule gives four weeks of hub fill before the beta. |
| R28 | **Weekly agent usage runs out mid-train.** | M | M | The 85% and 90% lines; the longest chain gets sessions first; work is committed and pushed after every step, so nothing is lost. |
| R29 | **Travel-time estimates are poor** without a routing engine, so "fair travel" feels wrong. | M | M | Distance with time-of-day factors at MVP, tested on 30 known trips, shown as "about 35 min". A routing engine or a paid routes call for the final shortlist in V1. |
| R30 | **The warehouse leaks identities.** | L | H | Pseudonymous IDs with keys held apart; no names, numbers or exact coordinates in events; a test that scans the Parquet files; deletion propagates within 30 days. |

### If we must cut (in this order)

1. Business and hospitality feeds beyond a simple list.
2. Private parties (keep the RSVP page only).
3. Swipe mode (keep the vote list).
4. Voice input for Ask (keep voice for Takes).
5. Web parity beyond the guest page, place and event pages, and the Plan flow.
6. Trending and New-near-you alerts.

Never cut: the guest vote page, hard limits, the approval gate, the verification queue, takedown and purge, freshness stamps.

## Part 2. Decisions for the founder

Each has options and a recommendation. "By" is the date after which the schedule slips.

### The five to make first

#### 1. Dates and the MVP cut
- **Options:** (a) closed beta Mon 1 Mar 2027, public launch Fri 2 Apr 2027, with an optional friends alpha on 18 Jan; (b) bring the beta forward to 1 Feb; (c) launch later, around a named event.
- **Recommendation: (a).** It matches the launch playbook. The code will be ready in January; the hub fill, venue opt-ins, WhatsApp approval and store accounts will not. Three cuts come with it: web at core-loop parity, Square up as a calculator, deep search in V1.
- **By:** 30 Nov.

#### 2. Hosting
- **Options:** (a) managed database (free for staging; paid for production from 8 Feb), public web on a free edge host, API on a small managed container, discovery and staging on `jenga-cloud`: about $35–55 a month from February; (b) host everything on `jenga-cloud`: $0, but real users' data on a build server with no managed backups; (c) a full cloud platform from day one: $100 or more a month.
- **Recommendation: (a).** Real people's phone numbers, allergies and plans should not sit on the machine where agent sessions run.
- **By:** 7 Dec for staging; 1 Feb for production.

#### 3. WhatsApp set-up
- **Options for access:** (a) Meta's Cloud API directly; (b) through a solution provider (monthly fee, more help with approval).
- **Options for numbers:** one number, or two (people and venues) plus a spare.
- **Recommendation:** (a), two numbers plus a spare, and start business verification this week. Ask Meta, or a provider if Meta will not answer, for written confirmation that a narrow plan-and-booking service is allowed. If verification stalls for three weeks, switch to (b).
- **Needs first:** which legal entity owns the Meta account (decision 6). **Decided 30 Nov 2026: Jenga Labs** (founder decision #2, `DECISIONS.md`).
- **By:** start 30 Nov; numbers by 4 Jan.

#### 4. Place data at MVP (answers Q2 and Q3 in `docs/product/15`)
- **Options:** (a) vendor data only, no Google Maps Platform key, free "Open in Google Maps" links; review text **on** in the closed beta and **off** at public launch; (b) vendor data plus live Google API calls; (c) open data only until the lawyer has reviewed.
- **Recommendation: (a),** as the product docs recommend, bought by 18 Jan so the curator starts on a full map on 1 Feb. Build order is unchanged either way: the open base is loaded first and the vendor source can be purged in one step.
- **By:** 18 Jan.

#### 5. Payments
- **Options:** (a) MVP has no payment API: Square up is a calculator and people pay each other or the venue directly; the Daraja work stays in the sandbox; a licensed partner is chosen for V1 deposits; (b) apply for our own till now and collect deposits ourselves; (c) no payments work until V1.
- **Recommendation: (a).** (b) means holding customer money, which may need a licence. (c) leaves the hardest rules untested until they are urgent.
- **Also decide:** the default refund bands in `03`, section 9.4 (100% at 24 hours or more, 50% from 24 to 4 hours, none under 4 hours; always 100% when the venue is at fault).
- **By:** 14 Dec for the approach; partner choice by 30 Apr.

### Accounts, entity and money

#### 6. The legal entity behind every account
- **Options:** (a) an existing company; (b) a new company for Tonightly; (c) personal accounts now, moved later.
- **Recommendation:** (a) now if one fits, with a note of how accounts will move if Tonightly gets its own company. Personal accounts are hard to move (stores, Meta, the regulator) and can trigger extra store rules. Take advice from the lawyer or accountant.
- **By:** 4 Dec. It blocks Meta, Apple, Google and the regulator.
- **Decided 30 Nov 2026 (founder decision #2, `DECISIONS.md`): Jenga Labs** owns the Meta, Apple, Google Play and M-Pesa accounts. The founder opens them; nothing is bought or signed up for by the team.

#### 7. Model provider and monthly cap
- **Options:** (a) one provider for all tiers; (b) two providers (one for small, one for strong) from the start; (c) decide after the bake-off.
- **Recommendation:** (c) with one key now to unblock work: set a hard limit of $50 for December and $100 for January, run the bake-off in B28 on our own eval set (including Swahili and Sheng), then fix the tiers. The code does not care which provider wins.
- **By:** 14 Dec for the first key.

#### 8. Search and page-reading providers
- **Options:** (a) a licensed independent search API as default, with a cheaper Google-results API behind a switch; (b) the cheaper one only.
- **Recommendation:** (a), as `docs/product/17` says. One page reader with a free or low monthly plan to start.
- **By:** 21 Dec.

#### 9. Sign-in code channel
- **Options:** (a) SMS from a Kenyan provider with a registered sender name; (b) WhatsApp authentication template; (c) both, WhatsApp first with SMS fallback.
- **Recommendation:** (a) for the beta because it works for everyone on day one; move to (c) once the WhatsApp numbers are stable. Keep Google and Apple sign-in beside it.
- **By:** 14 Dec (sender names take days).

#### 10. Free limits on live Asks
- The docs disagree: `docs/product/17` says 5 live web Asks a day; `docs/business/06` says 10 a month on the free plan.
- **Options:** (a) 5 a day in the beta, then 10 a month at public launch; (b) 5 a day throughout; (c) 10 a month from the start.
- **Recommendation:** (a), plus the hard cap of $0.50 of Tilly spend per user per month in every case. The beta is for learning what people ask; the public launch is where cost matters.
- **By:** 17 Jan.

### Product details the build needs

#### 11. Vote buttons
- The brand says In, Maybe, Pass. The scoring in `docs/product/04` uses four levels with one "Love" per member.
- **Options:** (a) three buttons plus one special "Top pick" per member (stored as `love`); (b) three buttons only, and drop the fourth level from scoring; (c) the four words from the product doc.
- **Recommendation:** (a). It keeps the brand words and the fairness maths. The schema stores four values either way.
- **By:** 6 Dec (merge train 1).

#### 12. How much of the app is on the web at MVP
- **Options:** (a) core-loop parity: sign-in, hub, search, place and event pages, Ask, the whole Plan flow, plan card; Takes with voice and contact invites stay app-only; (b) full parity; (c) guest page and public pages only.
- **Recommendation:** (a). (b) adds about 8 agent-days and a second round of checks for little gain before launch.
- **By:** 14 Dec.

#### 13. Cloud branch prefix
- The repo rules file gives cloud sessions a branch prefix that includes an assistant's name; decision 146 says no such name in branch names.
- **Options:** (a) new cloud branches use `cloud/tonightly-<task>` and the rules file is updated; the three running branches finish under their current names; (b) leave it.
- **Recommendation:** (a).
- **By:** before the next cloud launch.

#### 14. Product analytics tool
- **Options:** (a) our own `events_raw` and warehouse only; (b) also a hosted product-analytics tool on its free plan, fed pseudonymous events, for funnels and session counts.
- **Recommendation:** (a) for launch, with the metrics page in B32. Add (b) if the founder wants ready-made funnels; it means one more processor in the privacy notice.
- **By:** 10 Jan.

#### 15. Age rating and the 18+ gate
- **Options:** (a) a mature store rating, date of birth at sign-up, 18+ venues and events hidden until declared; (b) ask only at the first 18+ action.
- **Recommendation:** (a) for the stores' sake; ask in one tap with a clear reason.
- **By:** 10 Jan.

#### 16. Domain
- **Options:** check and buy one main domain and a short link domain for Plan links, after the trademark search (`brand/NAME.md`).
- **Recommendation:** a short, clean link matters for the WhatsApp loop. Decide the name checks first; then buy one main and one short domain.
- **By:** 14 Dec (staging links and store accounts need it).

#### 17. Human-checked travel and area names
- **Options:** (a) the nine launch areas named by the team and checked by the founder; (b) use open-data boundaries as they come.
- **Recommendation:** (a). People say "Westlands" and "Kili"; the map must agree.
- **By:** 13 Dec (B11).

### People and outside parties

#### 18. Curator
- **Options:** (a) one curator about 30 hours a week from 1 Feb; (b) the founder and a part-timer; (c) raise the auto-publish share and check less.
- **Recommendation:** (a), as `docs/product/15` Q4. Without one, the 0.90 line means a growing queue and a stale hub.
- **By:** hire by 25 Jan.

#### 19. Lawyer
- **Options:** (a) one fixed-fee review before public launch; (b) a retainer; (c) none.
- **Recommendation:** (a), chosen by 18 Jan, briefed with the legal pack (B37) and `docs/product/08`, `12`, `16`, `17`. Ask also about: holding money and licensing, cross-border hosting, retention periods marked [A] in `02`, call recording (V1), alcohol advertising.
- **By:** 18 Jan.

#### 20. Regulator registration and the written risk acceptance
- **Recommendation:** register as a data controller before public launch (file by 15 Mar). Sign and date the risk acceptance for vendor and public-source data and keep it in the company files, not in git.
- **By:** 15 Mar.

#### 21. Booking desk for the beta
- **Options:** (a) the founder and the curator, Thu–Sat 5pm–midnight; (b) hire a part-timer; (c) no desk, do-it-yourself fallbacks only.
- **Recommendation:** (a) for March; review after two weekends.
- **By:** 22 Feb.

#### 22. First partner conversations
- **Recommendation:** as `docs/product/15` Q18 and Q8: a reservations partner, the ticketing companies, a ride app, 20–30 hotels, and affiliate applications. None block the build. Start in January so answers exist by launch.

### Standing decisions the build assumes (say no if any is wrong)

| # | Assumption | Where it shows |
| --- | --- | --- |
| S1 | Tilly never acts on money or a booking without a tap, enforced in code. | `01` 6.4, `03` |
| S2 | We never hold customer money. | `03` section 9 |
| S3 | Auto-publish stays at 0.90 for the first three months. | `03` section 10 |
| S4 | One active booking request per Plan; no asking two venues at once. | `03` section 8 |
| S5 | A user's own "they said yes" does not earn the "Booked with Tonightly" mark. | `03` 8.5 |
| S6 | Audit rows for bookings and payments are kept 7 years, subject to the lawyer. | `02` |
| S7 | Production personal data never sits on `jenga-cloud`. | `01` section 4 |
| S8 | No paid Google Maps Platform use at MVP; travel time by distance. | `01`, decision 4 |
| S9 | Tests and fixtures use only made-up people and venues. | `06` |
| S10 | `main` moves only on the Mac, after review, in merge trains. | `05` |
