# Hand-over: Plansy orchestrator, 30 Nov 2026

From the first orchestrator session (Mac, Agency OS folder) to the next. Read this, then `CLAUDE.md`, `TRACKER.md`, `DECISIONS.md`, `plan/00-BUILD-PLAN.md`, `plan/05-parallel-schedule.md`, `plan/10-cheap-discovery-plan.md` and `design/audit/UI-AUDIT-2026-11-30.md`. Check `git log` and `TRACKER.md` before trusting anything here: state moves fast.

## The product in one paragraph

Plansy (renamed from Tonightly on 30 Nov; code, package scope `@tonightly/*`, repo name and some files still say Tonightly) is a going-out app for groups, Nairobi first, then worldwide; iOS and Android (Expo) and web (Next.js). An always-fresh hub of restaurants, bars, events, hospitality and business events found by discovery agents and checked by a curator; ask-anything search by the concierge Tilly; group decisions (Crew, Plan, Pitch, Huddle vote In/Maybe/Pass, "It's on"); Tilly books by WhatsApp with opted-in venues; M-Pesa Square up (calculator at launch); reviews (Takes). Closed beta Mon 1 Mar 2027, public launch Fri 2 Apr 2027.

## Your job

You are the orchestrator. You do not build; you launch, review, merge and track:
1. Keep every workstream moving: server sessions on `jenga-cloud`, cloud sessions, Mac agents.
2. When a branch says done: review (Opus for logic; Fable for money, security and data rules), get fixes made, merge into `main` on the Mac, make CI green, update `TRACKER.md`. Nothing may stay unmerged on a branch.
3. Run the founder's design programme (below), including the Reaper loop.
4. Bring decisions to the founder with a recommendation; record them in `DECISIONS.md`.
5. Model per task, named on every launch: Haiku for reading and status, Sonnet for checks, small fixes and merges, Opus for builds, design and reviews, Fable for the hardest rules and reviews.

## Where things stand (30 Nov, about 14:00 EAT)

