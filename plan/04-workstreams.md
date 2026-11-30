# 04. Workstreams B07 to B41

Version 1, 29 Nov 2026. B01–B06 are already running (`TRACKER.md`, `briefs/`). Each outline below becomes a brief in `briefs/` when it is launched. The orchestrator adds a row to `TRACKER.md` at launch.

## How to read an outline

| Field | Meaning |
| --- | --- |
| Owns | The only folders the workstream may write. Anything else is a one-line request to the integrator. |
| Needs | Workstreams that must be **merged** first, unless it says "contract", which means it can start from the written contract (`plan/02`, `packages/contracts`) and mocks. |
| Model | The builder's model. Reviewers use Opus unless Fable is named. |
| Runs | Mac, server (`jenga-cloud`, branch `oracle/tonightly-<task>`), or cloud (the cloud prefix in the repo rules file). |
| Size | Agent-days of building: one session working a full day. Reviews and fixes add about a third. |
| Rounds | The cap on review rounds: small 1, normal 2, large 3, high-risk 4. Stop as soon as a round finds no blocker or major issue. Minor items go to the open items list. |

Every outline also carries the rules at the end of `00-BUILD-PLAN.md`, and "done" always includes: tests and `pnpm check` green, a README in the owned folder, a status note, the branch pushed.

## Summary

| ID | Workstream | Owns | Needs | Model | Runs | Size | Rounds |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B07 | Merge train 1 | workspace root files | B01–B06 pushed | Opus | Mac | 2 | 2 |
| B08 | Schema v1, row-level security, audit tables | `supabase/` | B01 | Opus; Fable reviews | Server | 4 | 4 |
| B09 | API, worker and sign-in | `apps/api/` (core), `packages/contracts/` | B08 (contract) | Opus | Server | 6 | 3 |
| B10 | Design system in code | `packages/ui-native/`, `packages/ui-web/`, then `packages/tokens/` | B01 tokens; `design/` committed | Opus | Cloud | 5 | 3 |
| B11 | Maps, areas and travel time | `packages/geo/` | — | Opus | Cloud | 2 | 2 |
| B12 | Mobile shell, sign-in, onboarding | `apps/mobile/` shell, `features/onboarding/` | B07, B10; B09 (contract) | Opus | Cloud + Mac check | 3 | 3 |
| B13 | Mobile: Tonight, Explore, map, place and event pages | `features/tonight,explore,place,event/` | B12, B25 (contract) | Opus | Cloud + Mac check | 5 | 3 |
| B14 | Mobile: Plan, Pitch, Huddle, It's on, booking | `features/plan/` | B12, B09 | Opus | Cloud + Mac check | 6 | 3 |
| B15 | Mobile: Ask and Tilly chat | `features/ask/` | B12, B28 (contract) | Opus | Cloud + Mac check | 3 | 2 |
| B16 | Mobile: the night and Square up | `features/night/` | B14, B23, B24 (contract) | Opus | Cloud + Mac check | 4 | 3 |
| B17 | Mobile: Takes, Seen, profile, settings, privacy | `features/takes,seen,me,activity,settings/` | B12, B30 (contract) | Opus | Cloud + Mac check | 5 | 3 |
| B18 | Web app (consumer) | `apps/web/app/(consumer)/`, `apps/web/src/consumer/` | B07, B10, B09 | Opus | Server | 6 | 3 |
| B19 | Guest vote page and party RSVP | `apps/web/app/(guest)/` | B09, B10 | Opus | Server | 3 | 3 |
| B20 | Venue web page | `apps/web/app/(venue)/` | B09, B10 | Opus | Server | 3 | 2 |
| B21 | Admin console and verification queue | `apps/admin/` | B08, B02 merged | Opus | Server | 5 | 3 |
| B22 | WhatsApp go-live | `services/whatsapp/` (after B06), `apps/api/src/modules/whatsapp/` | B06, B09 | Opus | Server | 3 | 3 |
| B23 | M-Pesa Daraja (sandbox) and Square up | `services/payments/` | — (contract) | Opus; Fable reviews | Cloud | 4 | 4 |
| B24 | Notifications | `services/notify/` | B09 (contract) | Opus | Cloud | 3 | 2 |
| B25 | Search index, feeds and ranking v1 | `packages/ranking/`, own migration files | B08 | Opus | Server | 5 | 3 |
| B26 | Discovery go-live | `services/discovery/` (after B02) | B02, B08 | Opus | Server | 5 | 3 |
| B27 | Vendor import adapter and kill switch | `services/vendor-import/` | B08, B26 (contract) | Opus; Fable reviews | Server | 3 | 4 |
| B28 | Tilly go-live | `services/agents/` (after B04), `apps/api/src/modules/ask/` | B04, B09, B25 | Opus | Server | 5 | 3 |
| B29 | Booking agent end to end | `services/agents/src/booking/`, `apps/api/src/modules/bookings/`, `tests/fake-venues/` | B22, B28 | **Fable** | Server | 5 | 4 |
| B30 | Takes, trust and moderation | `apps/api/src/modules/takes/`, `services/trust/` | B09 | Opus | Server | 4 | 3 |
| B31 | Parties and event submission | `apps/api/src/modules/parties/`, `modules/submissions/` | B09 | Opus | Server | 3 | 2 |
| B32 | Warehouse and analytics | `services/warehouse/`, `packages/analytics/` | B08 | Opus | Server | 4 | 2 |
| B33 | Test harness, fixtures and end-to-end | `packages/fixtures/`, `tests/` | — (starts now), then every flow | Opus | Cloud, then Mac | 5 | 2 |
| B34 | CI/CD and environments | `.github/`, `infra/` | B07 | Opus | Mac | 3 | 2 |
| B35 | Release, monitoring and runbooks | `infra/monitoring/`, `docs/runbooks/` | B34 | Opus | Server | 2 | 2 |
| B36 | App store accounts, builds and listings | `apps/mobile/eas.json`, `store/` | B12; founder's accounts | Opus | Mac | 3 | 2 |
| B37 | Privacy and legal pack, data rights | `docs/legal/`, `apps/api/src/modules/privacy/` | — (docs start now); B09 for the endpoints | Opus | Cloud, then server | 3 | 3 |
| B38 | Seed content and ops set-up | `ops/` | B21, B26 | Opus + curator | Server | 3 | 2 |
| B39 | Security review and hardening | Read-only; fixes go to owners | M3 | **Fable** | Mac | 3 | 4 |
| B40 | Performance and low-data pass | Read-only; fixes go to owners | M3 | Opus | Mac + server | 3 | 2 |
| B41 | Beta readiness sweep | `plan/readiness/` | M5 | Opus; Sonnet checkers | Mac | 3 | Until clean |

