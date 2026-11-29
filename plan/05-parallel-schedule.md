# 05. Parallel schedule

Version 1, 29 Nov 2026. `TRACKER.md` at the repo root is the live list of workstreams, branches, owned folders and status; the orchestrator keeps it. This file is the plan it follows. When they differ, fix this file or the tracker the same day.

## 1. Where sessions run

| Place | Limit | Good for | Not for |
| --- | --- | --- | --- |
| **Mac** | 2 build or check sessions beside the lead (the Mac lags under more) | `main`, merge trains, reviews, design, phone simulators and Maestro, store builds, the founder's taste checks | Heavy batch jobs, long builds |
| **Server `jenga-cloud`** | **6 sessions**, 4 cores, no GPU | Anything that needs Docker, the database, Python, long-running services, staging | Phone simulators; more than 6 sessions; heavy batch jobs while 4 or more sessions build |
| **Cloud sessions** | About 6 at once [A]; no shared database, no Docker assumed | Stand-alone packages with fixtures: engines, UI kits, feature folders with mocks, documents | Anything that needs the real database or another unmerged package |

Every session is visible in the desktop and phone app and can be replied to. No headless runs.

## 2. Rules that stop two writers touching the same file

1. **One owner folder per workstream** (section 3). A session writes only there.
2. **Shared files have one writer:**

| File | Only writer | How others change it |
| --- | --- | --- |
| `main` | The integrator, on the Mac | A pushed branch and a review |
| Root `package.json`, `pnpm-workspace.yaml`, `turbo.json`, shared config | Integrator (B07, then B34) | A line in the branch's hand-over note |
| `pnpm-lock.yaml` | Integrator | Branches may change it locally; at merge the integrator regenerates it. Nobody resolves lock conflicts by hand |
| `apps/api` route table | B09 | One line requested in the hand-over note |
| `apps/mobile/app/` (router) | B12 | Each flow has a stub from day one; flows fill `src/features/<flow>/` only |
| `apps/web/app/layout` and shared web config | B18 | Route groups `(consumer)`, `(guest)`, `(venue)` have their own layouts |
| `.env.example` at the root | Integrator | Each folder keeps its own `.env.example`; the root one is assembled at merge |
| `TRACKER.md`, root `STATUS.md` | Orchestrator | Branches write status at the top of their own README |
| `plan/` | Architect | Requests through the lead |

3. **Migrations are append-only.** After B08 lands, a workstream that needs schema adds a **new** file in `supabase/migrations/` with its ID in the name (`<timestamp>_b25_search.sql`). Nobody edits a file they did not create. The integrator fixes the order at merge and may rename a timestamp before it reaches `main`, never after.
4. **Contracts before code.** Cross-package calls go through `packages/contracts` (API shapes) and `packages/core` (domain types). A workstream that needs a change proposes it in its hand-over note; B09 or the integrator applies it. Until then it codes against a local mock.
5. **Continuation, not sharing.** Where a later workstream extends an earlier one's folder (B22 after B06, B26 after B02, B28 after B04, B10 taking `packages/tokens` after B01), it starts only **after** the earlier one is merged, so the folder still has one writer at a time.
6. **Fixtures are read-only** for everyone except B33. Need a new made-up venue or person? Ask B33.

## 3. Owner folders