- **Merged into `main`:** B01–B06, B08–B12, B18–B20, B22–B25, B30–B32, B33, B34 part 1 (CI), B37 (legal drafts), plus docs, business plan, brand v1, prototype, deck, build plan. CI on GitHub runs JS, Python, and database jobs for ingest, api, warehouse and ranking.
- **CI:** was red only on `packages/ranking/sql-tests/b25_001_rights_test.sql` check 14. The founder approved adding `plan_topic_member` (DECISIONS #1, commit 2a4b786). If later merges granted more functions to `authenticated`, the check lists them: bring each to the founder; he approved only that one.
- **Running on the server (`tmux -L orch`, windows `tn-*`, worktrees in `~/Work/state/wt/tonightly-<slug>`):** B13 `tn-m-hub`, B14 `tn-m-plan`, B15 `tn-m-ask`, B17 `tn-m-me` (mobile screens), B26 `tn-discovery-live` (told to add the plan/10 cheap pipeline), B27 `tn-vendor-import` (told: off by default, refuse to run with both vendor and a Google key). Branches `oracle/tonightly-<slug>`. They were told the user-visible name is Plansy, code names unchanged.
- **Done, not merged:** B21 admin (`oracle/tonightly-admin`): a Mac agent from the first orchestrator is merging it after CI is green.
- **Mac agents still running from the first orchestrator (they report there; it will forward their results to you):**
  - Decisions agent: CI green, merge B21, apply DECISIONS #2, #4, #10, #13, #14, #17–#20, #31, #32 in code and docs (several pushed already: "Docs: founder decisions #4, #10, #17–#20", WhatsApp weekend ideas templates).
  - Brand v2 for Plansy (`brand/v2/`: new logo, tagline, restrained palette, tokens, brand sheet, iOS-native sample screens).
  - The UI audit is DONE: `design/audit/UI-AUDIT-2026-11-30.md` (commit e0605c6). Read it first for the design programme.
- **Walkthrough session** (founder's guided tour, read-only): [local_f4af29db-3359-411a-a899-da0178c058a8]. Paused at prototype screen 10 until the redesign. It writes the founder's feedback to `docs/FOUNDER-WALKTHROUGH-2026-11-30.md` (uncommitted; it owns the file). Turn its items into work.
- **Uncommitted in the Mac checkout:** about 85 Markdown files renamed Tonightly → Plansy by another session (the founder confirmed Plansy). Commit them once no agent is mid-merge in the checkout (check `git status`; commit only those rename hunks). Also untracked `plan/09-one-week-plan.md` and `plan/10-group-loop-build-out.md` from another session: ask the founder or the walkthrough session where they came from, then renumber (plan/10 is taken by the cheap discovery plan).

## The design programme (founder's top request now)

His words: "The ui seems so cheap and nothing compared to top 10 apps ... has to be top 10 worthy ... clean modern and also native easy to use ... the powerhouse for all socials but very easy to use", and "the ui is complicated it has to feel native apple like". Order:
1. Audit: done (`design/audit/UI-AUDIT-2026-11-30.md`).
2. Brand v2 for Plansy: running (`brand/v2/`).
3. Redesign the prototype on brand v2, Apple HIG first (iOS 26), Material 3 for Android, calm screens, one action per screen, photography-led. Opus design agent. Show the founder before any code changes.
4. **Reaper loop** (the founder's standing rule, `~/Documents/Nucleus/Jenga Labs Agency OS/agency-plan/design/review/UI-REAPER.md`): after the redesign, four blind auditors (rules, data, craft, UX) find holes, fix, a fresh round, until a round finds no critical or major hole. Use Opus reviewers; give them the founder's taste rules.
5. Then rebuild the UI kits (`packages/ui-native`, `packages/ui-web`) and the built screens (B12–B20, B21, B05) on the new design, as workstreams with review and merge.

## Discovery (founder's other request)

`plan/10-cheap-discovery-plan.md` replaces the vendor-heavy plan/09: one pipeline, rules first, AI only where needed in batch, our own reader on the server, Instagram through Meta's free Business Discovery API and venue-connected accounts, Brave free credit for live search; hub under about $46 a month to May. A separate founder's-risk section lists riskier options, all off by default; nothing that logs in, uses fake accounts, rotating proxies or CAPTCHA solving is built, even at his risk. New workstream B40 (social connectors) waits for Meta App Review. Google key vs vendor: decide after a coverage test on 10 Jan (reopens DECISIONS #24).

## Founder to-do (remind him; he does these himself)

Meta business verification under Jenga Labs; Plansy Instagram Business account and Facebook Page; discovery Meta app and App Review by 14 Dec; WhatsApp go-live checklist `services/whatsapp/GO-LIVE.md`; Apple and Google developer accounts; model key capped at $30 by 14 Dec; Brave Search account; TikTok developer app; Kenyan advocate by mid-January; trademark and domain check for "Plansy"; branch protection on `main`; curator by 1 Feb; partnership emails to Ticketsasa, Mookh, Quicket, Hustlesasa.

## How to launch work

- **Server session:** see any earlier launch in this repo's history; pattern: `git -C <repo> worktree add -b oracle/tonightly-<slug> ~/Work/state/wt/tonightly-<slug> origin/main`, then `tmux -L orch new-window -d -n tn-<slug> "cd <worktree> && export PATH=$HOME/.local/bin:$PATH && unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN && claude --remote-control '<title> (<ID>) - Jenga Cloud' --model opus --effort high --permission-mode auto '<prompt>'; bash"`. Max 6 sessions on the server. Close a window when its session is done. Shared Supabase stack on 127.0.0.1:54421-54424 is never reset; each workstream builds its own test database. Drop old `tonightly_*` test databases after merges.
- **Cloud session:** `start_session` with target "cloud", repository `Jengalabs-KE/product-tonightly`; only on the founder's own words in that turn. Branches `cloud/tonightly-<slug>` (never a branch name that names the AI vendor).
- **Merges:** a Sonnet agent per branch on the Mac with the pattern used all day (merge --no-ff, keep both sides of STATUS.md and pnpm-lock.yaml, migration timestamps after main's, wire into the pnpm workspace, CI database jobs, `pnpm check`, push, CI green, tracker row and log line).
- **Tracker check:** the first orchestrator ran a 30-minute cron; set your own (CronCreate) when you start.
- **Rules:** CLAUDE.md hard rules; no mention of Claude in commits, code, product or client documents (decision 146); usage: nothing new from 85% weekly, stop at 90% (it was 56% at 14:00 on 30 Nov; reading: `ssh jenga-cloud ~/Work/bin/usage-reading`). Never create accounts, buy, or sign up. No DigitalOcean resources exist for Plansy; the founder checks any infra creation.
