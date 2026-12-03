# Review: plansy-bplan plan, round 1

Date: 3 Dec 2026
Reviewer: fresh review
Under review: `plan/PLANSY-BUILD-PLAN-2026-12-03.md` and `.handover/plansy-bplan-plan.md` at `761e128c` (tip of `oracle/plansy-bplan-plan-mac`)
Checked against: `origin/main` at `7cf1cff0` (fetched 3 Dec evening), the plan of record `origin/oracle/tonightly-explore-plan-mac`, open branches on `origin`, and the sprint plan `agency-plan/plans/SPRINT-PLAN-2026-12-02.md` (sections 4, 7, 11, 12, 15)
Verdict: **FIX NEEDED**
Counts: 0 blockers, 6 majors, 12 minors

Line numbers are lines of the plan file unless a file is named.

## What is right

- Row ids are unique. 190 rows: 58 `pex`, 132 `pbp`. `pbp19` and `pbp122` to `pbp129` are unused, as line 731 says. Priority numbers are unique and match the ids.
- `grep -c '| READY |$'` gives 15. The 15 are `pbp01` to `pbp12`, `pex16`, `pex18`, `pex61`. All have After "none" and "Can run on: mac".
- Every new file a READY row creates is free on `origin/main` and on every branch (`docs/product/21-*`, `22-*`, `ops/goodfor/`, `ops/coverage/`, `cost-map.ts`, `rules-share.ts`, `fact-set.ts`, `copylint*`, `source-register.csv`, `weekly-programmes.csv`, the two research notes).
- The files READY rows build on exist on main: `services/agents/eval/` (suites, reports, bakeoff sets with `venue-replies.ts` at 36 cases), `services/agents/src/guardrails/cost.ts`, `services/discovery/src/discovery/extract.py`, `budget.py`, `adapters/__init__.py`, `ops/tools/tests/`, `ops/events/README.md`.
- No READY row makes a real Meta or TikTok call, logs in, needs a key, an account, a database or money. No row anywhere scrapes against bot checks or logs in. Instagram, Facebook, TikTok and X pages are never fetched (lines 45, 249). Google pages are never fetched (line 44).
- D20 marks: the 11 decisions marked D20 (1, 7, 9, 10, 11, 13, 14, 15, 16, 17, 18) map to PX-D1, D2, D4, D3, D10, D9, D8, D11, D5, D6, D7 in sprint section 11, as the plan says. Decision numbers cited in rows (for example `pbp21` 36, `pbp34` 24, `pbp39` 21, `pbp99` 31 and 39, `pex80` to `pex88`) point to the right rows.
- No mention of Claude or of any AI vendor in the plan, the hand-over or the four commit messages. No co-author line. No personal data: the people and venues in section 3d are made up.

## Majors

1. **[major] line 739, 36; hand-over lines 26 to 30. There are two versions of this plan, and the other one is the reviewed one.** `origin/oracle/plbplan` copied this file at `761e128` (commit `2f08180b`, "copy the Plansy build plan ... from oracle/plansy-bplan-plan-mac at 761e128"), ran two review rounds and two fix rounds on it (`.review/plbplan-r1.md`, `-r2.md`; fix2 at `d0fd9b21`, 20:45 on 3 Dec). That copy has 191 rows, a new row `pbp19`, and **10** READY rows. This branch still says 15. Both branches write the same path `plan/PLANSY-BUILD-PLAN-2026-12-03.md`, so whichever merges second conflicts on about 100 lines, and a brief writer reading this branch starts five rows the fixed copy holds back. Fix: make one copy the plan. Either merge `origin/oracle/plbplan` (its plan file and fix hand-overs) into this branch and update the hand-over's READY list to the fixed list, or mark this branch superseded in its hand-over ("Status: superseded by `oracle/plbplan`; do not brief from here") and do not merge it.

2. **[major] lines 774, 779, 780, 785, 933. Five READY rows add a CSV under `ops/` that the ops check refuses, and none owns the check.** On main, `ops/tools/opscheck.py` `cmd_validate` (around line 344) fails on any CSV under `ops/` that is not in `SPECS`, with "unknown CSV (add it to SPECS in ops/tools/opscheck.py)", and `ops/tools/tests/test_opscheck.py:129` (`test_repo_files_pass`) runs `validate` on the real folder. So `pbp01` (`ops/sources/source-register.csv`), `pbp06` (`ops/events/weekly-programmes.csv`), `pbp07` (`ops/goodfor/lexicon.csv`), `pbp12` (`ops/tools/copylint-words.csv`) and `pex61` (its sample list, if it sits outside a `tests/` folder) each break the ops test, or each edit the same `SPECS` block. That block is also edited on two open branches: `origin/oracle/pex04` and `origin/oracle/pex05` both change `opscheck.py` and `test_opscheck.py`. The READY rows are therefore not disjoint. Queued `pbp16` (line 789) has the same trap. Fix: add one small row before them that registers the new files in `SPECS` (after `pex04` and `pex05` merge), put it in the After of `pbp01`, `pbp06`, `pbp07`, `pbp12` and `pbp16`, and put `pex61`'s sample under `ops/tools/tests/fixtures/`. This is what `oracle/plbplan` did with `pbp19`.

