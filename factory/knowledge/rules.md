# Rules: Plansy

Rules that always hold, and the founder's repeated preferences. Each line gives its source path. Where a rule here and its source differ, the source wins. A rule marked "gate" is also meant to be checked in code; "process" means only people and agents keep it today.

## Hard rules (also enforced in code where marked)

**The repo's eleven hard rules** (source: `CLAUDE.md`, "Hard rules"):
- Place and review data follows `docs/product/08-places-data-plan.md`: a swappable paid vendor, Overture Maps and OpenStreetMap, venue claims, partner feeds and our own reviews. We never write our own scraper that bypasses bot protection, CAPTCHAs, logins or rate limits, and never scrape logged in. Store facts and links, credit sources, honour takedowns within 24 hours. (source: `CLAUDE.md` rule 1; `DECISIONS.md` #35; gate: the vendor kill switch and purge in `services/vendor-import/README.md`; vendor data is off by default)
- No personal data in git: no real names, phone numbers, contacts or locations in fixtures. Contacts and location need explicit consent under the Kenya Data Protection Act 2019. (source: `CLAUDE.md` rule 2; `docs/legal/00-kenyan-rules-register.md`; gate: `python3 ops/tools/opscheck.py validate` refuses phone- and email-shaped text in ops files, see `ops/README.md`)
- Decisions are the founder's. Never buy, sign up, create accounts, register domains or spend money. Free tools first; name the cost of anything paid. (source: `CLAUDE.md` rule 3; process)
- Every launch names its model: Haiku for reading, inventories, status and hand-over updates; Sonnet for web look-ups, small fixes and page checks; Opus for product docs, design, feature builds and reviews; Fable only for the build plan and the hardest rules (booking agent, payments, data licensing). (source: `CLAUDE.md` rule 4; process)
- Usage line: launch nothing new from 85% weekly use; at 90% commit, push, update `STATUS.md` and stop. (source: `CLAUDE.md` rule 5; process)
- Preview servers use ports 5180 to 5189 only. Stop only the process you started. Never `pkill -f` or `killall`. (source: `CLAUDE.md` rule 6; process)
- Reviews repeat until a round finds no blocker or major issue; the caps are set per workstream. (source: `CLAUDE.md` rule 7; `plan/06-testing-and-quality.md` section 4; process)
- No mention of the AI vendor in commits, PRs, branch names, code comments or product screens. (source: `CLAUDE.md` rule 8; process)
- Plain English in every document: short sentences, user and outcome first. (source: `CLAUDE.md` rule 9; process)
- Keep `STATUS.md` current: done, running, next. (source: `CLAUDE.md` rule 10; process)
- No GitHub Actions from agents. The `check` workflow is switched off. Never run CI, never run or enable a workflow, never add or change a workflow trigger. Before a push run only what the change touches: `pnpm turbo run lint typecheck test --filter='...[origin/main]'`, plus the database tests of the package changed. A full CI run only when the founder asks. (source: `CLAUDE.md` rule 11, founder 30 Nov 2026; `.github/workflows/check.yml`; gate: workflow switched off on GitHub)

**Branches and pushes** (source: `CLAUDE.md`, "Where work happens"):
- `main` moves only on the founder's Mac. Server sessions use `oracle/tonightly-<task>`; cloud sessions use `cloud/tonightly-<task>`. Push only your own branch. Never force-push. Commit after every finished step and push. (process)

**Money, payments and venues:**
- No venue payments of any kind for now: no venue fees, tiers, deal or deposit fees. Income is consumer-side only. (source: `DECISIONS.md` #37; process)
- Nothing paid while Plansy is not live. Every merge is checked against this. (source: `DECISIONS.md` #40; process)
- We never hold customer money. "Pay the organiser" cannot use STK Push because it would mean receiving and paying out. (source: `plan/03-ai-and-agents.md` section 9; gate: M-Pesa rules and sandbox in `services/payments/README.md`)

**AI and booking** (source: `plan/03-ai-and-agents.md`, sections 3 and 8 to 11; where the plan says "enforced in code" the gate is named there; not re-verified in code for this brain):
- A tap before booking or paying. The model cannot create an approval; nothing is sent to a venue without an unexpired approval record. (source: `plan/03-ai-and-agents.md` guardrail G2 and section 8; gate: approval record and tool gate)
- Hard limits (allergy, diet, faith, age, budget) run before any model sees the candidates. Allergens are never guessed safe; unknown shows as "not confirmed". (source: `plan/03-ai-and-agents.md` G3, G4; gate: Huddle engine filters in `packages/huddle-engine/README.md`)
- No invented places or events. Times, prices and addresses come from data fields, never model text. Labels stay honest: only the verification rules can set "verified". (source: `plan/03-ai-and-agents.md` G1, G8, section 10; gate: ID check in the composer)
- Tilly never votes and never pushes a paid placement. Private limits are shared only as merged limits, never as whose they are. (source: `plan/03-ai-and-agents.md` G5, G6; gate: no vote tool exists)
- Every agent run is logged and can be paused; cost limits are checked before each paid call. (source: `plan/03-ai-and-agents.md` G9, G10, section 7; gate: `agent_runs` and pauses)
- Open-weight models by default; a paid closed model only where tests show every open candidate fails a hard rule, and only with the founder's written yes in `DECISIONS.md`. (source: `DECISIONS.md` #33; `plan/03-ai-and-agents.md` section 1; process)
- No unofficial WhatsApp tools. WhatsApp follows Meta's rules. (source: `DECISIONS.md` #36; `plan/03-ai-and-agents.md` section 5)

**Takedowns and trust:**
- Any venue, organiser, creator, reviewer or platform can ask us to remove or correct content; it is done within 24 hours, and a whole-source purge is ready within 24 hours. (source: `plan/03-ai-and-agents.md` section 11; `docs/legal/05-takedown-policy.md`; `CLAUDE.md` rule 1; gate: takedown flow and purge in `services/vendor-import/README.md` and the admin console, `apps/admin/README.md`)

**Messages and consent:**
- Push caps and quiet hours: alerts and ideas 1 a day and 5 a week; nothing between 23:00 and 09:00 unless the Plan is tonight. (source: `DECISIONS.md` #11, #13; `services/notify/README.md`; gate: notify caps)
- Deals need marketing consent; other alerts need notification consent; location and contacts are asked at first use, each on its own screen. (source: `DECISIONS.md` #16, #31; `docs/legal/07-consent-wording.md`; gate: consent checks in the API)
- Vote totals in small Plans are live, and the app and privacy notice say plainly that small Plans are not anonymous. (source: `DECISIONS.md` #4)
- The app has no fake scarcity and no money mechanics in its game features; counts and buzz come only from real data. (source: `DECISIONS.md` #43; `docs/product/19-social-buzz.md`)

**Quality** (source: `plan/06-testing-and-quality.md`):
- Nobody says "ready", "done" or "live" until it has been checked on the link the founder uses, for every screen and role touched, to his standard, with proof filed. (section 1; process)
- Reviews are done by a different session from the builder; findings are graded blocker, major, minor; fixes repeat to the cap. (section 4; process)

## Preferences (how the founder likes things done)

- Build it for fun and see what happens. (source: `HANDOFF.md`, 29 Nov 2026)
- The brand name is in English, not Swahili; use what the old Respia docs worked out and lift it with modern AI. (source: `HANDOFF.md`, 29 Nov 2026)
- Use the right model for each task. (source: `HANDOFF.md`, 29 Nov 2026; `CLAUDE.md` rule 4)
- The AI must be cheap and open source so the app can be free first. (source: `DECISIONS.md` #33, 30 Nov 2026)
- Free and low cost before anything else while Plansy is not live. (source: `DECISIONS.md` #40, 2 Dec 2026)
- A nice tech blue, not orange. (source: `DECISIONS.md` #34, 30 Nov 2026)
- The app should be an addictive feed: gamified, smooth animation, small rewards everywhere. (source: `DECISIONS.md` #43, 2 Dec 2026)
- Every value promised is in the closed beta, fully or in a real partial form; later phases only deepen. (source: `plan/13-mvp-and-phases.md`, "Founder said", 30 Nov 2026)
- Do not burn GitHub Actions: test lean. (source: `CLAUDE.md` rule 11, 30 Nov 2026)