| Folder | Owner | Then |
| --- | --- | --- |
| Root config | B01 | B07, then B34 |
| `apps/mobile/app/`, `src/shell/`, `src/features/onboarding/` | B12 | |
| `apps/mobile/src/features/tonight/`, `explore/`, `place/`, `event/` | B13 | |
| `apps/mobile/src/features/plan/` | B14 | |
| `apps/mobile/src/features/ask/` | B15 | |
| `apps/mobile/src/features/night/` | B16 | |
| `apps/mobile/src/features/takes/`, `seen/`, `me/`, `activity/`, `settings/` | B17 | |
| `apps/mobile/eas.json`, app config, `store/` | B36 | |
| `apps/web/` skeleton | B01 | B18 |
| `apps/web/app/(consumer)/`, `apps/web/src/consumer/` | B18 | |
| `apps/web/app/(guest)/` | B19 | |
| `apps/web/app/(venue)/` | B20 | |
| `apps/admin/` | B21 | |
| `apps/site/` | B05 | |
| `apps/api/` core and route table, `packages/contracts/` | B09 | |
| `apps/api/src/modules/whatsapp/` | B22 | |
| `apps/api/src/modules/ask/` | B28 | |
| `apps/api/src/modules/bookings/` | B29 | |
| `apps/api/src/modules/takes/` | B30 | |
| `apps/api/src/modules/parties/`, `submissions/` | B31 | |
| `apps/api/src/modules/privacy/` | B37 | |
| `packages/core/` | B01 | Integrator on request |
| `packages/tokens/` | B01 | B10 |
| `packages/ui-native/`, `packages/ui-web/` | B10 | |
| `packages/huddle-engine/` | B03 | Fixes by a short follow-up session |
| `packages/geo/` | B11 | |
| `packages/ranking/` | B25 | |
| `packages/analytics/` | B32 | |
| `packages/fixtures/`, `tests/` (except `tests/fake-venues/`) | B33 | |
| `tests/fake-venues/` | B29 | |
| `services/ingest/` | B01 | B32 for warehouse reuse |
| `services/discovery/` | B02 | B26 |
| `services/vendor-import/` | B27 | |
| `services/agents/` | B04 | B28 (all but `src/booking/`), B29 (`src/booking/`) |
| `services/whatsapp/` | B06 | B22 |
| `services/payments/` | B23 | |
| `services/notify/` | B24 | |
| `services/trust/` | B30 | |
| `services/warehouse/` | B32 | |
| `supabase/` | B01 | B08; others add their own new migration files |
| `.github/`, `infra/` | B34 | `infra/monitoring/` B35 |
| `docs/legal/` | B37 | |
| `docs/runbooks/` | B35 | |
| `ops/` | B38 | |
| `plan/readiness/` | B39, B40, B41 (one file each) | |
| `design/` | D4 (Mac) | |

## 4. Ports and shared services

Preview servers use 5180–5189 only. Stop only your own PID.

| Port | Use |
| --- | --- |
| 5180 | Web app |
| 5181 | Expo web preview |
| 5182–5183 | Discovery |
| 5184 | Landing site |
| 5185 | API |
| 5186 | Admin console |
| 5187 | UI galleries |
| 5188 | Mock providers (WhatsApp simulator, payment mock, SMS mock) |
| 5189 | Spare; ask the lead |

Two sessions on the server may need the same port. Rule: one preview at a time per port; say so in the session's status line and release it when done.

**One database stack on the server.** A single local Supabase stack runs for all sessions, bound to 127.0.0.1. Each session that needs a database creates its own database inside it, named after its workstream (`tonightly_b25`), applies the migrations there and drops it when merged. Nobody resets the shared default database except B08.

## 5. The next six to start now (30 Nov – 1 Dec)

Running today: B01, B02, B05 on the server; B03, B04, B06 in the cloud; design (D4) on the Mac.

| # | Workstream | Runs | Why now | Can start without |
| --- | --- | --- | --- | --- |
| 1 | **B08** Schema v1, row-level security, audit tables | Server (session 4) | Everything hangs off it. Branches from B01's branch head as soon as schema v0 is pushed. | B01 merged |
| 2 | **B09** API, worker and sign-in | Server (session 5) | Head of the core-loop chain. Starts with `packages/contracts` from `plan/02`, then builds as B08's tables land. | B08 merged |
| 3 | **B10** Design system in code | Cloud | Every screen waits for it. Needs the `design/` prototype committed first; starts from `brand/` meanwhile. | B01 merged (uses `brand/tokens.json` directly) |
| 4 | **B23** M-Pesa Daraja (sandbox) and Square up | Cloud | Stand-alone, rule-heavy, needs a Fable review; no dependencies. | Any keys |
| 5 | **B33** Test fixtures and harness | Cloud | The made-up Nairobi that every other workstream tests against. | Any code |
| 6 | **B37** Privacy and legal pack (drafts) | Cloud | Long lead: the lawyer needs it by 18 Jan. Documents only at first. | Any code |

Next in line as slots free: **B11** maps and areas (cloud, small), then **B07** merge train 1 on the Mac the moment B01 is pushed.

Server load after this: 5 of 6 sessions. Keep the sixth free for B07's checks and staging.

## 6. Week by week

Server column never exceeds 6. "(fin)" means finishing and in review.

