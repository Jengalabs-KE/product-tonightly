# Merge queue (server orchestrator)

Kept by orchestrator 3 on `jenga-cloud` while the Mac is closed. Branches listed as **Reviewed, ready to merge** have had an independent review on the server, fixes pushed to the branch, and their checks run. The Mac merges them into `main` in the order below (pattern in `HANDOVER-ORCHESTRATOR-2026-11-30.md`). Newest status lines first.

## Status lines for Nilay

- 30 Nov, 22:15 EAT: The Mac merged the whole queue this evening (B13 to B17, B26, B27, B28 after its review, B46, B47, B38, plan/13 v2, the WhatsApp design, the decks); CI green at 6799db3. Your landing-site content pass (`website/2026-12-01-content-pass`) is checked and ready: it merges into today's main with no conflicts; site lint clean, 15 of 15 tests, 8 pages build. Merge it squashed (two of its merge messages name the AI vendor). Usage 82%.
- 30 Nov, 20:50 EAT: The full Mac merge prompt is below ("Prompt for the Mac merge"): every branch in order, the B28 review before its merge, commit authors cleaned, database tests on the server, one CI run, tracker, clean-up, and your list. Usage 80%.
- 30 Nov, 18:20 EAT: **Server stopped; queue ready for the Mac merge.** No session is running. 10 branches wait for the Mac: 8 reviewed, B28 with its independent review owed, and the WhatsApp design (docs only, three review rounds, last one clean). Everything that needs you is in "What Nilay needs to do". Usage 77%.
- 30 Nov, 18:15 EAT: WhatsApp research done. Answer: Tilly cannot be added to a crew's own WhatsApp group and WhatsApp has no mini-apps; the way in is one Plansy link in the crew's group plus Tilly in a 1:1 chat with the organiser ("Tilly beside the group"), which also keeps Tilly out of the friends' chat. Readable copy: https://claude.ai/artifact/TMMo3VaaMAmGhe2DyZHqZr . 11 decisions for you (D-1 to D-11, section B).
- 30 Nov, 18:00 EAT: B28 Tilly go-live is built (on test data; live steps wait for your keys) and has had three of its own review rounds. It still needs an independent review before it merges; per your rule I did not start one. Its four questions for you are in section B. Your WhatsApp research now also covers Tilly in the app and on web links (one Tilly, one plan, everywhere). Only that research is still running.
- 30 Nov, 17:45 EAT: Started your WhatsApp question as research and design (Opus, window tn-wa-agent, branch `oracle/tonightly-wa-agent`): how Tilly gets into group chats (link, 1:1 Tilly, short-lived Plansy group, adding and removing the number, anything like a WhatsApp mini app), what Meta allows (including its 2026 rule on AI chatbots), how Slack, Telegram and others do it, how comfortable people are, and how to make it a habit. Output: a report, a design with flows and every case, proposed doc changes, and decisions for you. No code (group loop held to 7 Dec). Usage 77%.
- 30 Nov, 17:15 EAT: B16 (the night, Square up) and B26 (discovery) are reviewed and ready to merge. B16's review found a money bug: after "Start over", an old KSh 3,000 payment could settle someone's new KSh 4,000 share; fixed. B26's review found it could reach Instagram, Facebook or TikTok pages through a link check, and read a login page as "robots.txt allows everything"; both fixed, so social data now comes only through official APIs. Only B28 (Tilly go-live) is still running, in its own review round 2. Usage 76%.
- 30 Nov, 17:05 EAT: Everything waiting on you is now in one list, "What Nilay needs to do" below: A to finish the merge, B decisions, C accounts and money.
- 30 Nov, 16:55 EAT: Your rule: no more launches from 85% weekly; finish these tasks, then stop for review and merge. Usage 75%. B13 (Tonight, Explore, place) and B17 (Takes, Me, privacy) are reviewed and ready. B16 (the night, Square up) and B26 (discovery) reviews are running as their own server sessions (tn-rev-m-night, tn-rev-discovery-live). Your decks are done (links below). B28 Tilly go-live is still building. After these finish I start nothing new and hand the queue to the Mac.
- 30 Nov, 16:05 EAT: B27 (vendor import) is reviewed and ready to merge, switched off. The review found and fixed 3 serious problems: a migration number shared with B26 and B46, data purged for a takedown could be switched back on, and one review could not be taken down alone. plan/13 v2 (the beefy MVP) is reviewed: 7 fixes on branch `oracle/tonightly-plan13-review`; your 23 decisions are listed below. Started B28 Tilly go-live (Opus, window tn-tilly-live): built behind config with no keys until yours arrive. **Fable reviews need you:** the server only runs Fable after you type "use fable" alone on the first line of a message to this session. B27's data review ran on Opus instead; a Fable pass is still owed for B27 (and later B28 caps, B29 booking). Usage 71%.
- 30 Nov, 15:45 EAT: Started D12 at your request: pitch deck v2 and a product deck (screens and flows as phone mockups, free-licence photos, smooth animation), Opus, window tn-deck-v2, branch `oracle/tonightly-deck-v2`. Both publish as new private links; the old deck stays as it is. Six build sessions now running (the server cap).
- 30 Nov, 15:40 EAT: B14 (Plan) and B15 (Ask) are reviewed and ready to merge. Independent Opus reviews found no blockers; B14 had 2 majors and B15 had 3, all fixed and tested. Usage 70% weekly, rising about 6 points an hour. I am saving the room left for reviewing B13, B17, B26 and B27 as they finish, so no new session this tick (B28 Tilly go-live is next when room allows). plan/13: waiting for v2 from the Mac; the draft's pause list is not acted on.
- 30 Nov, 14:55 EAT: Took over on the server. Usage 66% weekly. Launch hold still on: no new workstreams started. Your decision "keep Maybe" is in #38 on main (In / Maybe / Pass; B14 already builds it). B14 (Plan) and B15 (Ask) are done: independent reviews starting now. Still building: B13, B17, B26, B27, B16.

