# Hand-over: plansy-bplan plan

Status: finished

Task: one Plansy build plan, `plan/PLANSY-BUILD-PLAN-2026-12-03.md` (task A1 of the PL-A batch session).
Branch: `oracle/plansy-bplan-plan-mac`, cut from `origin/main`. The brief names `oracle/tonightly-bplan-plan-mac`; that name is held by an old empty worktree, so this branch was used instead.
Written: 3 Dec 2026, on the Mac. Effort: high.
Files changed: this file and the plan. Nothing else. No code, no installs, no servers, nothing sent, no sign-ups.

## What the plan holds

1. What we have (state at 16:00 EAT, 3 Dec; main moved from `2de7710` to `761daea` during the work, which merged `pllo` link-out tracking).
2. Crawlers and sources: about 100 Nairobi sites and accounts by name, each with what we take, how, how often, where kept, terms and legal status. Terms not read say [U].
3. Explore and Tilly as one: the one request, Tilly's tools, the booking hand-off, 10 golden journeys with a test each.
4. Trending and good for: windows, real reasons, 10 tags with evidence and confidence, the UI, how Tilly uses them.
5. Stickiness, honestly: the weekly loop, measures and targets, 6 experiments, the no-dark-patterns list.
6. Cost: the ladder per request kind, caps, kill switch, meter, eval sets, cost per user at 1k, 10k, 100k.
7. One queue: 58 `pex` rows (ids kept) and 132 new `pbp` rows (`pbp01` to `pbp141`; `pbp19` and `pbp122` to `pbp129` unused), in 6 waves.
8. 47 decisions for Nilay; 11 already answered for now by sprint decision D20. Plus a "not verified" table.

> **Changed after review round 1 (`plbplan-fix1`, see `.handover/plbplan-fix1.md`).** The plan now has 191 rows (133 `pbp`; `pbp19` is used) and **10** READY rows (now **9**, see "4 Dec, Mac" below): `pbp03` `pbp04` `pbp05` `pbp08` `pbp09` `pbp10` `pbp11` `pex16` `pex18` `pex61`. `pbp01`, `pbp07` and `pbp12` wait for `pbp19`; `pbp02` waits for `pex03` clean; `pbp06` and `pbp16` are held for decision 4. The text below is the first draft's record and is left as it was written.

## READY rows (exactly 15)

`pbp01` `pbp02` `pbp03` `pbp04` `pbp05` `pbp06` `pbp07` `pbp08` `pbp09` `pbp10` `pbp11` `pbp12` `pex16` `pex18` `pex61`

Count check run: `grep -c '| READY |$' plan/PLANSY-BUILD-PLAN-2026-12-03.md` gives 15.
All 15 run on the Mac, need no database, key, account or money, and depend on nothing unmerged. None is a ticketing reader. None makes a real Meta or TikTok call. Rows `pex80` to `pex88` stay held.

Two notes on the three `pex` rows:
- `pex16` and `pex61` had an After in the plan of record (`pex15`, `pex14`) that was lane order only. Their files overlap no open row, so After is "none" here. Check this when the brief is written.
- `pex83` is "queued" in the agency build plan and "held" here, as the PL-A session was told (decision 47 asks Nilay).

## Decisions list

Sources and terms (none is in a startable row):
1. Ticketing sites: Ticketsasa, Mookh, Quicket, Hustlesasa stay off (D20).
2. Luma: on today, but its terms bar use of content without written permission. New.
3. Public RSS feeds whose terms nobody read (about 30 sites). New.
4. Page reads on sites marked "ask Nilay" (KICC, National Museums, Goethe-Institut, Two Rivers, The Hub Karen, Century Cinemax). New.
5. Sites marked "no" stay off; Nilay sends the 7 partner emails. New.
6. Meetup, Eventbrite, aggregators. New.
7. Meta business verification and App Review (D20).
8. Google data: vendor file paused; never good-for evidence.
9. Brave search key, 3 Jan (D20).
10. A small open model on our own server, nights only, also for our own Takes (D20, narrowed).
11. Newsletter inbox (D20).
12. Future: user-connected social accounts.
13. Foursquare open places (D20).
14. Second city: Mombasa (D20).
15. Free keys for other cities (D20).