| Week | Dates | Mac | Server (max 6) | Cloud | Merge train (Sunday, Mac) |
| --- | --- | --- | --- | --- | --- |
| 1 | 30 Nov – 6 Dec | Lead; D4 design; **B07** | B01 (fin), B02 (fin), B05 (fin), **B08**, **B09** | B03 (fin), B04 (fin), B06 (fin), **B10**, **B23**, **B33**, **B37**, **B11** | **Train 1 (6 Dec):** B01 → B03, B04, B06 → B02 → B05. **M1** |
| 2 | 7 – 13 Dec | Lead; **B34** CI; device checks | B09, **B25**, **B21**, **B26**, **B32** | B10 (fin), B33, **B12**, **B24** | **B08 alone by Wed 9 Dec** (it unblocks the longest chain). **Train 2 (13 Dec):** B11 → B10 → B33 fixtures → B23 → B37 docs |
| 3 | 14 – 20 Dec | Lead; B34 (fin); device checks for B12 | B09 (fin), B25 (fin), B21, B26, **B19**, **B22** | **B14**, **B13**, B24 (fin) | **Train 3 (20 Dec):** B09 → B24 → B12 → B25 → B19 → B21. **M2 walking skeleton** |
| 4–5 | 21 Dec – 3 Jan | Lead (light; holidays); device checks | **B28**, **B18**, **B20**, **B30**, **B31**, B26 (fin), then **B27** | B14, B13, **B15**, **B17** | **Train 4 (3 Jan):** B26 → B22 → B32 → B14 → B13 → B20 → B31 |
| 6 | 4 – 10 Jan | Lead; **B36** builds; device checks | B28 (fin), B18, B30 (fin), **B29**, B27, **B35** | B15 (fin), B17, **B16** | **Train 5 (10 Jan):** B28 → B30 → B15 → B18 → B27 |
| 7 | 11 – 17 Jan | Lead; B36; full device pass | B29, B35 (fin), **B38**, B37 endpoints | B16 (fin), B17 (fin) | **Train 6 (17 Jan):** B29 → B16 → B17 → B35 → B37. **M3 feature-complete alpha** |
| 8–9 | 18 – 31 Jan | **B39** security review; B36 test builds | Fix sessions per owner (up to 4), B38, **B40** | Fix sessions for app features | **Trains 7, 8 (24, 31 Jan):** fixes only. Friends alpha from 18 Jan |
| 10–11 | 1 – 14 Feb | B39 re-test; store listings | B22 live numbers, B27 real import (if bought), B38 with the curator, B40 (fin), production set-up (B34) | Fix sessions | **Trains 9, 10 (7, 14 Feb). M4 (1 Feb), M5 (14 Feb)** |
| 12–13 | 15 – 28 Feb | **B41** sweep | Fix sessions | Fix sessions | **Trains 11, 12 (21, 28 Feb). M6 beta-ready** |
| 14–17 | 1 – 28 Mar | Lead; weekly release | Beta fixes (2–3 sessions) | Beta fixes | Weekly train; a tagged release each Thursday before the weekend |

Notes:

- The founder is the review bottleneck, not the agents. Each train needs about an hour of his time for taste checks; trains 3 and 6 need a half day (M2, M3).
- Weeks 4–5 are planned light for humans. Agents keep building; founder checks wait for train 4 on 3 Jan.
- Server weeks 3 to 5 sit at 6 sessions on 4 cores. If builds slow down, hold B31 and B27 (the least critical) until a slot frees.
- B25, B21, B26 and B32 need B08. They start in week 2 from B08's pushed branch once its first review round is done, and rebase onto `main` when B08 merges. B09 does the same.
- Heavy jobs (full Nairobi import, embeddings, nightly discovery, eval suites) run 00:00–06:00 server time.

## 7. Dependency chains (what blocks what)

```
B01 ─► B07 ─► B34 ─► B35
 │
 ├─► B08 ─► B09 ─► B19 ─────────────► (guest vote)
 │     │      ├─► B12 ─► B14 ─► B16
 │     │      │     ├─► B13
 │     │      │     ├─► B15
 │     │      │     └─► B17
 │     │      ├─► B18, B20
 │     │      ├─► B30, B31, B37 (endpoints)
 │     │      └─► B22 (with B06) ─┐
 │     ├─► B25 ─► B28 (with B04) ─┴─► B29 (booking, the hardest)
 │     ├─► B21 (with B02) ─► B38
 │     ├─► B26 (with B02) ─► B27
 │     └─► B32
 └─► B10 ─► every screen workstream
B03 ─► used by B09 (lock) and B28 (picks)
B23, B24, B11, B33 ─► stand-alone, merged early
M3 ─► B39, B40 ─► M5 ─► B41 ─► M6
```