Total: about **134 agent-days** of building, about **180** with reviews and fixes.

---

## B07. Merge train 1

- **Goal:** `main` holds the skeleton, Huddle engine, Tilly service, WhatsApp gateway, discovery pipeline and landing site as one working monorepo.
- **Scope:** follow the order in `TRACKER.md`: B01, then B03, B04 and B06 (add each to the workspace: package names `@tonightly/*`, shared TypeScript and lint config, `turbo` tasks), then B02 (its SQL is handed to B08 as input, not copied in by hand), then B05 (switch its copied tokens to `packages/tokens`).
- **Owns:** root files only (`package.json`, `pnpm-workspace.yaml`, `turbo.json`, shared config). No feature code.
- **Needs:** each branch pushed and reviewed.
- **Done:** `pnpm install && pnpm check` green on the Mac; Python tests green for `services/discovery` and `services/ingest`; the web map shows Nairobi; every package builds; `TRACKER.md` updated with merge commits.

## B08. Schema v1, row-level security, audit tables

- **Goal:** the database in `plan/02-data-model.md`, safe by default.
- **Scope:** migrations for every table in `02`; history triggers; the vote-totals view; row-level security policies from `01`, section 6.2; append-only audit tables with hash chaining; `app_config` with launch values from `03`; purge-by-source, retention sweep, account deletion and export as SQL functions or jobs; seed for cities, areas (from B11 when ready), categories and tags; B02's queue and history SQL folded in; B05's `waitlist`.
- **Owns:** `supabase/`.
- **Needs:** B01's schema v0.
- **Done:** `supabase db reset` builds from zero; a policy test for every table that tries each wrong role and fails; the purge drill passes on fixture data; Fable review of policies and audit design finds no blocker or major.
- **Note:** from this point other workstreams add **new** migration files only, named with their ID (`…_b25_search.sql`). Nobody edits another workstream's migration.

