Check: 2
Fixed: 2
Still open: 0
Tests: pass

# Targeted check 2: the puiplan fix2 changes

Checked: the fix2 diff `f2992fcc..5450c599 -- design/PLANSY-UI-EXPLORE-2026-12-03.md`. `git log origin/oracle/puiplan` confirms `5450c59` is the fix2 commit ("booking no longer waits on the engagement plan; buzz gets server rows and a Trending now question"). It was merged into `oracle/puiplan` as `8840861`, and the plan has not changed since. Line numbers (L…) are lines of the plan at `5450c599`.

Sources read: the Explore plan and the engagement plan (`plan/EXPLORE-AND-TILLY-PLAN-2026-12-03.md` on `oracle/tonightly-explore-plan-mac`, `plan/EXPLORE-ENGAGEMENT-2026-12-03.md` on `oracle/tonightly-engage-plan-mac`). Also `packages/contracts/src/trending.ts` on `oracle/pltrend`, and from `main`: `packages/ranking/src/buzz.ts` and `buzzSheet.ts`, `supabase/migrations/20261203120000_b46_01_buzz.sql`, `packages/contracts/src/places.ts`, `packages/contracts/src/routes.ts` and `apps/api/src/modules/places/routes.ts`.

**In short.** Both round 2 majors are fixed, and the sources back the fix. Booking no longer waits behind the engagement plan. The talked-about page, shelves and buzz lines now read two server rows whose every field exists in the built buzz code on `main`. "Trending now" stays, and Q16 asks Nilay about it. All document checks pass. The fix added no blocker and no major. It added four minors and two lows (below); none blocks the plan.

## The two majors

| # | Verdict | Plan line | Source line | Note |
| --- | --- | --- | --- | --- |
| 1. Booking waited behind the engagement plan | **fixed** | L477 (`pui19` After `pui03`, `pui29`, Q11), L472 (`pui14` After `pui13`, `pui19`, `pex35`, pex02 merged, Q6; done line "come from the same request … no test compares the two lists"), L476 (`pui18` wave 4, after `pui14` and `pui19`), L323, L513, L516-532 (the count table) | Explore plan L420 (`pex35` after `pex34`), L384 (`pex02`), L430 (`pex40` after `pex02`); engagement plan L390 (`pex109` after `pex106`, `pex108`), L392 (`pex111` after `pex30`, `pex32`, `pex108`; "the 3 ideas equal the top 3 … for that crew's weekend") | By script: `pui19`, `pui20` to `pui23`, `pui25` and `pui40` now have 2 `pex` rows behind them (`pex02`, `pex40`), and none through `pui14`, `pui18`, `pex109` or `pex111`. Round 2 counted 33. `pui14` no longer waits on `pex111`: it waits on `pex35`, the Explore request (22 rows, stated). "Equal" is gone from the done line. "What waits" now has a count for every one of the 42 rows, and each count matches the script. The weekend Book button is in `pui14`'s scope; `pui19` only exports the sheet. |
| 2. The talked-about page and shelf had no data | **fixed** | L247-253 (2.3 "The data"), L466 (`pui08` on `pui41`/`pui42`), L467 (`pui09` after `pui41`), L483 (`pui26` after `pui41`), L495 (`pui38` after `pui42`, Q16), L496 (`pui39` after `pui42`, Q16), L498 (`pui41`), L499 (`pui42`), L500 (`pui43` held on Q16), L594 (Q16) | `trending.ts` on pltrend (`TrendingQuery`: `cityId`, `city`, `kind`, `limit`; `TrendingItem`: `rank`, `reasons`, `isNew`: no buzz); `ranking/src/buzz.ts` on `main` L13-27 (`BuzzLabel`: `label`, `mentions`, `families`, `ticket {signal, source, seenAt}`, `asOf`), L39-44 (`BuzzText`: `pill`, `line`, `spoken`), L129 (`buzzAllowedWith`), L152, L179; `buzzSheet.ts` L21-35 (`title`, `text`, `ticketLine`, `families`, `links {family, source, url, when}`, `footer`); `b46_01_buzz.sql` L81-101 (`ranking.buzz` with `city_id`, `score`, `held`), L400-416 (`buzz_labels` leaves out held, opted-out, cancelled and not-live items), L115 and L219 (`selling_fast_hours` 48) | Every field that `pui41` names exists in the built ranking code, so `pui41` truly needs no migration. `pui42` is the one place a window, "All", `thin` and `socialConnected` come from. Its order key (`ranking.buzz.score`) and its live and held filters exist on `main`. Its window rule rests on `pex30`, which it waits for. 2.3 says no pill is ever made from trending's counts, and that the two scores are separate. `pui38` and `pui39` keep "Trending now" and test that it is still there. Only the held row `pui43` removes it, on Q16 option (b). One gap is left in `pui26` (new minor 2 below). It is not part of the talked-about page or shelf that the major was about. |