3. **[major] line 805; hand-over lines 28, 32. `pex16` is marked READY but is already built and in review.** `origin/oracle/pex16` holds the build (`c78c7c83`, "pex16 buildc", from 17:48 EAT on 3 Dec) and review round 1 (`.review/pex16-r1.md`: 15 findings, 1 major). A brief for it would start a second build of the same row on the same files. The build also went beyond the row's Owns: it changes `services/discovery/src/discovery/cli.py`, `config.py` and `schedule.py` too, so "its files overlap no open row" is no longer true (`cli.py` is also changed by `pex10`). Fix: status "built, review round 1 has 1 major: `oracle/pex16`"; add the three files to Owns; take it off the READY list (14, or fewer after majors 2, 4 and 5); update line 36, line 994 ("15 startable rows") and the hand-over.

4. **[major] line 779 (also 172, 789). READY row `pbp06` collects facts from venues' own page text on sites whose terms nobody read.** The plan's own legal table (lines 137 to 141) says a site whose robots.txt allows and whose terms are unread is "Feed, terms [U]" or "Ask Nilay", never "Clear", and only "Clear" may be used by a row. Decision 4 (line 1009, new, unanswered) asks exactly this question for venue sites and recommends reading **markup** only, not page text. `pbp06` reads page text. Its guard "a venue whose page says its content may not be copied is left out" only catches a notice on the page itself, not the site's terms page. Repo hard rule 1 says "honour terms". So a startable row depends on an unanswered decision. Queued `pbp16` (150 places) does the same. Fix: status "held: decision 4" for `pbp06` and `pbp16`; line 172's legal status "Ask Nilay (decision 4). Held: `pbp06`"; add both to decision 4's Waits; add "terms page link and date read" to both done lines.

5. **[major] line 775. READY row `pbp02` (trending and good-for spec) builds on a spec that is not merged.** Doc `20` (`docs/product/20-explore-and-things-to-do.md`, row `pex02`) owns the windows, reason codes and consent map that `pbp02` must also write. It is not on main; it is in its second fix round (`origin/oracle/pex02`, "fix2" merged into the branch at 17:36). Other rows that build on doc 20 wait for it (`pex05`, `pex40`: After `pex02`; `pex20`: After `pex03` clean). `pbp02` says After "none", and its review `pbp13` (line 786) does not check it against doc 20. Two specs can then disagree on the shared contract. Fix: After "`pex03` clean", status queued; say in the row that doc 21 cites doc 20 for windows, reason codes and consent and defines none of them again; add doc 20 to `pbp13`'s check list; add `pbp02` to the `pex02-fix1` line of the in-flight table (line 756).

6. **[major] lines 844, 851, 962; 905, 907, 921; 918, 919. Later rows own the same file with no After path between them, so the server can start them together.** Checked by walking the After graph:
   - `packages/ranking/src/trending.ts`: `pbp32` (After `pltrend` merged), `pbp39` (After `pex15`), `pbp119` (After `pex24`, `pbp48`). No path between any two.
   - `apps/api/src/modules/ask/store.ts`: `pbp73` (After `pex44`), `pbp75` (After `pbp74`), `pbp89` (After `pbp86`). No path between `pbp73` and the other two.
   - `apps/admin/app/(console)/cost/`: `pbp86` (After `pbp74`) and `pbp87` (After `pbp73`). No path.
   The plbplan round 1 review lists more pairs of the same kind (`finder/answer.ts`, `booking/reply.ts`, `plan/manager.ts`, `finder/rules.ts`, `notify/src/catalogue.ts`). Fix: for each pair add the earlier row to the later row's After (for example `pbp39` After `pbp32`; `pbp119` After `pbp39`; `pbp75` After `pbp73`; `pbp89` After `pbp75`; `pbp87` After `pbp86`), and add a line under "How to use it" (line 729): "Two rows that own the same file always have an After path between them."

## Minors

