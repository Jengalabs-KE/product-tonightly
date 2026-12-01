# 14. Two-week sprint: everything built on staging by Tue 15 Dec 2026

Version 1, 1 Dec 2026. For Nilay. **Proposal until Nilay lifts the launch hold** (section 6).
Readable copy: Claude Doc "Plansy two-week sprint: what to expect done" (https://claude.ai/artifact/AKwfWjDULdYH9XYR4EfZvL).

This plan replaces the dates in `13-mvp-and-phases.md` section 3.5 (waves 0 to 4, freeze). The scope, sizes, owners, models, one-writer-per-folder rule (3.4) and cut line (3.7) of `plan/13` stay as written. `plan/11-one-week-plan.md` is not used. Repo rules in `CLAUDE.md` apply to every session, in particular rule 4 (model named on every launch), 5 (usage line), 7 (review caps, decision 144) and 11 (no GitHub Actions).

## 1. Goal and what done means

By Tue 15 Dec every workstream in `plan/13` section 3.3 is built, reviewed and merged, and runs on a staging link on Android (test build) and in the browser.

Done means:

1. Every screen opens for its role on staging.
2. The core loop of `plan/13` 3.1 (steps 1 to 10) passes on a phone and in a browser.
3. The 45 scenario tests (G10) pass.
4. The security review (B39, Fable) finds no blocker or major.
5. The readiness sweep (B41) is signed.

Outside clocks keep these partial on 15 Dec (stand-ins in section 7): iPhone app, store listings, live WhatsApp numbers, Instagram and Facebook sources, live M-Pesa, the advocate's review. A friends alpha can start about Thu 17 Dec with Nilay's yes (plan/13 had 18 Jan).

## 2. Why two weeks fits

The limit is the weekly allowance, not time.

- 29 Nov 23:11 to 30 Nov 22:54: about 35 workstreams built, reviewed and merged. In `plan/04` sizes that is about 130 agent-days, inside one weekly allowance that also carried other projects (92% on 1 Dec).
- `plan/13` 3.6 assumed 70 to 90 agent-days a month. That was too low by about five times.
- Remaining: about 127 build-days (about 170 with reviews), so about 62 build-days in sprint 1 and about 55 plus the rest of G3 in sprint 2.
- The remaining work is harder (real services, real phones, Fable rounds), so both weeks run close to the line. Little is left for Transport OS in these two weeks.

## 3. Sprint 1: Tue 1 Dec 18:00 EAT to Mon 7 Dec

Wired base, staging, data, the new group rules, the booking agent started. Three launch batches; never more than 6 server and 4 cloud sessions at once (`plan/05`).

| Batch | ID | Workstream | Where | Model | Days | Merge by |
| --- | --- | --- | --- | --- | --- | --- |
| A, Tue 1 Dec 18:00 | G0 (B49) | Group loop spec, In / Maybe / Pass kept (decisions 17, 38) | Cloud | Opus | 3 | Thu 3 |
| A | B42 | API wiring: route table, search, feeds, saves, follows, Takes mount, notify drain, night, Square up routes, storage buckets, Ask mounted, "people you planned with" | Server | Opus | 6 | step 1 Thu 3, step 2 Fri 4 |
| A | B34b | Staging and deploys | Server | Opus | 2 | Thu 3 |
| A | B43 | OpenStreetMap load and place matcher | Server | Opus | 2 | Thu 3 |
| A | B26b-lite | Discovery follow-ups (`plan/10` s12): per-site parsers, change checks, batch reading, cost caps, top 300 re-checks | Server | Opus | 4 | Sat 5 |
| A | B37r | Privacy routes: delete my account, download my data | Server | Opus | 1.5 | Thu 3 |
| A | D9 | Prototype v2 finished and shown to Nilay | Mac | Opus | running | Wed 2 |
| A, Wed 2 Dec | UI-1 | Native and web kit from Prototype v2 | Cloud | Opus | 5 | Sun 6 |
| A, Wed 2 Dec | DK | Desk kit: call scripts, consent line, checklist | Cloud | Opus | 1 | Thu 3 |
| B, Thu 3 Dec | G1 (B50) | Huddle engine v2: Simple mode, shapes, `why` | Cloud | Opus | 4 | Sun 6 |
| B | G2 (B51) | Schema for the group loop | Server | Opus; Fable review | 3 | Sat 5 |
| B | B29 | Booking agent end to end, 40 fake venues | Server | Fable | 5 | Tue 8 |
| B | B16 rest | Web night page, Square up routes, device check | Cloud | Opus | 1.5 | Fri 4 |
| B | B36 | Android test build, rename to Plansy in the app | Cloud | Opus | 3 | Sun 6 |
| B | PS | Proof scorecard | Server | Opus | 1.5 | Sat 5 |
| C, Sat 5 Dec | G3 (B52) | Plan lifecycle API, Simple mode preset, slots, re-pick, helper, crew link | Server | Opus | 7.5 | Wed 9 |
| C | B45 | Web consumer app on real routes (all but `plans/`, `night/`) | Cloud | Opus | 3 | Mon 7 |
| C | G9 (B58) | Place facts block and capture sheet | Cloud | Opus; Sonnet sheet | 1.5 | Mon 7 |
| C | B44v | Venue claim and edit routes (17) | Server | Opus | 3 | Tue 8 |
| C | AL, LO | Alerts (Thursday plan, saved places); link-out tracking | Server | Opus | 2.5 | Mon 7 |
| C | B35 | Monitoring, uptime, backup drill, runbooks | Server | Sonnet | 2 | Tue 8 |

Batch C starts when batch A's server sessions finish (expected Sat 5 Dec); if A finishes early, C starts early.

**Visible on Mon 7 Dec:** staging link with the web app on the real API (sign in, Tonight, Explore, search, place and event pages, Ask, Takes, Seen, Me, the night, Square up); Android test build named Plansy; about 6,000 going-out places matched; events found every night into the admin queue; group spec, engine v2 and schema merged; privacy routes, alerts, link-outs and scorecard; Prototype v2 approved and UI-1 merged; B29 and G3 in review.

## 4. Sprint 2: Tue 8 Dec 18:00 EAT to Tue 15 Dec

The group flow screens, booking for the customer, WhatsApp, the new look, then the security review and sweep.

| Batch | ID | Workstream | Where | Model | Days | Merge by |
| --- | --- | --- | --- | --- | --- | --- |
| D, Tue 8 Dec 18:00 | G4 (B53) | Self booking routes, booking log, standing approvals, check-in | Server | Opus; Fable review | 3.5 | Fri 11 |
| D | G5 (B54) | Guest page v2: one-tap Simple mode, then the open vote | Cloud | Opus | 4 | Fri 11 |
| D | G6m (B55) | Mobile plan flows: Simple mode, More options, It's on, booking sheet, "Did you go?", Take nudge, same again | Cloud | Opus | 6 | Sat 12 |
| D | G6w (B55) | Web plan pages, same flows | Cloud | Opus | 2.5 | Fri 11 |
| D | UI-2a | Re-skin: shell, tabs, Tonight, Explore, place, event, Ask | Cloud | Opus | 5 | Sat 12 |
| D | G7 (B56) | Venue side of WhatsApp: templates, reply reader | Server | Opus | 2.5 | Thu 10 |
| D, Wed 9 Dec | G8 (B57) | Hold, release, change, swap; desk console (after B29 merges) | Server | Fable | 3.5 | Sat 12 |
| E, Thu 10 Dec | WG2 | Free Tilly in 1:1 WhatsApp chats (after G7 merges `meta/`); evals in English, Swahili, Sheng | Server | Opus | 5 | Sun 13 |
| E | UI-2b | Re-skin: Me, settings, Takes, Seen, Activity, onboarding | Cloud | Opus | 5 | Sun 13 |
| E | PW | Parties wired: create in app and web, RSVP page on B31 routes | Cloud | Opus | 2 | Sat 12 |
| E | B46 step 3 | Buzz label on cards and its sheet | Cloud | Opus | 1 | Fri 11 |
| E | RS | Ratings by source on the place page | Server | Opus | 1.5 | Sat 12 |
| E | G10 (B59) | Scenario tests, all 45 rows of `plan/12` s4 | Server | Opus; Sonnet checkers | 3 | Sun 13 |
| F, Sat 12 Dec | B39 | Security review (read-only; fixes to owners) | Mac | Fable | 3 | Mon 14 |
| F | B40 | Speed and low data (read-only; fixes to owners) | Mac | Opus | 2 | Mon 14 |
| F, Sun 13 Dec | B41 | Readiness sweep, every screen and role on staging | Mac | Opus; Sonnet checkers | 4 | Tue 15 |

**Visible on Tue 15 Dec:** the whole loop of `plan/13` 3.1 on Android and the web; the full Huddle under More options; one-tap Book with desk and self routes, hold and change for confirmed venues; the night, Square up, "Did you go?", Takes, same again; Tilly in a 1:1 WhatsApp chat on Meta's test number; parties, venue claims, buzz and ratings on cards, alerts; every screen in the new look; security review clean; scenario tests green; sweep signed.

## 5. Data track

| What | How | Ready |
| --- | --- | --- |
| Places | Overture (done) + OpenStreetMap (B43), matched, one record per venue | Thu 3 Dec |
| New events nightly | B26 schedule on staging (`install-cron.sh nairobi`) after the terms of Ticketsasa, Mookh and Quicket are read (Sonnet) and Nilay says yes; B26b-lite adds sites and re-checks | Schedule Thu 3 Dec; follow-ups Sat 5 Dec |
| Posters and odd pages | Open model, one nightly batch, capped | The day the model key arrives |
| Feeds | Ranking feeds and 12 collections on real routes (B42), new look (UI-2a) | Fri 4 Dec; Sat 12 Dec |
| Buzz | Ticket, press, poster and Plansy signals (built); label on cards (B46 step 3) | Fri 11 Dec |
| Ratings | Takes + one outside rating, labelled, never blended (RS). Source is Nilay's choice: vendor now, or free Google key with the vendor only if the 10 Jan test fails | Sat 12 Dec |
| Top 300 | Desk calls with the desk kit | From Thu 3 Dec |

Never: Instagram, Facebook or TikTok fetching; Google Maps pages fetched by us; anything past a block, login, CAPTCHA or rate limit (hard rule 1).

## 6. Founder inputs

| By | Input | Unblocks |
| --- | --- | --- |
| Tue 1 Dec, before 18:00 | Lift the launch hold for this plan | Batch A |
| Tue 1 Dec | `plan/13` N-1 to N-23, or "all recommended" | G0 |
| Tue 1 Dec | 13 data decisions (`knowledge/research/2026-11-30-free-sustainable-place-data.md` s9), or "all recommended" | B43, B26b-lite, RS |
| Tue 1 Dec | Ratings source: vendor now or free Google key | RS, B27 switch |
| Wed 2 Dec | Model key (open-model host, $30 a month cap) | B28 live, poster reader |
| Wed 2 Dec | Staging hosting and database accounts | B34b |
| Wed 2 Dec | Prototype v2 look and the tabs question | UI-1, UI-2 |
| Thu 3 Dec | Yes or no per ticket site after the terms read | Nightly schedule |
| Fri 4 Dec | Start Meta business verification; request the D-U-N-S number | WhatsApp live, iPhone later |
| Fri 4 Dec | Desk phone and SIM (about KSh 100) | Desk booking |
| Sun 6 Dec | Name 3 or 4 crews (about 20 people) | Friends alpha about 17 Dec |
| Mon 7, Tue 15 Dec | Walk the staging link on his phone | Sprint sign-off |

If an input is late, the workstream runs on fixtures or the server database and switches over when it lands.

## 7. Not done in two weeks

| Not done | Why | Stand-in on 15 Dec |
| --- | --- | --- |
| iPhone app (TestFlight, App Store) | D-U-N-S 2 to 3 weeks, then review | Web app on the home screen |
| Play Store listing | Account and review | Android test build |
| Live WhatsApp numbers for everyone | Meta verification and templates | Test number on 5 phones; links for everyone |
| Instagram and Facebook sources | Meta App Review | Ticket, press, poster and Plansy signals |
| Live M-Pesa | Live till and licensed partner | Square up calculator |
| Advocate review, ODPC | Advocate's calendar | Friends alpha only, named testers |
| Paid Plan groups (WG5, WG6) | Only if the hand-run test passes | WG-T later, as `plan/13` sets |

## 8. Running it

- Orchestrator: server orchestrator (`tmux -L orch` on `jenga-cloud`) launches server batches; cloud sessions need Nilay's own words in the turn that starts them; merges only on the Mac, one batch a day, lean local checks (rule 11).
- Usage: read `ssh jenga-cloud ~/Work/bin/usage-reading` before each batch. Nothing new from 85%; at 90% commit, push, update `STATUS.md`, stop. If a batch cannot launch, it moves to the next reset and the cut line (`plan/13` 3.7) is applied in its order. First to move: UI-2b, PW, AL.
- Never cut: Simple mode, guest page, open vote with Maybe, self booking and the desk, the night, Square up, Takes, "Did you go?", privacy routes, security review, scorecard.
- Progress: a daily line in `TRACKER.md` log; this file's tables updated on each merge; the Claude Doc checklists ticked at each sprint end.