## Prompt for the Mac merge (paste into a new Mac session)

```
You are the Plansy integrator on the Mac (repo ~/Work/repos/Jengalabs-KE/product-tonightly, GitHub Jengalabs-KE/product-tonightly, PUBLIC). Goal: every finished branch from the server and the cloud merged into main, main checked and pushed, nothing left behind, today. Use Opus yourself; a Sonnet merge agent per branch is fine for mechanical merges.

0. Read first: CLAUDE.md; HANDOVER-ORCHESTRATOR-2026-11-30-evening.md; the bottom of TRACKER.md; DECISIONS.md; and MERGE-QUEUE.md from the server orchestrator's branch: `git fetch && git show origin/oracle/tonightly-orch-notes:MERGE-QUEUE.md`. It has each branch's review result, the merge order notes and the list "What Nilay needs to do". Check usage first (`ssh jenga-cloud ~/Work/bin/usage-reading`); launch nothing new from 85% weekly; at 90% commit, push, update TRACKER.md and stop.

1. Get everything in. `git checkout main && git pull`. Run `git status`: commit nothing that is not yours; the walkthrough file docs/FOUNDER-WALKTHROUGH-2026-11-30.md and the untracked plan/11-one-week-plan.md belong to other sessions (leave them; plan/13 N-8 proposes replacing plan/11). `git fetch --all --prune`. List every origin/oracle/tonightly-*, origin/cloud/tonightly-* and origin/claude/tonightly-* branch with commits not in main (`git rev-list --count main..<branch>`). Check live sessions with ListAgents: the cloud sessions "Plansy prototype v2 redesign (D9)" and "Plansy curator tools and seed content (B38)" have pushed no branch; ask each to commit and push its work now (D9 to cloud/tonightly-prototype-v2 with its STATUS.md) and wait for a reply before you finish. On jenga-cloud, `tmux -L orch list-windows` should show only home and tn-orch; if any tn-* window is still working, do not merge its branch, note it.

2. Expected branches and order (shared code and migrations first, mobile after, docs last). Each is reviewed unless marked:
   a. oracle/tonightly-vendor-import (B27, switched off; migration 20261203122700)
   b. oracle/tonightly-discovery-live (B26; migration 20261203121000; services/discovery/uv.lock changed)
   c. cloud/tonightly-buzz (B46; migration 20261203120000; packages/ranking, services/warehouse, docs)
   d. cloud/tonightly-models (B47 open-model bake-off; in-session review round 3 clean)
   e. oracle/tonightly-tilly-live (B28; migration 20261203130000). NOT independently reviewed: before merging, run one Opus review on its branch (money rules: per-person $0.50 a month hard cap, per-service company caps; streaming POST /ask; voice; takedowns) and have the fixes pushed to the branch; Fable as well only if Nilay has said "use fable". Reconcile with B15: B28's answer carries `runId` while B15's client was changed to accept B04's `requestId`; make them agree and test the Ask screen against B28. Also B28 vs B47: both touch the model error type.
   f. oracle/tonightly-m-plan (B14), then oracle/tonightly-m-night (B16, built on B14; already contains B14's review fix)
   g. oracle/tonightly-m-hub (B13), oracle/tonightly-m-ask (B15), oracle/tonightly-m-me (B17; adds expo-file-system to apps/mobile/package.json)
   h. Docs and design: oracle/tonightly-plan13-review (plan/13 v2 plus review fixes; do NOT also merge cloud/tonightly-mvp-plan, it is inside this one), oracle/tonightly-wa-agent (WhatsApp design; docs only), oracle/tonightly-deck-v2 (decks; design files only), oracle/tonightly-orch-notes (MERGE-QUEUE.md; its DECISIONS.md already equals main's)
   i. Anything else step 1 found (for example D9 Prototype v2, B38) once pushed, reviewed to decision 144 (Opus until a round finds no blocker or major, cap three; Fable for money, security and data rules).

3. Each merge: `git merge --no-ff <branch>`. Keep both sides of STATUS.md (each branch adds its own section at the top; B13, B15, B16, B17 conflict only there). Never resolve pnpm-lock.yaml by hand: take main's and run `pnpm install`. Migration timestamps must sort after main's newest (20261202180000 today) and be unique; the four above already are; never rename one that is already on main. Wire new packages into pnpm-workspace.yaml, turbo and the CI jobs where needed. API modules that are not mounted (B28's ask module and others) stay unmounted unless the branch's STATUS.md gives a one-line mount the API owner (B09) agreed; list each in TRACKER.md as open. Then run `pnpm check --filter='!@tonightly/ingest' --filter='!@tonightly/api' --filter='!@tonightly/warehouse'` and the mobile tests (`pnpm --filter @tonightly/mobile test`); fix only merge breakage (a real bug goes back to the branch). Commit the merge, push main. Never force-push. Never delete a branch without Nilay's OK.

   Commit authors and messages (decision 146): no Claude, no AI credit. cloud/tonightly-buzz, cloud/tonightly-models and the first commit of oracle/tonightly-plan13-review are authored "Claude <noreply@anthropic.com>". Bring those in with `git merge --squash <branch>` and one commit under the normal author, with a plain message naming the workstream and the branch tip; never add Co-Authored-By or a session link.

4. Database tests need Docker, which the Mac does not have. After the code merges, on jenga-cloud: make a fresh worktree of origin/main, build its own test database (never reset the shared Supabase stack on 127.0.0.1:54421-54424), and run the database suites of B26, B27, B28 (and the API suite): supabase migrations apply cleanly in order, pgTAP passes, B25's rights check 14 lists no new function granted to `authenticated` (if it does, bring it to Nilay; he approved only plan_topic_member). Drop that database after.

5. CI runs only by hand. Once all merges are on main: `gh workflow run check --ref main -f since=` (empty: last checked commit is none, so a full run). Watch it (`gh run watch`); fix failures with a Sonnet agent, push, rerun until green. Record the new last checked commit in TRACKER.md.

6. Bookkeeping: TRACKER.md rows for B13, B14, B15, B16, B17, B26, B27, B28, B46, B47 (models), D12 decks, the WhatsApp design and plan/13 v2 set to Merged with commit hashes, plus one log line per merge (tests, conflicts, open items from each branch's STATUS.md). Add rows for work in step 1 that is not merged, with why. Commit only TRACKER.md for that.

7. Clean up on jenga-cloud (only after the merges are on main, and only what is merged): `git worktree remove` the merged worktrees under ~/Work/state/wt/ (tonightly-m-hub, -m-plan, -m-ask, -m-me, -m-night, -discovery-live, -vendor-import, -tilly-live, -deck-v2, -wa-agent and every tonightly-rev-*), but keep tonightly-skeleton (its node_modules holds the Supabase CLI) and tonightly-orch. Drop the test databases of merged work: tonightly_b14, tonightly_b16, tonightly_b17, tonightly_b17_it, tonightly_b26, tonightly_b27, tonightly_mobile_hub, tonightly_mobile_it, tonightly_mobile_test, and the older ones already merged (tonightly_api_test, tonightly_b19, tonightly_b20, tonightly_b22, tonightly_b24, tonightly_b25, tonightly_b25_scale, tonightly_b30, tonightly_b31, tonightly_b32, tonightly_web_test) unless a running session still uses one. Stop only processes you started; never pkill or killall.

8. Report to Nilay in plain English: a table of every branch (merged with commit / not merged and why), pnpm check and mobile test counts, database tests, the CI run result, what is still running anywhere, and then the list "What Nilay needs to do" from MERGE-QUEUE.md (to finish, decisions with recommendations, accounts and money). Record his answers in DECISIONS.md as he gives them.

Rules: no mention of Claude in commits, branch names, code or product; never buy, sign up or create accounts; ports 5180-5189 only; the repo is public, so nothing secret or personal.
```

