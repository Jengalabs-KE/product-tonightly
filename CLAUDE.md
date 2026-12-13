# Plansy: rules for every session in this repo

Plansy answers "what are we doing tonight?" for a group. It covers restaurants, bars, events, nights out and parties. Friends decide together (suggest, vote, swipe), see a feed of friends' visits and reviews, and an AI concierge suggests options, books tables and tickets, and runs the plan on the night (invites, reminders, directions, bill split). Every place in the world is in the app, with reviews kept fresh. Launch city: Nairobi. Built to work worldwide. iOS, Android and web.

It restarts "Respia" (2020–2021), the founders' earlier group-dining and review app. Everything the old team designed is in `knowledge/respia-2020/`. Read it before you design a feature; many flows were already thought through.

Read `HANDOFF.md` first. It says where the project stopped and what to do next.

## Where work happens

- Repo: `Jengalabs-KE/product-tonightly` (private). Mac copy: `~/Work/repos/Jengalabs-KE/product-tonightly`.
- `main` moves on Nilay's Mac, or from the Oracle server's Plansy merge seat (Nilay, 4 Dec 2026), by fast-forward only; the server's push guard allows `main` for this repository alone. Every other session on the server (`jenga-cloud`) works on `oracle/tonightly-<task>`; in cloud sessions work on `cloud/tonightly-<task>` (never a branch name that names the AI vendor, decision 146; the three early `claude/tonightly-*` branches are renamed when merged). Push only that branch. Never force-push.
- Commit after every finished step and push the branch. Work that is not pushed does not exist.

## Hard rules

1. **Place and review data follows `docs/product/08-places-data-plan.md` and DECISIONS #46.** Founder's decision (8 Dec 2026, at his own risk, replacing the 29 Nov paid-vendor bulk fill): free sources first (Overture, OpenStreetMap, Foursquare open places, venue claims, partner feeds, our own Takes), plus open-source scrapers: Crawlee and Crawl4AI for venue and event sites, Google Maps public pages, TikTok Creative Center public trend pages, and Instaloader on Nilay's own Instagram account, which he logs in himself on the server. Nilay: "I take the terms-of-service risk." Guardrails: public pages only, except Instaloader on his own account (agents never see or type his password); no fake or bought accounts; no CAPTCHA solving; no paid unblocking or proxies; slow rates with back-off; store venue facts and trend counts only, never reviewers' or posters' names, handles or photos of people; a source tag, provenance and kill switch per source; credit sources; honour takedowns within 24 hours; check each LICENSE and run AGPL tools as separate jobs. The pipeline runs on its own schedule and keeps the data fresh.
2. **No personal data in git.** No real users' names, phone numbers, contacts or locations in fixtures. Kenya Data Protection Act 2019: contacts and location need explicit consent.
3. **Decisions are Nilay's.** Never buy, sign up, create accounts, register domains or spend money. Free tools first; name the cost of anything paid.
4. **Model choice on every launch, always explicit:** Haiku for reading, inventories, status and hand-over updates; Sonnet for web look-ups, small fixes and page checks; Opus for product docs, design, feature builds and reviews; Fable only for the build plan and the hardest rules (booking agent, payments, data licensing).
5. **Usage line:** launch nothing new from 85% weekly; at 90% commit, push, update `STATUS.md` and stop.
6. **Ports and processes:** preview servers on ports 5180–5189 only. Stop only the PID you started. Never `pkill -f` or `killall`.
7. **Reviews repeat until clean:** stop when a round finds no blocker or major issue (decision 144 caps).
8. **No mention of Claude** in commits, PRs, branch names, code comments or product screens (decision 146).
9. **Plain English** in every document: short sentences, user and outcome first.
10. Keep `STATUS.md` current: done, running, next.
11. **No GitHub Actions from agents (Nilay, 30 Nov 2026: "ensure we do not burn github actions again").** The `check` workflow is switched off on GitHub and starts on nothing. Build, review and merge sessions never run CI, never `gh workflow run` or `gh workflow enable`, and never add or change a workflow trigger. Test lean instead: before you push, run only what your change touches (`pnpm turbo run lint typecheck test --filter='...[origin/main]'`, plus the database tests of the package you changed, on the server where Docker is). A full CI run happens only when Nilay asks for one.

## Layout

```
HANDOFF.md              where the project stopped and the work order
STATUS.md               what is done, running and next
START-ON-SERVER.md      prompt to start build work on jenga-cloud
knowledge/respia-2020/  the old Respia record: four readouts, text of every old file, whiteboard photos
knowledge/research/     2026 market, data and booking research
docs/product/           product vision, PRD, feature specs, flows, AI agents, data plan
docs/business/          business plan, pricing, go-to-market, financials
brand/                  name, logo, colours, type, voice
plan/                   build plan (apps, place data service, AI agents, infra)
briefs/                 one brief per build workstream
apps/                   mobile (iOS + Android) and web apps, once the build starts
services/               backend, place-data pipeline, AI agents, once the build starts
```