## B09. API, worker and sign-in

- **Goal:** one service for every rule-carrying write, with phone sign-in.
- **Scope:** `apps/api` with a module folder per domain and a typed contract in `packages/contracts` (request and response schemas shared with the apps). Core modules: auth (phone one-time code through an SMS send hook with a mock provider; Google and Apple sign-in; guest accounts; staff roles), users and profiles, consents, crews, plans, availability, private needs, pitches, votes, plan lock (calls `huddle-engine`), plan chat, saves, follows, places and events (reads beyond what row-level security covers), approvals (`user_approvals` and the tool gate helper). The worker entry point with the Postgres job queue and the `job_timers` sweep: deadlines, nudges, auto-lock. Rate limits. Realtime channels for plan totals. Health and version endpoints.
- **Owns:** `apps/api/` except the module folders owned by B22, B28, B29, B30, B31, B37; the route table (others ask for one line).
- **Needs:** B08's tables; starts from the contract.
- **Done:** contract tests for every endpoint; an integration test that plays a whole Plan (create, join as guest, answer, pitch, vote, deadline, lock) against a real local database; sign-in works with the mock SMS provider and has the limits in `01`; no endpoint returns another member's private needs or vote (tests prove it).

## B10. Design system in code

- **Goal:** one look on app and web, built from `brand/` and the `design/` prototype.
- **Scope:** `packages/ui-native` (React Native) and `packages/ui-web` (React + CSS variables): type, colour, spacing, light and dark themes; buttons, inputs, chips, cards (place, event, Take, plan), badges and labels (Verified, Found, Unconfirmed, Claimed, source and "checked" line), sheets, tabs, avatar stack, vote buttons and swipe card, time-range slider, countdown, tracker steps, empty and error states with the brand copy, Tilly's avatar and message bubble, illustrations as SVG, icons (Phosphor plus the custom set). A gallery page for each kit. Accessibility: labels, contrast, text scaling, large tap targets.
- **Owns:** `packages/ui-native/`, `packages/ui-web/`; takes over `packages/tokens/` from B01 after merge train 1.
- **Needs:** `brand/tokens.json`; the `design/` prototype committed to `main` (it is still local on the Mac).
- **Done:** every component has a story in the gallery in light and dark; contrast checks pass AA; snapshot tests; the founder's taste review on the Mac passes.

## B11. Maps, areas and travel time

- **Goal:** Nairobi areas and a fair travel estimate without a paid API.
- **Scope:** area polygons for Nairobi from open data (the nine launch areas first, then the rest); point-to-area lookup; a MapLibre style in brand colours for light and dark; a travel-time estimator from straight-line distance with road and time-of-day factors (weekday rush, weekend night), exposed as `estimateMinutes(from, to, at)`; a plan for a Kenya tile file in object storage; an interface so a routing engine can replace the estimator in V1.
- **Owns:** `packages/geo/`.
- **Done:** tests on 30 known Nairobi trips land within a stated error band; the style renders in the web gallery; the README states the limits honestly.

## B12. Mobile shell, sign-in and onboarding

- **Goal:** the app opens, signs in and onboards in under 60 seconds.
- **Scope:** navigation with the five tabs (Tonight, Explore, Plan, Activity, Me); route files as one-line re-exports into `src/features/*` with a stub per flow so later workstreams never touch the router; API client and session; first-open moment; sign-in (phone and code, Google, Apple, skip); persona start; allergies; diet and faith; taste picks; consents asked in context; offline banner; error boundary; `track()` wired.
- **Owns:** `apps/mobile/app/`, `apps/mobile/src/shell/`, `apps/mobile/src/features/onboarding/`.
- **Needs:** B07, B10; B09 by contract.
- **Done:** component tests; Expo web preview on port 5181 checked by the builder; Maestro flow F-1 passes on the iOS simulator and an Android emulator on the Mac; app size and cold start measured.