1. **[minor] lines 822, 825, 996. Two wave 2 rows wait for later waves.** `pbp27` After `pex30` (wave 3). `pbp30` After `pex60` (wave 5). The order is right, but wave 2 cannot finish before wave 5, and line 996 ("after wave 2, about 25 rows, Explore has events") overstates. Fix: move `pbp27` to wave 3 and `pbp30` to wave 5.

2. **[minor] lines 3, 87 to 89, 108, 754 to 756, 813, 834, 875, 877. The state is stale against work started after 16:24.** Main is now `7cf1cff0`: `plwa` is merged (line 108 says "waits for merge"). `origin/oracle/pltrend` has `pltrend-fix1a` finished and merged into the branch (line 89 and 754 say pending). `origin/oracle/pex02` has fix2 merged (line 87, 769 say fix round 1 running). Builds exist on `origin/oracle/pex24`, `pex30`, `pex42` and `pex44` (each with a review round), but their rows say "queued" or "gated". `pex30` was built before its After rows `pex20` and `pex14`, so its After no longer describes what happened. Fix: refresh section 1 and the status column of these rows, and note that `pex30` and `pex44` were built ahead of their After rows.

3. **[minor] line 695 (also 783, 790). The plan says "36 [venue replies] exist today". Main also has a 300-reply set.** `services/agents/eval/suites/sets.ts:224` builds `REPLY_SET` of 300 (spelling variants of base replies), and `suites.test.ts:15` holds its size; `REPLY_ATTACKS` holds the traps. `pbp10` and `pbp17` grow the separate 36-case bake-off set (`bakeoff/sets/venue-replies.ts`) to 300. Fix: say which set is meant, why there are two, and whether `pbp10` should feed `REPLY_SET` instead.

4. **[minor] lines 782, 784. `pbp09` and `pbp11` need a file they do not own, which an open branch changes.** `pbp11`'s done line says "the set loads in the suite runner". The runner is `services/agents/eval/suites/run-suites.ts`; `origin/oracle/pex44` adds an Explore suite there and edits `suites.test.ts` and `run.ts`. `pbp09` measures the rules "on main" while `pex44` and `oracle/plask` change `finder/rules.ts`. Fix: `pbp11` done line "the set loads in its own loader test" (no runner edit); `pbp09` "run again after `pex44` and `plask` merge".

5. **[minor] lines 31, 187, 1007. Luma's terms are quoted without their exception.** The facts note (`origin/oracle/pex01`, `knowledge/research/2026-12-explore-source-facts.md` line 38) reads the terms as "no use of site content without express written permission, except ... through our publicly supported interfaces". The feed on main (`services/discovery/config/cities/nairobi.toml`, `luma:nairobi`) is Luma's public city iCal feed. So the open question is whether the feed is a "publicly supported interface", not a flat bar. Fix: quote the exception in all three places, and in decision 2 give one recommendation instead of "(b) if you want no risk; otherwise (a). Your call", for example "(a): keep the feed (likely a supported interface), never read pages, ask Luma in writing; switch off if they say no".

6. **[minor] line 1006. Decision 1 is marked "D20, was PX-D1", but its option (a) is not PX-D1 (a).** D20 took PX-D1 (a): "switch on Ticketsasa **and Quicket** once you have read their terms yourself". The plan's (a) keeps Quicket to a partner feed only. The plan's version is stricter, which is fine, but the label says Nilay already answered it. Fix: "D20 took PX-D1 (a); this narrows Quicket to a partner feed because its robots.txt blocks 138 named bots [F]".

7. **[minor] lines 739, 1030, 1053, 1055. Line 739 says READY rows need nothing undecided, but three lean on open decisions.** `pbp02` and `pbp07` build the 10-tag list (decision 20, not D20). `pbp03` writes the targets (decision 38). `pbp01` names an owner per source (decision 40). Each can be built on the recommended option. Fix: say so in each row ("built on option (a); a different answer adds work").

8. **[minor] hand-over lines 32 to 34. `pex18`'s After was changed and not said.** In the plan of record `pex18` has After `pex17`; here it is "none". The hand-over names only `pex16` and `pex61`. The change looks safe (`pex17` owns `opscheck.py` and `monitor.py`, not adapter files). Fix: add `pex18` to the hand-over note. Also say that `pex88` is new (the plan of record ends at `pex87`).

9. **[minor] line 739; hand-over line 28. The usage line is not mentioned.** Sprint plan section 15 records 96% of the weekly allowance at 11:46 EAT on 3 Dec, with the reset on Tue 8 Dec 18:00. Repo rule 5: launch nothing new from 85%. "Can start now" on Mac rows does not say whether they wait for the reset or run on the API overflow (D14, D15: server parts only). Fix: one line under "Status": "READY means nothing blocks the work; launching still follows the usage line (after the Tue 8 reset, or on the overflow if the orchestrator moves it to the server)".