## What the fix added (new findings)

No new blocker and no new major. Nothing is decided for Nilay: "Trending now" stays on the safe default and Q16 asks. No wait is hidden: every new wait is in the count table.

1. **[minor] L499, `pui42`: its migration has the same version as `pex114`.** `pui42` owns `supabase/migrations/20261208120000_pui_01_buzz_list.sql`. The engagement plan's `pex114` (L395 of that plan) owns `supabase/migrations/20261208120000_pex_07_ask_watch.sql`. Supabase keys migrations by that number, so whichever merges second breaks `supabase db reset` with a duplicate version. The fix hand-over calls the timestamp a proposal, but neither plan says the two clash. Fix: give `pui42` a free version (for example `20261208123000`) and say so.
2. **[minor] L483, L346, `pui26`: the seller's name and check time have no source when an event has no "Selling fast" label.** `pui26` says "the seller's name, the check time and the label come from the `buzz` field of the event reply (`pui41`)". But `buzz` (and `buzz.ticket`) is `null` unless the event has a label, and `buzz.ticket` is set only for `selling_fast` within 48 hours (`b46_01_buzz.sql` L361-367). The `Event` contract on `main` has `ticketUrl` (L75) and `lastChecked` (L71) but no seller name (`places.ts` L59-82). So on most events, "Get tickets ↗ … with its name and check time" (L346) has no data, and the test "every ticket button names its seller" cannot pass without a made-up name. Fix: take the check time from `Event.lastChecked` and the seller from the `ticketUrl` host (or add a seller field in `pui41`); keep `buzz.ticket` for Selling fast only.
3. **[minor] L495 against L195, `pui38`: the Explore shelf is fixed to Tonight.** 2.1 step 7 shows the shelf "only when at least 3 items have a buzz label in the window", meaning Explore's chosen window. `pui38` always asks `pui42` for `window=tonight`. On Explore with "This weekend" picked, the shelf would show tonight's talk and hide or show by tonight's count. Fix: on Explore, pass the selected window (Today stays Tonight), or change step 7 to say Tonight.
4. **[minor] L466-468, L474, L483, L526, `pui10`, `pui11`, `pui16`, `pui26`: Tilly anywhere, crew ideas and tickets now wait behind 17 server rows.** Making `pui08` wait for `pui42` (and so `pex30` and its chain: `pex01` to `pex05`, `pex10` to `pex14`, `pex20` to `pex24`) also holds back `pui10` (it mounts on `pui08`'s talk folder), `pui11`, `pui16` and `pui26`. Round 2 counted 0 `pex` rows behind them. This is stated in the table (L526, with the reason for `pui10`), so it is not hidden. But it is not needed: `pui08` tests on fixtures in the shape of the replies, so it needs the `/talk` contract, not `pui42`'s SQL. Fix: split `pui42` into the contract (zod shape in `buzz.ts` and the route-table line, after `pui41` only) and the SQL and route (after `pex30`). Then put `pui08` after the contract part.
5. **[low] L124: G4 still lists "Plan this" under `pui14` only.** "Plan this" is now `pui18`'s, and the slot's Book button is new. Fix: G4 rows `pui14`, `pui18`.
6. **[low] L323, L472: "the same Explore request as the nudge's ideas" holds only once `pex111` is built.** On `main` the nudge does not use the Explore request (`thursday-nudge.ts`), and `pui14` rightly no longer waits for `pex111`. Fix: add "once `pex111` is built".

Round 2 findings 3 to 8 were left on purpose and are not counted here. The unordered pairs in check 2b below are the same set as round 2 finding 3. The fix added no new unordered pair: `pui43`'s three mount files are ordered after every other row that edits them.

## The new rows `pui41` to `pui43`

| Row | Owns | After | Done line can be tested | Size | Migration |
| --- | --- | --- | --- | --- | --- |
| `pui41` | 8 paths. `places.ts`, `routes.ts`, `index.ts`, `modules/places/routes.ts` and `app.ts` are on `main`, and `getPlace` and `getEvent` both live in `modules/places/routes.ts` (L86, L127). The rest are marked new | none (true: the B46 code and SQL are on `main`) | yes: seeded rows, null cases, the 48-hour case, links, rounding, the old tests | 0.5, server; plausible for 30 to 90 minutes | none needed (checked: `buzz_labels` and `buzz_sources` exist) |
| `pui42` | 9 paths, all on `main`, new, or from `pui41` | `pui41`, `pex30` (16 `pex` rows, stated) | yes: pgTAP with a fixed clock, `thin` at 2 and 3, `socialConnected`, 48 hours, old tests | 0.6, at the top of the range (stated at L459) | named: `20261208120000_pui_01_buzz_list.sql`, a read function only, high risk, cap 4. The version clashes (new minor 1) |
| `pui43` | 9 paths. The six files marked from pltrend exist on `oracle/pltrend`; the three mount files are on `main` | `pui38`, `pui39`, `pui07`, `pui13`, `pui14`, pltrend merged, Q16 | yes: imported nowhere, the slot kept, the route and queue tests still pass | 0.2 | none |

**Field table** (`pui08`, `pui09`, `pui26`, `pui38`, `pui39`; checked against the source, not the fix hand-over's table):

| Field drawn | Source | Holds |
| --- | --- | --- |
| Label, pill, line, spoken text | `BuzzLabel.label`, `buzzText()` (`buzz.ts` L86-127) | yes |
| Count (pill rounded down, sheet exact) | `roundDownTwoFigures` (`buzz.ts` L66), `familyLine` (`buzzSheet.ts` L60) | yes |
| Source families | `BuzzLabel.families`, `byFamily` | yes |
| Source line on a row | `pui42` `sourceLine`, built from `families` and `newestAt` or `ticket` | yes (new field, defined in `pui42`) |
| Link | the item's page (`href`); the credit links are `buzzSheet().links` | yes |
| Check time | `asOf` (`computed_at`), `ticket.seenAt`, `links[].when` | yes |
| Window, "All", `thin`, `socialConnected` | `pui42` only, on `pex30`'s windows | yes, once `pex30` is built |
| Selling fast and its seller | `buzz.ticket` (48 hours, from the refresh) | yes |
| Ticket button's seller and check time on an event with no label | none (`Event` has `ticketUrl` and `lastChecked`, no seller) | **no** (new minor 2) |
| "Trending now" kept beside the shelf | pltrend's parts, untouched | yes (Q16 default) |

## Rules

- Only the plan and the fix hand-over changed: `git diff --name-only f2992fcc 5450c599` and `f2992fcc..origin/oracle/puiplan` both print `.handover/puiplan-fix2.md` and `design/PLANSY-UI-EXPLORE-2026-12-03.md`.
- No secret, no real person, no client data added. No assistant or vendor name in the plan (check 5). No row buys, signs up or spends; nothing runs CI.

## Document checks

All checks were run with one script kept outside the repo (`check_c2.py` in this session's scratch folder). It reads only through plain `git show`, `git cat-file -e`, `git ls-tree`, `git diff` and `grep`. No installs, builds, package tests or servers. The plan was read at `5450c599`, and the two other plans on their own branches.

| # | Check | Result |
| --- | --- | --- |
| 1 | Row ids in block 133 each once; the stated total, % and held rows match the table | pass: 42 rows, 42 ids, 17.9 %, held `pui31 pui32 pui33 pui43` = 1.2 % |
| 2 | Every After id exists; no cycle inside the plan or across the three plans (as written, and with the asked `pex41`/`pex42` changes); no row needs a later wave; no non-held row needs a held one | pass |
| 2a | The `pex` count behind every row equals the "What waits" table | pass: 42 of 42 rows match |
| 4 | Every Owns path is on `origin/main`, or marked new, or from a branch or row (and found there) | pass: 73 on `main`, 57 new, 25 from a row or branch, 0 missing |
| 4b | New rows `pui41` to `pui43`: Owns, After, done line, size, migration named | pass (see the table above; the version clash is new minor 1) |
| 5 | `grep -n -i -E "claude\|anthropic"` on the plan | pass: prints nothing, exit 1 |

My first run reported two failures. Both were my script's parsing, not the plan:
- A 60-character window missed the long marker "(new, unless a crew page exists by then; …)" on `pui16`'s crew page path.
- The table reader counted ids named in brackets ("through `pui42`") as rows of that line.

I fixed both and re-ran. The output below is the second run.

```
== 1. Row ids in block 133 ==
rows: 42 | distinct ids: 42 | ids used twice: [] | rows without 13 columns: []
Pri number differs from id number: []
ids missing from pui01..pui43: ['pui24']
stated total: ('42', '17.9', 'four', '1.2')
sum of %: 17.9 | held rows: ['pui31', 'pui32', 'pui33', 'pui43'] | held %: 1.2
intro says 42 build rows: True
RESULT 1: pass

== 2. After column ==
pex rows read from the two other plans: 111 (overlap [])
unknown After entries: []
other After names (branches, questions): ['Q10', 'Q11', 'Q12', 'Q15', 'Q16', 'Q2', 'Q6', 'Q8', 'Q9', 'none', 'p10b29 merged', 'plskin merged', 'pltrend merged']
cycle among pui rows: None
cycle across the three plans, as written: None
cycle across the three plans, with the asked changes (pex41, pex42 after pui30, pui36): None
pex rows whose After names a pui row: []
rows that need a row of a later wave: []
not-held rows that need a held row: []

pex rows behind each row (by script):
   45: pui28
   43: pui27
   32: pui18
   24: pui12 pui33 pui43
   23: pui07 pui39
   22: pui14 pui17
   21: pui32
   17: pui08 pui09 pui10 pui11 pui16 pui26 pui38
   16: pui42
    4: pui34 pui35
    2: pui03 pui13 pui15 pui19 pui20 pui21 pui22 pui23 pui25 pui30 pui37 pui40
    1: pui31
    0: pui01 pui02 pui04 pui05 pui06 pui29 pui36 pui41

booking rows, what is behind them:
  pui14 wave 3: After [`pui13`, `pui19`, `pex35`, pex02 merged, Q6] | 22 pex  | through []
  pui17 wave 3: After [`pui13`, `pui14`, `pui02`] | 22 pex  | through ['pui14']
  pui18 wave 4: After [`pex109`, `pui03`, `pui08`, `pui14`, `pui19`, Q15, Q11] | 32 pex  | through ['pui14', 'pex109']
  pui19 wave 3: After [`pui03`, `pui29`, Q11] | 2 pex ['pex02', 'pex40'] | through []
  pui20 wave 4: After [`pui19`, p10b29 merged] | 2 pex ['pex02', 'pex40'] | through []
  pui21 wave 4: After [`pui20`] | 2 pex ['pex02', 'pex40'] | through []
  pui22 wave 4: After [`pui21`] | 2 pex ['pex02', 'pex40'] | through []
  pui23 wave 4: After [`pui22`] | 2 pex ['pex02', 'pex40'] | through []
  pui25 wave 4: After [`pui20`, `pui02`] | 2 pex ['pex02', 'pex40'] | through []
  pui40 wave 4: After [`pui23`, `pui25`] | 2 pex ['pex02', 'pex40'] | through []
pex30 closure (15 + itself): ['pex01', 'pex02', 'pex03', 'pex04', 'pex05', 'pex10', 'pex11', 'pex12', 'pex13', 'pex14', 'pex20', 'pex21', 'pex22', 'pex23', 'pex24']

'What waits' table: 42 rows named | rows missing from it or with a different count (table, script): {}
RESULT 2: pass

== 2b. Files in the Owns of more than one row, unordered pairs ==
  apps/mobile/src/features/explore/ExploreScreen.tsx: pui07 pui38 pui43 | NOT ordered: [('pui07', 'pui38')]
  apps/mobile/src/features/plan/screens/Booking.tsx: pui10 pui19 pui20 pui21 pui22 pui23 | NOT ordered: [('pui10', 'pui19'), ('pui10', 'pui20'), ('pui10', 'pui21'), ('pui10', 'pui22'), ('pui10', 'pui23')]
  apps/mobile/src/features/plan/screens/PlanHome.tsx: pui10 pui20 | NOT ordered: [('pui10', 'pui20')]
  apps/mobile/src/features/talk/: pui08 pui10 pui18 | NOT ordered: [('pui10', 'pui18')]
  apps/mobile/src/features/tonight/TonightScreen.tsx: pui01 pui13 pui14 pui38 pui43 | NOT ordered: [('pui13', 'pui38'), ('pui14', 'pui38')]
  packages/ui-native/src/v2/index.ts: pui03 pui04 pui05 pui29 pui36 | NOT ordered: [('pui03', 'pui04'), ('pui03', 'pui05'), ('pui03', 'pui36'), ('pui04', 'pui05'), ('pui04', 'pui36'), ('pui05', 'pui29'), ('pui05', 'pui36')]
  packages/ui-native/src/v2/stories.tsx: (the same seven pairs)
  packages/ui-web/src/v2/index.ts: pui03 pui04 pui06 pui29 pui36 | NOT ordered: [('pui03', 'pui04'), ('pui03', 'pui06'), ('pui03', 'pui36'), ('pui04', 'pui06'), ('pui04', 'pui36'), ('pui06', 'pui29'), ('pui06', 'pui36')]
  packages/ui-web/src/v2/stories.tsx: (the same seven pairs)

== 4. Owns paths ==
paths: on origin/main 73 | marked new 57 | marked from a row or branch 25
not on origin/main and not marked: []
marked from a branch but not on it: []
marked from a row but not in that row's Owns: []
RESULT 4: pass

== 4b. New rows pui41 to pui43 ==
  pui41: wave 1 | kind build-plus | where server | % 0.5 | status proposed | After [none] | migrations [] | done-line words 109
  pui42: wave 2 | kind build-plus | where server | % 0.6 | status proposed | After [`pui41`, `pex30`] | migrations ['supabase/migrations/20261208120000_pui_01_buzz_list.sql'] | done-line words 100
  pui43: wave 3 | kind build | where mac | % 0.2 | status held: Q16 | After [`pui38`, `pui39`, `pui07`, `pui13`, `pui14`, pltrend merged, Q16] | migrations [] | done-line words 33
migration versions used by more than one plan, or already on main: {'20261208120000': ['EXPLORE-ENGAGEMENT-2026-12-03.md', 'UI plan']}

== Questions ==
questions: 16 | without 6 columns: []
Q16 present: True | its rows: `pui38`, `pui39` (written for (a)); `pui43` (held; built only for (b))
  pui38 has Q16 in After: True
  pui39 has Q16 in After: True
  pui43 has Q16 in After: True
rows that remove TrendingNow/TrendingSection: ['pui43']
lines that still say the shelf replaces or takes the place of Trending:
  L496: pui39 ... **under pltrend's `TrendingSection`, which stays** ...
  L500: pui43 Remove "Trending now", **only if Q16 says the talked-about shelf replaces it (option b)** ...
  L511: - **For "Trending now" (Q16):** nothing is removed and nothing waits on a removal. `pui43` is held on Q16.
  L594: | Q16 | "Trending now" beside the talked-about shelf. ...

== 5. grep -n -i -E 'claude|anthropic' ==
exit 1 | output: ''
RESULT 5: pass

== Rules ==
.handover/puiplan-fix2.md
design/PLANSY-UI-EXPLORE-2026-12-03.md
--- files changed f2992fcc..origin/oracle/puiplan:
.handover/puiplan-fix2.md
design/PLANSY-UI-EXPLORE-2026-12-03.md
```

The four lines the replace-check finds all say "stays", or name the held row and Q16. No line still says the shelf replaces "Trending now" by default.

How the script counts. A `pex` row is "behind" a row when it is reached through After, following `pui` and `pex` ids. It also follows "pex02 merged" and "pex40 merged", and "all `pui` rows that are not held" for `pui28`. The two other plans' After columns are read as they stand on their branches; non-`pex` names there (`pltrend`, `b46_002` fixed, `plsocial-fix1`, `b44v`) are not counted.

## Not checked

- The prototype id and tracker checks of round 2 (checks 3 and 6). The fix did not touch part 1's Proto column or the tracker table, and this brief does not list them.
- Whether `pex30`'s place-open rule can be called from a new SQL function. `pex30` is not built on any branch. `pui42` rests on its row text, as the fix hand-over says.
- The sizes in minutes. The plan gives % of a week, not minutes. I judged size by scope, and only `pui42` is near the top.