## B13. Mobile: Tonight, Explore, map, place and event pages

- **Goal:** the hub in the hand.
- **Scope:** screens 8, 10–19 in `docs/product/11`: Tonight home with the Ask bar entry, Tonight strip, For You and Seen tabs; Explore with search, chips, filters, map and card carousel; feed screens; Right Now; place page (ratings by source, freshness line, tabs, actions, report a problem); menu with "my allergies"; event page with Get tickets and Plan this; low-data image handling.
- **Owns:** `apps/mobile/src/features/tonight/`, `explore/`, `place/`, `event/`.
- **Needs:** B12; B25 by contract.
- **Done:** Maestro flows F-2 and F-3; every card shows source and "checked"; lists stay smooth on a low-end Android profile.

## B14. Mobile: Plan, Pitch, Huddle, It's on, booking

- **Goal:** the core loop on the phone.
- **Scope:** screens 21–32: new plan, invite (recents, Crews, contacts with on-device hashing, keycode, WhatsApp share), plan home with status steps and chat, availability with the range slider, private needs, pitch with the counter and Tilly's picks, vote list and swipe, deciding moment, It's on screen with reasons, booking sheet and tracker, call script, "message the venue yourself", re-plan and quick re-vote. Live totals through Realtime. "Can't make it" on every screen.
- **Owns:** `apps/mobile/src/features/plan/`.
- **Needs:** B12, B09.
- **Done:** Maestro flows F-4 and F-5 with three simulated members; a test that no private answer appears on a shared screen; works after going offline and back.

## B15. Mobile: Ask and Tilly chat

- **Goal:** ask anything, by text or voice.
- **Scope:** the Ask bar and results screen with streaming, the "searching the web" row, labels, follow-up chips, "Wrong or missing?"; Tilly chat with cards and buttons; voice input; forward or upload a poster; caps and budget-breaker messages.
- **Owns:** `apps/mobile/src/features/ask/`.
- **Needs:** B12; B28 by contract.
- **Done:** Maestro flow F-6 against the fixture provider; microphone consent asked at first use only.

## B16. Mobile: the night and Square up

- **Goal:** the Plan card runs the night.
- **Scope:** plan card (where, when, who, booking code, directions, parking), calendar file, reminders view, share my plan with a trusted contact, ride links, home-safe check, Square up calculator with "pay the organiser" and mark-as-paid, the STK Push screens behind a flag, offline plan card, morning-after Take prompt.
- **Owns:** `apps/mobile/src/features/night/`.
- **Needs:** B14; B23 and B24 by contract.
- **Done:** Maestro flow for the night; the plan card opens in flight mode; money screens show amount, payee and what happens next before any tap.

## B17. Mobile: Takes, Seen, profile, settings, privacy

- **Goal:** reviews in 20 seconds and a profile worth having.
- **Scope:** Take composer (overall, tags, criteria, photos, voice note with transcript beside the draft), Takes list with network and public views, reactions, comments under the "only the author replies" rule, Seen feed, profile tabs, saves and collections, Crews list, Activity, settings (interests, notifications per type, language, low-data), privacy (who sees what, consents, download my data, delete account), report and block.
- **Owns:** `apps/mobile/src/features/takes/`, `seen/`, `me/`, `activity/`, `settings/`.
- **Needs:** B12; B30 by contract.
- **Done:** Maestro flows F-7 and F-9; the delete-account path works end to end on staging.

## B18. Web app (consumer)

- **Goal:** the core loop and the hub on the web, and pages search engines can read.
- **Scope:** web parity for: sign-in, Tonight, Explore, search, map, place and event pages (server-rendered, with structured data and share cards), Ask, the full Plan flow, plan card, Square up calculator, profile basics, privacy settings. Not on web at MVP: Take composer with voice, contacts invite, swipe mode gestures beyond a simple version.
- **Owns:** `apps/web/app/(consumer)/`, `apps/web/src/consumer/`.
- **Needs:** B07, B10, B09.
- **Done:** Playwright flows for F-2, F-3, F-4; page weight budgets met; works on a low-end Android browser profile.