10. **[minor] line 779. `pbp06` is too big for one 30 to 90 minute row.** 60 hand-checked weekly programmes, each with robots.txt, a source link, at least 5 per weekday, and (after major 4) the terms page. The similar `pex05` (120 rows) came back as an "unverified first pass, confidence 0.3", and its round 2 review found 2 blockers. Fix: split into two rows of 30 (weeknights, weekends), each with a spot-check of 5 rows in the done line.

11. **[minor] line 781. `pbp08`'s test will fail on the next merge that adds a model task.** `oracle/p10b29` (booking agent) and `oracle/pex44` both touch model call sites. That is the point of the test, but nobody owns the follow-up. Fix: add to the row "the row that merges second adds its tasks to the map", and name the scope (the `task:` call sites under `services/agents/src`, plus or minus `apps/api/src/modules/ask` and the Python reader).

12. **[minor] line 777, 712, 714. `pbp04`'s done line asks to confirm "every [U] in section 6", but section 6 has only two [U] marks (lines 712, 714), and neither is a fact the row lists.** Fix: "confirms or corrects every fact in this row's list and the [V] prices used in section 6d".

## The 15 READY rows, one by one

| Row | Startable now? | Why |
| --- | --- | --- |
| `pbp01` | After major 2 | New files free; its CSV breaks the ops test (major 2); owner leans on decision 40 (minor 7) |
| `pbp02` | No | Builds on unmerged doc 20 (major 5) |
| `pbp03` | Yes | Doc 22 free; targets lean on decision 38 (minor 7) |
| `pbp04` | Yes | Logged-out look-up; done line needs minor 12 |
| `pbp05` | Yes | Lookup; the booking-agent questions must read `oracle/p10b29`, not main |
| `pbp06` | No | Page text on sites with unread terms (major 4); CSV (major 2); size (minor 10) |
| `pbp07` | After major 2 | CSV (major 2); tag list leans on decision 20 (minor 7) |
| `pbp08` | Yes | `guardrails/` on main; minor 11 |
| `pbp09` | Yes | Eval cases carry `language`; minor 4 |
| `pbp10` | Yes | 36-case file on main; minor 3 |
| `pbp11` | Yes, with minor 4 | Runner file is on an open branch |
| `pbp12` | After major 2 | Its word list is a CSV under `ops/` |
| `pex16` | No | Already built and in review (major 3) |
| `pex18` | Yes | `adapters/__init__.py` touched by no open, unmerged branch (`plsocial-fix1` is merged); minor 8 |
| `pex61` | After major 2 | Keep the sample under `ops/tools/tests/` |

So, as written, 8 rows are startable without change (`pbp03`, `pbp04`, `pbp05`, `pbp08`, `pbp09`, `pbp10`, `pbp11`, `pex18`); 4 more after the small `SPECS` row of major 2 (`pbp01`, `pbp07`, `pbp12`, `pex61`); 3 are not (`pbp02`, `pbp06`, `pex16`).

## Checked against the older review

`origin/oracle/plbplan:.review/plbplan-r2.md` (and its round 1) reviewed a copy of this same file at `761e128`. Its four round 1 majors recur here unchanged, because this branch was never fixed: the `ops/` CSV owner (major 2 here), `pbp06` and unread terms (major 4), `pbp02` on doc 20 (major 5), and later rows sharing files (major 6). Its round 2 minor on `pex16` being built is major 3 here. Each was re-checked against the files above, not copied.

## Tests run

```
$ grep -c '| READY |$' plan/PLANSY-BUILD-PLAN-2026-12-03.md
15
$ python3 (row parser over section 7)
190 rows; 58 pex, 132 pbp; duplicate ids: none; duplicate Pri: none
pbp unused: 19, 122-129
After ids that do not exist: none
Later-wave After: pbp27 (w2) after pex30 (w3); pbp30 (w2) after pex60 (w5)
$ git show origin/main:ops/tools/opscheck.py | sed -n 340,350p     -> unknown CSV rule
$ git diff --name-only origin/main...origin/oracle/pex16            -> extract.py, budget.py, cli.py, config.py, schedule.py, tests
$ git diff --name-only origin/main...origin/oracle/pex44            -> eval/suites/run-suites.ts, suites.test.ts, run.ts, ...
$ grep -n -i -E 'claude|anthropic|opus|sonnet|haiku|fable|gpt|openai|gemini|llama|qwen|mistral' plan/... .handover/...   -> none
```