Explore, trending, good-for, UI:
16. Where the new parts sit; the time switch; "Tomorrow" (D20).
17. Things to do as a kind (D20).
18. Personalisation consent words; advocate check (D20).
19. Tilly reads live pages from an allow-list or a block list. New.
20. The good-for list.
21. May outside buzz order the Trending lists.
22. Who publishes a trending item.
23. How many people make something trending.
24. "Booked out last Friday".
25. The cheap-eats line and "big group".
26. Telling the venue the occasion.
27. Public web pages for the lists.
28. The buzz page: name, and ship before Meta approves.
29. Tilly on other screens; voice on the web.
30. Holds; the after-save tray.

Stickiness:
31. Weekly alert cap.
32. Thursday push on or off by default (two earlier plans disagree). New.
33. Friends' activity: a Sunday card.
34. Taste-match alert and trending in alerts.
35. "Tell me when one shows up".
36. Read feeds by day, every 3 hours.
37. Experiments in a small beta.
38. First targets for the new measures.
39. Automatic quietening.
40. Who is the curator.

Cost:
41. Rules before the model.
42. No GPU; free allowances for tests only.
43. Caps; what happens when the free search credit runs out.
44. Speech and text recognition on the phone.
45. Venue replies if no open model passes the gate.
46. How Tilly stays free; the cost target.

Queue:
47. Copy the `pbp` rows into the agency build plan; must-haves before the beta; `pex83` queued or held. New.

## Not verified (full table in section 8f of the plan)

- Terms of about 60 named sites: not read. They are marked [U].
- The 68 feed seeds and the 120 things to do are still in check on their branches. Two malls have different addresses in the facts note and the seed list.
- Whether Luma's terms cover its calendar feed.
- What `pltrend-fix1` and `plask-fixf` will change: pending on the server, not seen.
- Every cost figure: worked out from 30 Nov prices and assumed use.
- `docs/product/19-social-buzz.md` and `plan/10` were used through the earlier plans' citations, not re-read line by line.
- Owns paths for rows that build on unmerged branches (trending, booking agent).

## Next

- A brief per startable row (the 15 above).
- The orchestrator's owner copies `pbp01` to `pbp141` into the agency build plan (decision 47).
- A review of this plan, as for any plan (rule 7).


## 4 Dec, Mac: the two copies joined; pex16 off READY

- Two branches held this plan: `oracle/plansy-bplan-plan-mac` (first draft, 15 READY) and `oracle/plbplan` (two review rounds, two fix rounds, 10 READY). `oracle/plbplan` (`a574d1d`) is merged into `oracle/plansy-bplan-plan-mac`, and its plan text is the one kept. Merge only this branch; `oracle/plbplan` needs no separate merge.
- A fresh review of the first draft (`.review/plansy-bplan-plan-mac-r1.md`, 0 blockers, 6 majors) was checked against the plbplan text. Majors 1, 2, 4, 5 and 6 are already fixed there. Major 3 was not: `pex16` was READY but is built on `oracle/pex16` and in review (round 1 found 1 major). It is now "in review", not READY.
- READY rows now (9): `pbp03` `pbp04` `pbp05` `pbp08` `pbp09` `pbp10` `pbp11` `pex18` `pex61`. Count check: `grep -c '| READY |$' plan/PLANSY-BUILD-PLAN-2026-12-03.md` gives 9.
- Also fixed: section 1 says `plwa` is merged.
- Decision 144: the plan has had its two review rounds (plbplan r1, r2). No third round. The minors below are open items.

### Open items (minors, not fixed)

1. `pbp27` and `pbp30` wait on rows in later waves.
2. Section 1 statuses: `pltrend` fix round finished; `pex24`, `pex30`, `pex42`, `pex44` are already built on their branches.
3. Section 6 says 36 venue replies; main also has a 300-reply set (`REPLY_SET` in `sets.ts`). Check before `pbp10` grows the 36-reply set.
4. `pbp11` may touch `run-suites.ts`, which `pex44` also changes: the brief should keep `pbp11` to its own files.
5. Luma terms are quoted without their "publicly supported interfaces" exception (decision 2).
6. Decision 1 is labelled as answered by D20, but its option (a) differs from D20.
7. READY rows lean on open decisions 20, 38 and 40 (tags, first targets, curator): briefs should treat those as drafts.
8. The hand-over does not record `pex18`'s changed After or the new `pex88`.
9. No mention of the 96% usage line.
10. `pbp06` is too big for one row (held anyway).
11. No row keeps `pbp08`'s cost map current after later merges.
12. `pbp04`'s done line does not match section 6.