## B19. Guest vote page and party RSVP

- **Goal:** a friend taps a WhatsApp link and votes in under a minute, with nothing to install.
- **Scope:** W1–W4: invite landing with the plan summary and share card, name and phone, one-time code, light plan home (availability, private needs, pitch, vote, It's on, plan card), one "get the app" prompt after the lock. Party invite page: details, RSVP, questions, address only after acceptance, 18+ confirmation.
- **Owns:** `apps/web/app/(guest)/`.
- **Needs:** B09, B10.
- **Done:** first load under 300 KB; Playwright flow on a throttled 3G profile completes in under 60 seconds of user time; link expiry and "approval needed" settings honoured; the link preview looks right in WhatsApp.

## B20. Venue web page

- **Goal:** a venue claims its page and keeps it right, on a phone.
- **Scope:** V1–V8: claim landing, verify (code, site link, documents upload), venue terms including the WhatsApp booking opt-in, listing editor with a checklist, menu upload and extraction review with allergens per dish, read-only bookings from Plansy, Takes with one reply each, remove or correct.
- **Owns:** `apps/web/app/(venue)/`.
- **Needs:** B09, B10; the claim and opt-in endpoints in B09 and B22.
- **Done:** Playwright flow F-10; an edit publishes at once and resets the freshness date; the opt-in writes `venue_messaging_optins` with evidence.

## B21. Admin console and verification queue

- **Goal:** the curator can keep the hub true in 30 hours a week.
- **Scope:** X1–X11: verification queue with source and fields side by side, evidence highlighted, approve, edit, merge, reject, urgency sort, keyboard shortcuts; place editor with field history and merge or split; events editor and the recurring table; claims; moderation; takedowns with the 24-hour countdown; agent log and pause switches; bookings desk; data quality; cost dashboard with breakers; sources with risk tier, reliability, opt-outs, vendor switches and the review-text switch per market. Staff sign-in and roles.
- **Owns:** `apps/admin/`.
- **Needs:** B08; B02 merged.
- **Done:** Playwright flow F-11; a curator can clear 60 fixture items in an hour; every admin action is logged; no sensitive profile data is shown anywhere.

## B22. WhatsApp go-live

- **Goal:** B06's gateway running on real numbers inside Meta's rules.
- **Scope:** mount the webhook in the API and the sender in the worker; store messages, contacts and opt-ins in the schema; the template pack ready for the founder to submit (names, categories, wording, samples); test-number set-up notes; scope-guard evals; the cost meter feeding `budget_days`; poster intake into `event_submissions`; STOP handling end to end; a checklist for the written use-case confirmation.
- **Owns:** `services/whatsapp/` after B06 merges; `apps/api/src/modules/whatsapp/`.
- **Needs:** B06, B09; the founder's Meta account and numbers for the live step.
- **Done:** the simulator and the Meta test number both play a whole Plan; signature checks and replay protection tested; the WhatsApp scope suite passes; templates approved (founder step) before M4.

## B23. M-Pesa Daraja (sandbox) and Square up

- **Goal:** money rules built and proven before any live money.
- **Scope:** Square up maths (even, custom, by item, tip, rounding to whole shillings); the payment-provider interface; a Daraja sandbox adapter (STK Push, callback, status query, reversal) with recorded fixtures; `payment_intents` logic for every rule in `03`, section 9.3; refund states and the table in 9.4; nightly reconciliation; a mock provider for local use.
- **Owns:** `services/payments/`.
- **Needs:** nothing to start (cloud, fixtures); the founder's Daraja portal login for live sandbox runs.
- **Done:** a test per rule D1–D12 and per refund row; a sandbox run recorded; no code path can start a payment without an approval (test proves it); Fable review clean.

## B24. Notifications

- **Goal:** the right message, on the right channel, never too many.
- **Scope:** one `send()` used by everything; channel choice (push first; WhatsApp utility for day-of messages to people who opted in; SMS only for sign-in codes); consent checks; the limits (1 push a day, 5 a week, quiet hours 23:00–09:00 except tonight's Plan); per-type switches; templates in the brand voice; Expo push with receipts; the schedule for reminders, nudges, the Thursday ideas, favourite-place and new-near-you alerts; suppression reasons logged.
- **Owns:** `services/notify/`.
- **Needs:** B09 by contract.
- **Done:** tests for every limit and quiet-hour case; a dry-run tool that shows what a user would get this week.

## B25. Search index, feeds and ranking v1

- **Goal:** search and every MVP feed, fast, from Postgres.
- **Scope:** search columns and indexes (full text, trigram, vector, geo); the search function with filters from `docs/product/03` (B1–B4) and hard limits; embeddings job behind the provider interface; feed queries and scores from `docs/product/05` for Seen (friends), For You (basic), Nearby, Trending (simple), collections, Right Now, Events tonight, New this week, Opening soon, This weekend, Business this month, Deals; weights in `app_config`; taste vector from onboarding picks; mix rules.
- **Owns:** `packages/ranking/`; migration files named `b25`.
- **Needs:** B08.
- **Done:** p95 under 300 ms on 10,000 places and 5,000 events on the server; tests that hard limits always filter; relevance checks on 50 Nairobi queries; cold-start behaviour as specified.

## B26. Discovery go-live

- **Goal:** B02's pipeline running every night on live sources into the real queue.
- **Scope:** scheduler with the cadences in `docs/product/16`; the database writer (candidates, queue, live tables, `place_field_values`); model-backed extraction through the provider interface with the tool-less contract; poster-to-event; freshness re-checks for sold out, cancelled and moved; spot-check sampling; source and city breakers; opt-out checks before fetch and publish; run logs and cost per source; Luma and other iCal feeds, schema.org markup from a seed list, generic iCal and RSS, submissions.
- **Owns:** `services/discovery/` after B02 merges.
- **Needs:** B02, B08; a model key for live extraction.
- **Done:** a nightly run on staging for 7 days with a report (found, auto-published, queued, held, errors, cost); the extraction suite passes; robots rules and rate limits honoured (tests); no personal data stored (a scan proves it).

## B27. Vendor import adapter and kill switch

- **Goal:** the founder's bought data goes in cleanly and can come out in one step.
- **Scope:** one import interface with a plug-in per vendor output format; mapping to our fields with licence class `vendor`; reviewer names, photos, IDs and links stripped at the door; excerpts cut to 300 characters and 5 per place; the review-text switch per market; the source on/off flag; the monthly refresh for ratings and counts with jump detection; match to existing places through de-dup; the purge drill.
- **Owns:** `services/vendor-import/`.
- **Needs:** B08; B26's writer by contract. The founder buys and delivers the file or key; the workstream never signs up, and never builds a scraper.
- **Done:** import of a made-up 500-venue file; the purge removes every vendor row and no place page breaks; with the text switch off no excerpt is served; Fable review of provenance and purge clean.

## B28. Tilly go-live

- **Goal:** the Ask bar answers from real data and the live web, within budget.
- **Scope:** plug the real model provider and tiers; real tools (our search from B25, web search, page reader, travel estimate, queue insert); the streaming Ask endpoint; caches; per-user caps and company breakers wired to `usage_counters` and `budget_days`; speech-to-text; the suggest agent calling `huddle-engine`; the Take helper; the eval set grown to the sizes in `03`, section 6; the tier bake-off report.
- **Owns:** `services/agents/` after B04 merges (except `src/booking/`); `apps/api/src/modules/ask/`.
- **Needs:** B04, B09, B25; keys for the model, search and page reader.
- **Done:** all fixture suites pass; a live weekly run passes under the $5 cap; level-1 answers under 3 seconds and level-2 under 15 on staging; the breaker demo works (trip it, see data-only answers).
- **Open models first (founder decision #33):** every tier defaults to an open-weight model on a cheap host or our server; the bake-off uses the candidates and rules in `03`, section 1a; a closed model is only a control, and is used for a job only if every open candidate fails a hard rule there and Nilay says yes. The booking-reply reader needs zero false "confirmed" on the 300-reply set before an open model reads replies; otherwise rules plus the human desk. The owner folder stays the same, and code still names tiers (S, L, STT, EMB), never models: hosts and models are config.

## B29. Booking agent end to end

- **Goal:** the state machine in `03`, section 8, exactly, on the real gateway.
- **Scope:** every state, timer, retry and reply rule; the approval gate; routes for venues not opted in; re-plan hand-off to the Huddle engine; the human-desk hand-off; `booking_events`, `booking_messages`, `agent_actions`; a sandbox of 40 scripted fake venues that reply over the gateway simulator; time-travel tests for every timer.
- **Owns:** `services/agents/src/booking/`, `apps/api/src/modules/bookings/`, `tests/fake-venues/`.
- **Needs:** B22, B28.
- **Done:** the booking simulation and reply-reading suites meet their pass marks; zero sends without an approval; a live run on the Meta test number with a team phone playing the venue; four review rounds allowed, stop when clean.

## B30. Takes, trust and moderation

- **Goal:** reviews people can trust.
- **Scope:** Take create, edit and delete with the limits (5 a day, 1 per venue per 30 days); criteria by venue type; tags and custom tags; photos; verification levels (booking, location check storing only the result); weights and `place_stats`; reactions; comments rule; venue replies; trust score v0; fake-review patterns v0; reports, the moderation queue, auto-hide for phone numbers, notices and one appeal.
- **Owns:** `apps/api/src/modules/takes/`, `services/trust/`.
- **Needs:** B09.
- **Done:** tests for every limit and weight; owners and staff cannot review their own venue; ratings under 5 Takes show "New on Plansy".

## B31. Parties and event submission

- **Goal:** a private party page and a way for anyone to send us an event.
- **Scope:** party create, RSVP, hidden address until acceptance, questions, 18+ gate, host messages, 90-day guest-list deletion; submit an event or a missing place by form or poster, with extracted fields for the submitter to check, into the queue.
- **Owns:** `apps/api/src/modules/parties/`, `apps/api/src/modules/submissions/`.
- **Needs:** B09.
- **Done:** private parties never appear in search, feeds, Ask or the warehouse (tests); flows F-8 pass with B19's page.

## B32. Warehouse and analytics

- **Goal:** history we own, and the numbers the founder checks every Monday.
- **Scope:** `packages/analytics` with a typed `track()` for every event in the tracking plan; the nightly export to Parquet with pseudonymous IDs; dimensions, facts and marts from `02`, section 13; deletion and source-purge propagation; the weekly source-reliability update; a metrics notebook or page for the scorecard in `docs/product/13`.
- **Owns:** `services/warehouse/`, `packages/analytics/`.
- **Needs:** B08.
- **Done:** a rebuild from zero on fixture data; row-count checks; a test that no name, number or exact coordinate reaches a Parquet file; marts feed the admin dashboards.

## B33. Test harness, fixtures and end-to-end

- **Goal:** one made-up Nairobi everyone tests against, and flows that prove the product works.
- **Scope:** `packages/fixtures`: 300 made-up venues across the nine areas, 150 events, 30 people with varied limits, 6 Crews, sample Plans at every stage, sample posters and pages, venue replies. A seed command. Maestro flows (mobile) and Playwright flows (web, guest, venue, admin) for F-1 to F-12. The fake SMS, WhatsApp, model and payment providers wired for tests. The eval runner in CI.
- **Owns:** `packages/fixtures/`, `tests/`.
- **Needs:** nothing for fixtures (start now); each flow as it merges.
- **Done:** the seed builds a full demo on staging; the suite runs in CI on every merge train; a flaky test is fixed or removed within a day.

## B34. CI/CD and environments

- **Goal:** every branch checked, staging always current.
- **Scope:** GitHub Actions on Linux runners: lint, types, unit tests, Python tests, policy tests against a throwaway database, a secret scan, fixture evals; caching to stay inside the free allowance; staging deploy after each merge train (web host, containers on the server, migrations); environment files and `.env.example` complete; the three-environment set-up in `01`, section 5.
- **Owns:** `.github/`, `infra/`.
- **Needs:** B07.
- **Done:** a pull request shows green or red in under 10 minutes; staging updates within 15 minutes of a merge; a rollback is one command and is tested.

## B35. Release, monitoring and runbooks

- **Goal:** we know when it breaks and what to do.
- **Scope:** error tracking in app, web and API; uptime checks; alerts for budget breakers, queue backlog, takedown clocks, webhook failures and job lag; database backups and a restore drill; runbooks: number suspended, vendor purge, breach, payments stuck, model provider down, store rejection; the release checklist and version scheme; over-the-air update policy for the app.
- **Owns:** `infra/monitoring/`, `docs/runbooks/`.
- **Needs:** B34.
- **Done:** a restore drill done and timed; each runbook walked through once on staging.

## B36. App store accounts, builds and listings

- **Goal:** test builds on real phones by 1 Feb; store-ready by 15 Mar.
- **Scope:** build profiles (development, preview, production); app identifiers; icons and splash from `brand/logo/`; permission strings in plain words; internal testing tracks; store listing text, screenshots from the fixture demo, privacy labels and data-safety forms drafted from B37; age rating answers; the reviewer's demo account and notes; a check of current store rules for new accounts.
- **Owns:** `apps/mobile/eas.json`, `apps/mobile/app.config.*`, `store/`.
- **Needs:** B12; the founder's Apple, Google and Expo accounts.
- **Done:** an iOS and an Android test build installed on the founder's phones; listings ready to paste; nothing submitted without his yes.

## B37. Privacy and legal pack, data rights

- **Goal:** everything the lawyer and the regulator need, and the data rights working.
- **Scope:** drafts in plain English: privacy notice, terms of use, venue terms (including "ads never change reviews" and the booking opt-in), community rules, takedown policy, cookie note, consent wording per type with versions, record of processing, impact assessments for location, contacts, discovery and vendor data, live search, voice notes and payments, the breach plan, a risk-acceptance template for the founder, the regulator registration checklist. Then the endpoints: export, delete, correct, withdraw consent.
- **Owns:** `docs/legal/`, `apps/api/src/modules/privacy/`.
- **Needs:** nothing for the drafts (start now); B09 for the endpoints.
- **Done:** the pack is ready to send to the lawyer by 18 Jan; export and delete pass automated tests; every consent in the app matches a wording version in the pack. Drafts are marked "not legal advice".

## B38. Seed content and ops set-up

- **Goal:** the hub looks alive on day one of the beta.
- **Scope:** tools and data files for: the 12 curated collections, the recurring-events table, the source list with risk tiers and schedules, the curated account list (business handles only), partner hotel offers, business-event sources, the top-500 venue checklist with progress tracking, "You're on Plansy, claim it free" message drafts. The curator does the checking; the agent builds the tools and first drafts.
- **Owns:** `ops/`.
- **Needs:** B21, B26.
- **Done:** by 28 Feb: 500 venues hand-checked, 12 collections live, the recurring table filled for 2027, 20 venues opted in (founder and venue lead).

## B39. Security review and hardening

- **Goal:** no way to read someone else's data, book or pay without a tap, or be steered by outside text.
- **Scope:** a read-only review of row-level security, the API's authorisation, the approval gate, webhooks, secrets, uploads, admin access, rate limits, dependency risks and the injection suite; a short attack exercise against staging; findings filed to owners; re-test after fixes.
- **Owns:** nothing (writes a report in `plan/readiness/`).
- **Needs:** M3.
- **Done:** no open blocker or major; the report lists what was tried.

## B40. Performance and low-data pass

- **Goal:** fast on a mid-range Android on 3G.
- **Scope:** measure and fix through the owners: app size under 40 MB, first screen under 3 seconds, guest page under 300 KB, image sizes, list performance, API p95, query plans, offline behaviour, crash-free rate.
- **Needs:** M3.
- **Done:** the guardrail metrics in `docs/product/13` are met on the test devices, with numbers in the report.

## B41. Beta readiness sweep

- **Goal:** "ready" said only once it is true.
- **Scope:** the matrix in `06`: every screen for every role on the founder's link, on a phone and a browser, light and dark, with screenshots; every flow F-1 to F-12 by hand once; the takedown and purge drills; the launch checklist.
- **Owns:** `plan/readiness/`.
- **Needs:** M5.
- **Done:** a round with no blocker or major; the founder walks the core loop himself and says yes.