Longest chain: B01 → B08 → B09 → B22/B28 → B29 → B39 → B41. It is about 30 agent-days end to end and fits the calendar with three weeks of slack before M5. Protect it: these workstreams get the first free session and the first review.

## 8. Merge train 1 in detail (how B01–B06 join)

Order from `TRACKER.md`:

| Step | Branch | What the integrator does | Check |
| --- | --- | --- | --- |
| 1 | B01 `oracle/tonightly-skeleton` | Merge first; it creates the workspace root. | `pnpm install && pnpm check`; `supabase start`; Nairobi import; web map on 5180 |
| 2 | B03 Huddle engine (cloud branch) | Add `packages/huddle-engine` to the workspace; rename to `@tonightly/huddle-engine`; point it at the shared TypeScript and lint config; keep its own tests. Map its vote type to the four stored values (`02`, section 5). | Its 40+ tests and property tests pass under `pnpm check` |
| 3 | B04 Tilly agents (cloud branch) | Add `services/agents` the same way. Replace its local Place and Event types with `packages/core`. Its mocked tools stay; real ones arrive in B28. | Tests and the 50-request eval pass on fixtures |
| 4 | B06 WhatsApp gateway (cloud branch) | Add `services/whatsapp`. Point its typed clients for the agents and the engine at the real packages. | Tests pass; the simulator plays a whole Plan |
| 5 | B02 `oracle/tonightly-discovery` | Merge `services/discovery` as a Python package beside `services/ingest`. Its SQL in `services/discovery/sql/` is **input to B08**, which writes the real migrations; it is not copied by hand. | `pytest` offline; the dry-run command on fixtures |
| 6 | B05 `oracle/tonightly-site` | Merge `apps/site`. Switch its copied tokens to `packages/tokens`. Its `waitlist` table goes into B08. | `build` passes; Lighthouse check |

Three things to settle in this train, each a small decision recorded in `07`:

1. **Vote values:** the engine and the brand say In, Maybe, Pass; scoring needs four levels. Store four (`love`, `in`, `maybe`, `pass`).
2. **Type ownership:** `packages/core` is the one home for Place, Event, Crew, Plan, Pitch, Vote and Take types. Stand-alone packages keep thin local types only where they must run alone.
3. **Queue shape:** B02's queue SQL and B04's "verification-queue insert" tool must agree with `candidates` and `verification_queue` in `02`. B08 owns the answer.

## 9. How every merge works

1. The builder pushes the branch and writes a hand-over note at the top of its README: what is done, what is stubbed, changes it needs outside its folder, how to check it.
2. A reviewer in a **different session** reviews (Opus; Fable where `04` says). Findings are graded blocker, major or minor.
3. A fixer (the builder's session, or Sonnet for small items) fixes blockers and majors. Repeat until a round finds none, within the cap. Minors go to the open items list.
4. On the Mac the integrator: fetches, rebases the branch on `main`, regenerates the lock file, applies requested one-line changes to shared files, runs `pnpm check`, Python tests, the policy tests and the end-to-end smoke flow.
5. Merge to `main` on the Mac; push `main`. Branches are kept until the founder agrees to delete them.
6. Staging deploys from `main`. The integrator checks the changed screens **on the staging link**, on a phone and a browser.
7. `TRACKER.md` gets the merge commit. `STATUS.md` gets one line.
8. Running branches rebase on the new `main` at their next commit.

Between trains, a branch may be merged alone if it unblocks the longest chain and has passed review.

## 10. If something slips

| If | Then |
| --- | --- |
| B08 or B09 is late | Screen workstreams keep building on mocks from `packages/contracts` and fixtures; M2 moves, M3 does not have to. |
| The server is overloaded | Move pure-TypeScript work (B24, B30's `services/trust`, parts of B28) to cloud sessions. |
| The weekly usage line (85%) is hit | Finish and push what is running. Launch nothing new. Next week starts with the longest chain. |
| The `design/` prototype is not ready | B10 ships components from `brand/` and `docs/product/11`; a short second pass aligns them to the prototype. |
| Meta verification drags past 1 Feb | Beta runs on the "message the venue yourself" link and call script, with the gateway on the test number; the WhatsApp booking pilot starts when templates are approved. |
| A store account is late | Beta runs on the web app and an Android test build shared directly; iOS joins when the account is ready. |
| A workstream finds its outline is wrong | It stops, writes the problem in its status note, and the lead asks the architect. It does not widen its own scope. |