## Queue

| Order | Branch | Workstream | Review | Checks | State |
| --- | --- | --- | --- | --- | --- |
| 1 | `oracle/tonightly-m-plan` @ 28d7c0a | B14 Plan, Pitch, Huddle, booking (mobile) | Opus merge review: 0 blockers, 2 majors fixed (release-build booking words; It's on during a quick re-vote), 7 of 12 minors fixed | mobile lint, typecheck clean; tests 118/118 (Plan 46); merges cleanly with main | **Reviewed, ready to merge.** Mac device check (Maestro F-4, F-5) still owed or to be waived |
| 2 | `oracle/tonightly-m-ask` @ d4c0502 | B15 Ask and Tilly chat (mobile) | Opus merge review: 0 blockers, 3 majors fixed (unchecked diet web finds marked halal; B04 answer shape `requestId`; Android voice notes in AAC), 4 of 7 minors fixed | mobile lint, typecheck clean; tests 127/127 (Ask 55); merges cleanly with main | **Reviewed, ready to merge.** Saved screenshots in `dev/shots` show the old halal web finds (out of date) |
| 3 | `oracle/tonightly-vendor-import` @ d8eede9 | B27 Vendor import and kill switch | Opus data-rules review (Fable refused without your "use fable"): 0 blockers, 3 majors fixed (migration renamed to 20261203122700; purged source cannot be unpaused without `--reopen-purged`; new `excerpt-takedown` removes one review excerpt and blocks it coming back), 2 minors fixed | ruff clean; Python tests 82/82; pgTAP 20 files, 0 failures (own database, dropped) | **Reviewed, ready to merge switched off.** Fable pass owed. Open: city or country switch still serves vendor phone and hours on shared places (needs B08); admin console (B21) should block unpausing a purged source |
| 4 | `oracle/tonightly-plan13-review` @ 7f34d15 | plan/13 v2, beefy MVP (cloud `cloud/tonightly-mvp-plan` 6263ecd plus review fixes) | Opus review: 0 blockers, 7 majors and 5 minors fixed (B16 and B46 already built; totals now about 127 agent-days, 170 with reviews; margin is roughly even, the cut line is the margin; GD-18 kept in booking; swipe is built; value props for hard food and faith limits and for search and map added; data report's 13 decisions now in N-20) | docs only | **Reviewed, ready to merge** (merge this branch, not the cloud one). The cloud commit is authored "Claude": rewrite the author on merge (decision 146) |
| 5 | `oracle/tonightly-m-hub` @ 7f85d09 | B13 Tonight, Explore, map, place and event pages (mobile) | Opus merge review: 0 blockers, 2 majors fixed (an allergen outside the nine a venue confirms, such as mustard, showed "Not confirmed" instead of "Contains"; the allergy screen test tested nothing), 2 minors fixed | lint, typecheck clean; mobile tests 142/142 | **Reviewed, ready to merge.** Merges cleanly with main; with B14 and B15 only STATUS.md conflicts (keep both) |
| 6 | `oracle/tonightly-m-me` @ 3d6654f | B17 Takes, Seen, Me, Activity, settings, privacy (mobile) | Opus privacy review: 0 blockers, 1 major fixed (voice recordings and photo copies stayed in the phone's cache after sending; now deleted), 2 minors fixed | lint, both typechecks clean; mobile tests 154/154 (B17 82); integration 5/5 on own database (dropped) | **Reviewed, ready to merge.** Adds `expo-file-system` to `apps/mobile/package.json` and the lockfile; only STATUS.md conflicts with B14 and B15 |
| 7 | `oracle/tonightly-m-night` @ 7b5721b | B16 The night and Square up (mobile; built on B14) | Opus money review: 0 blockers, 1 major fixed (a till payment matched by plan and payer only, so after Start over an old KSh 3,000 payment settled a new KSh 4,000 share; now it settles only its own split and amount), 4 minors fixed | lint, typecheck clean; mobile tests 188/188 (night 70); clean with main; only STATUS.md conflicts with B13, B15, B17 | **Reviewed, ready to merge** after B14. Owed: Mac device check (Maestro `f07-the-night.yaml`); B09 Square up routes (a stand-in keeps the split on the collector's phone); clear the night's saved data at sign-out (B12). Live payment routes must refuse Start over while a payment waits (before V1). Fable pass owed |
| 8 | `oracle/tonightly-discovery-live` @ 1828c43 | B26 Discovery go-live | Opus data-rules review: majors fixed with tests: social platforms could be fetched through link checks (now refused outright, official APIs only); a robots.txt that redirects to a login page was read as "allow all" (now: fetch nothing on that host); ticketing sellers all marked "Organization" let a person's name through (now judged by name); cron installer could disturb other crontab lines; the writer role could change a claimed venue's details. Main brought in; migration renamed to 20261203121000 | Python 219 tests (16 new); pgTAP 2,218 checks, 0 failing; ruff one unused test variable; no live crawl, no crontab changed | **Reviewed, ready to merge.** To run nightly: staging database URL in `~/.config/plansy/discovery-nairobi.env`, then `install-cron.sh` (orchestrator or Nilay). Each new source's terms checked; any that forbid collection become founder's-risk, off until Nilay says yes. Model-read items go to a person until the model key. Fable pass owed |
| – | `oracle/tonightly-deck-v2` @ a2979c0 | D12 Pitch deck v2 and product deck | In-session Opus review rounds | design files only | Done. Product deck https://claude.ai/artifact/1WrVuDzx2Xa5Kq7nNt9U6y ; pitch deck v2 https://claude.ai/artifact/8xFr5AGWmG4wBe8uHmb8Cp (private until you share). Old deck unchanged |
| 9 | `oracle/tonightly-tilly-live` @ f004481 | B28 Tilly go-live (Ask service, caps and breakers, streaming `POST /ask`, voice, Tilly's picks, Take helper, 1,060 eval cases on fixtures) | Three in-session Opus rounds; **independent review owed** (not launched: no new launches) | eval suites pass on fixtures; live weekly run and staging timings wait on keys | **Done, review owed.** Money rules (per-person $0.50 a month hard cap, company caps per service): Fable or extra review owed with your yes. Check at merge: B28's answer carries `runId` while B15's client was changed to B04's `requestId` (make them agree). Requests to B09 (mount, zod 3 vs 4), B15 (M4A on web), B29, B47 in its STATUS.md |
| 10 | `oracle/tonightly-wa-agent` @ 33e5f33 | Tilly in WhatsApp groups, in the app and on web links: research and design (Nilay's request) | Three in-session Opus rounds: round 1 found 1 blocker (forwarded personal links would let friends act as the organiser) and 6 majors, round 2 5 majors, all fixed; round 3 clean | docs only | **Reviewed, ready to merge.** Adds `knowledge/research/2026-11-30-whatsapp-group-agent.md`, `docs/product/audits/2026-11-30-whatsapp-agent-design.md`, small edits to `docs/product/04`, `07`, `11` that follow decision 36. Proposed changes to plan/12, plan/13, docs/legal/07 and the prototype wait for D-1 to D-11. Extra build about 4.5 agent-days inside existing workstreams |

### After the evening merge

| Order | Branch | Work | Review | Checks | State |
| --- | --- | --- | --- | --- | --- |
| 11 | `website/2026-12-01-content-pass` @ 1fc6616 | Landing site: playful redesign with phone mockups (`oracle/sites-pl`, review round 1 done) plus Nilay's content pass (explanation and FAQ, unused fonts removed, dark phone frame) | Site redesign: review round 1 in its branch. Content pass: Nilay's own edits; scanned for decision breaks (venue fees, user counts, testimonials, AI vendor names): none found | Trial merge onto main c571cd6: no conflicts; `pnpm install --frozen-lockfile` ok; site lint clean; tests 15/15; `astro check` 0 errors; 8 pages built | **Ready to merge.** Use `git merge --squash origin/website/2026-12-01-content-pass` with one plain commit: two merge messages in it name `claude/sites-pl-*` branches (decision 146). Touches only `apps/site/` and `pnpm-lock.yaml`. Then redeploy the site as usual (Netlify; Nilay's account) |

Mac prompt for this one: "Merge the landing-site content pass into main: `git fetch && git checkout main && git pull && git merge --squash origin/website/2026-12-01-content-pass`, commit as 'Site: playful redesign and content pass (website/2026-12-01-content-pass 1fc6616, squashed)', run `pnpm install` and in apps/site `pnpm lint && pnpm test && pnpm build`, push main, add a TRACKER.md log line. No CI needed beyond that (site only). Do not delete the branch without Nilay's OK."

## What Nilay needs to do

Everything waiting on you, in one place. The Mac merge brings this list to you; nothing here is decided for you.

### A. To finish the merge (quick)

1. **Phone check of B14 (Plan):** run Maestro flows F-4 and F-5 on a simulator on the Mac, or say "waive" and we merge without it. B13 also asks for the back gesture to be tried on a real phone.
2. **Fable checks on money and data work:** type `use fable` alone on the first line of a message to the server orchestrator, or say "Opus is enough". Owed for B27 (vendor import), B16 (Square up), B26 (discovery), B28 (Tilly limits and spending caps).
3. ~~B28 review~~: done on the Mac and merged (a765867).

### B. Decisions (each has a recommendation)

1. **plan/13 v2, N-1 to N-23** (listed above). The big ones: N-1 beefy MVP, N-4 lift the hold for wave 1 from 7 Dec, N-5 Tilly booking in the beta, N-6 open vote with Maybe, N-12 tab names, N-17 money (low case).
2. **B17 (Me and privacy):**
   - When someone deletes their account but keeps their Takes as "Former user", what happens to Takes shared with friends only? Recommended: keep only the ones already public, delete the rest.
   - Stamps and "your year in nights out" on the profile: build in V1, or drop for the beta? Recommended: V1.
3. **B27 (vendor import):**
   - When to buy the vendor file: plan/10 says decide on 10 Jan (vendor or Google key, never both); an older decision says buy by 18 Jan. Recommended: follow plan/10 (same as N-14).
   - Price bands per person (KES): up to 750, up to 2,000, up to 4,000, above 4,000. Right?
4. **B28 (Tilly):**
   - Company spending caps are per service, so the build allows up to $30 a day in all ($5 x 6 services). Intended, or $5 a day in total?
   - Signed-out visitors get 10 Asks a day from our data, with no live web and no voice. OK?
   - "More ideas" retires Tilly's own picks that nobody said In to, so Tilly never has more than 3 picks in a plan. OK?
   - Do you approve an extra (Fable) review of the money rules?
5. **Tilly and WhatsApp (design on `oracle/tonightly-wa-agent`; readable copy https://claude.ai/artifact/TMMo3VaaMAmGhe2DyZHqZr):**
   - D-1: default way Tilly works with a crew? Recommended: "Tilly beside the group": the organiser plans with Tilly (app or WhatsApp 1:1), the crew gets one link, Tilly hands the organiser ready-to-send cards.
   - D-2: which link leads the organiser's message? Recommended: the web link (one tap); WhatsApp updates offered after "I'm in".
   - D-3: WG2 (free WhatsApp 1:1), which half first and kept if trimmed? Recommended: the organiser's side first (plan from one message, cards, Book, reminders, Forward to Tilly); reverses plan/13's trim of "start from one message".
   - D-4: "Forward to Tilly" from the group? Recommended: yes, for logistics only (late, out, +1, head count); never stores diet, faith or health from a forward; ask the advocate.
   - D-5: signed personal links from Tilly's WhatsApp chat (no phone code)? Recommended: yes, under five safety rules (never organiser rights, one plan, 7 days, "Yes, I'm Brian" tap, checked in the security review).
   - D-6: "plan again" nudges on WhatsApp? Recommended: only inside the Thursday ideas message.
   - D-7: iPhone App Clip or Android Instant App? Recommended: no; the web page works on every phone.
   - D-8: WhatsApp Flows (in-chat forms)? Recommended: V1 polish, not the beta.
   - D-9: app store rules for Tilly? Recommended: a "Report this answer" button and permission before Tilly's first answer if the model host is a third party; new consent row in docs/legal/07.
   - D-10: March Plan group test? Recommended: compare it with crews on the default path the same weekends; pass only if Plan-group crews book at least as often and no more than 1 in 10 mute or leave.
   - D-11: Swahili in the beta? Recommended: Swahili cards and templates in the beta (about half a day); crew rotation later.
6. **Decks (D12):**
   - Which "ask" goes on pitch slide 17: lean (to the Oct 2027 gate, recommended), leaner base, or base?
   - Do investors need a PowerPoint or PDF copy?
   - Taste check: closing slide and persona photos.
7. **Tab names:** decision 32 (Tonight, Explore, Plan, Activity, Me) or Prototype v2 (Today, Explore, Plans, Activity, Me). Same as N-12. Prototype v2 is waiting for you before any code changes.
8. **Choices the build sessions made without asking:** please skim the "Choices made without asking" lists in STATUS.md for B13, B14, B15 and B17 (8, 8, 5 and 9 items). Examples: votes shown as "3 of 5 voted", not faces; release builds offer only "book it myself" until the booking agent exists; voice shows what Tilly heard with no confirm step.
9. **From the hand-over review pack** (folded into plan/13 where noted):
   - Free place data report, 13 decisions and the proposed rule 1 wording (in N-20).
   - Integration workarounds D-1 to D-12 (N-15).
   - Money: how much to plan for, promoted placements, the month-10 gate, a free venue dashboard later (N-17 covers the first).
   - Tilly costs (plan/03, B47): who reads venue booking replies (open model only with zero false "confirmed" on 300 replies, else rules plus the desk), a per-user cap of $0.50 or $0.25 a month, one or two open-model host keys.
   - WhatsApp legal drafts (WG3): keep or drop the hand-run test consent C-WAG-T and advocate question 23.
   - Plan group test with 6 to 10 crews: March beta weekends (N-23).
   - plan/11 one-week plan: replace with plan/13 (N-8).

### C. Accounts and money (only you can do these; nothing is bought for you)

1. **This week:** Meta business portfolio and verification under Jenga Labs; request the D-U-N-S number.
2. **By 14 Dec:** the discovery Meta app and App Review; an open-model host key capped at about $30 for December.
3. **3 Jan:** Brave Search key (N-18).
4. Apple and Google developer accounts under Jenga Labs.
5. A Kenyan advocate for the legal pack, booked by mid-January.
6. Trademark search and domain for "Plansy" before any public page.
7. Branch protection on `main` on GitHub.
8. TikTok developer app; partnership emails to Ticketsasa, Mookh, Quicket, Hustlesasa.
9. Curator: part-time from 18 Jan (N-16) or full from 1 Feb.
10. A licensed or our own Nairobi photo set before the decks or app go public (today's photos are free-licence stand-ins).

## plan/13 v2: your decisions (N-1 to N-23 replace M-1 to M-17)

Nothing in its section 5 is acted on until you say yes.

- N-1: What is the MVP? Recommended: beefy (every value prop full or partial in the 1 Mar beta).
- N-2: Proof marks P1 to P5? Recommended: keep, plus beta readings for the other promises.
- N-3: Phase 1 scope? Recommended: section 3, about 127 agent-days.
- N-4: Lift the launch hold? Recommended: wave 1 from 7 Dec, screens from 21 Dec.
- N-5: Tilly booking? Recommended: in the beta, with the desk as fallback.
- N-6: The open vote? Recommended: in the beta, In / Maybe / Pass.
- N-7: WhatsApp 1:1 Tilly? Recommended: wave 4, trimmed rather than dropped.
- N-8: plan/11 one-week plan? Recommended: replace it with plan/13.
- N-9: Paper pilot from 11 Dec with you as the desk? Recommended: yes.
- N-10: Widen the alpha to 12 crews on 5 Feb? Recommended: yes, once the advocate's review is in.
- N-11: If Gate 2 says "fix"? Recommended: open beta by link on 2 Apr.
- N-12: Tab names? Recommended: Prototype v2 mix (Today, Explore, Plans, Activity, Me); changes decision 32.
- N-13: B27 vendor import? Recommended: merge it switched off.
- N-14: Outside ratings? Recommended: decide at the 10 Jan test.
- N-15: Workarounds D-1 to D-12? Recommended: accept.
- N-16: Curator? Recommended: part-time from 18 Jan (about $175 extra).
- N-17: Money? Recommended: low case until the month-10 gate.
- N-18: Brave key? Recommended: you create it on 3 Jan.
- N-19: Buzz sources (B46)? Recommended: approve; Instagram only after App Review.
- N-20: Free data report and engine follow-ups? Recommended: accept the report and build the lite follow-ups now.
- N-21: Venue claims? Recommended: live in the beta.
- N-22: Contact-book matching? Recommended: at launch.
- N-23: Plan group test? Recommended: March beta weekends.

## Running on the server (`tmux -L orch`)

Nothing. All tn-* windows are closed (tn-wa-agent, tn-tilly-live, tn-rev-m-night, tn-rev-discovery-live, tn-m-hub, tn-m-me, tn-m-night, tn-discovery-live, tn-vendor-import, tn-deck-v2). Review worktrees `~/Work/state/wt/tonightly-rev-*` can be removed after the merge.

## Notes for the Mac merge

- After the merge, bring the section "What Nilay needs to do" (above) to Nilay as the review pack, and copy section B's answers into DECISIONS.md as he gives them.

- B16 branch starts from B14's last commit: merge B14 first; any fixes pushed to B14 in review must be merged into B16 too.
- Keep Maybe: already folded into #38 on main (a360445); nothing extra on this branch.
- B14 and B15 both touch `apps/mobile`; merge B14, then B15, then rerun mobile tests.
- Minors left open are listed in each branch's STATUS.md "Merge review (server orchestrator)" paragraph.
- Migration numbers: B46 (`cloud/tonightly-buzz`) keeps 20261203120000; B26 moved to 20261203121000 and B27 to 20261203122700.
- B16 (`oracle/tonightly-m-night`) builds on B14: merge B14 first.
- The repo is now public on GitHub (orchestrator note to sessions): nothing secret or personal in any branch.
