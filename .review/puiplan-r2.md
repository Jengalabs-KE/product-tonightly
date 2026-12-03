# Review: the Plansy UI plan (puiplan), round 2

Reviewed: `design/PLANSY-UI-EXPLORE-2026-12-03.md` at `2550112e` on `oracle/puiplan` (the fix is commit `68ed919e`; the diff read is `82ac5498..68ed919e`). Checked against `plan/12`, spec 19 and the apps on `main`, the booking agent on `oracle/p10b29-rev2-mac`, spec 20 on `oracle/pex02-spec-mac`, `oracle/plskin`, `oracle/pltrend`, `oracle/pex40-build-mac`, the Explore plan and the engagement plan. Line numbers (L…) are lines of the corrected plan.

**In short.** All 16 round 1 findings are fixed as asked, and the blocker (the hold) is gone. Both round 1 test failures now pass. But the fix brought two new majors: the booking rows now wait behind 33 rows of two other plans, and the "talked about" page is told to build on a contract that has none of the data it draws.

Round: 2
Findings: 8
Blockers: 0
Majors: 2
1. [major] L471, L466, L470, L497-504, pui14, pui17 to pui23, pui25, pui40: the fix put the whole booking wave behind the engagement plan, and the plan does not say so. `pui19` is now after `pui14` and `pui18` (round 1: after `pui03` only). `pui18` is after `pex109`, which is after `pex106` and `pex108`, which need `pex41`, `pex48` and `pex44` (engagement plan L387-390). `pui14` is after `pex111`, which needs `pex30`, `pex32` and `pex108` (L392). So `pui19` has 33 `pex` rows behind it, and with it `pui20` to `pui23`, `pui25`, `pui40`, `pui14` and `pui17` (check 2 below). "What waits, said plainly" names only `pui07`, `pui39`, `pui12` and `pui34` as behind the server chain. This is round 1 finding 5 again, and larger. The wait is not needed: `pui19` moves a built form and needs the weekend page for one of four entry points, and nothing from "Plan this". `pui14`'s wait on `pex111` buys a test that cannot pass ("the page's picks equal the nudge's ideas"): the nudge has 3 ideas for Saturday for one crew and its link opens a new plan (`thursday-nudge.ts:19-20`, `pex111`), the page has four slots for one person. `pui27` waits the same way on `pex142` (44 rows). Fix: `pui19` after `pui03` and `pui29` only, with the weekend entry point mounted by `pui14`; `pui14` after the Explore request, not `pex111`, with "same request" in place of "equal"; say the true count behind each row in "What waits".
2. [major] L247, L253-256, L262, L460, L461, L477, L489, L490, L501, pui08, pui09, pui26, pui38, pui39: the talked-about page and shelf have no data, and the fix now names a contract that cannot give it. pltrend's `TrendingQuery` has `city`, `kind` (one of place or event, required) and `limit`: no time window and no "All" (`packages/contracts/src/trending.ts` on `oracle/pltrend`). `TrendingItem` has a rank, `isNew` and exact counts per signal (save, take, rsvp, link_out, buzz_mention, new_source): no buzz label, no source family, no link, no check time. On `main` no contract and no API file carries buzz at all (`git grep -i buzz origin/main -- packages/contracts/src apps/api/src` prints nothing); the label and its sources are read only inside `packages/ranking` (`readBuzzLabels`, `readBuzzSources`, `buzzSheet`). The only planned way out is `pex35` (the buzz label on `GET /explore` items). So the time pills, "All", the pill, the source line, the Why it's buzzing sheet, the buzz line on the place and event pages, "Selling fast" on the event page and the "at least 3 labels" rule have nothing to read, and `pui08`'s test "every row has a source and a working link" cannot pass. A builder would invent a fixture shape, or make a pill from trending's exact save and RSVP counts, which is the fake social proof part 5 forbids. L501 "need only `pui04`, `pui30` and pltrend" is wrong. Also, Trending (rising on Plansy, published by a person) and buzz (talk in the last 7 days) are two separate scores (spec 19 L20, L26); `pui38` and `pui39` delete "Trending now" and no question asks Nilay. Fix: add a server row for buzz on the place and event replies, the sheet's sources, and a talked-about list with a window (or build the page as the Trending list pltrend really gives, with the buzz pill only where a card has one); put `pui08`, `pui09`, `pui26`, `pui38` and `pui39` after it; ask Nilay whether "Trending now" goes or stays beside it.
3. [minor] L441, L457, L458, L480, L489, L462, pui03 to pui06, pui10, pui13, pui14, pui29, pui36, pui38: "Rows that share a mount file are ordered by After, so no two edit it at once" is not true (check 2b). `v2/index.ts` and `v2/stories.tsx`: `pui05` and `pui29` (phone kit) and `pui06` and `pui29` (web kit) all start today; `pui03`, `pui04` and `pui36` are free at the same time. `TonightScreen.tsx`: `pui38` against `pui13` and `pui14`. `ExploreScreen.tsx`: `pui38` against `pui07`, and `pex41` rewrites that screen with no order to `pui38`. `Booking.tsx` and `PlanHome.tsx`: `pui10` against `pui19` to `pui23`. Also `pui05` and `pui06` have After "none", but their context chip, prompt chips and text field are `pui29`'s parts, so they build a second chip or break "no local chip". Fix: put `pui05` and `pui06` after `pui29`; order the pairs above, or say the kit index and stories lines are append-only and merged by hand.
4. [minor] L352, L365, L384, L389, L397, L472, L475, L575, pui19, pui20, pui22, pui23: four booking lines differ from the source. (a) "We'll send at 9:00am" is fixed words, but in the pilot a queued request goes at the next desk opening (`DESIGN.md` L174; K24: Thursday to Sunday from 10:00), so the time shown would be wrong; show the queued send's own time. (b) "`cancelled_by_venue` … The crew is told at once" and `pui23` "the crew is told when the venue cancels": `plan/12` T25 (L143, L251) pushes the organiser and co-organiser at once and the friends see it in the app; the `re-plan` shot says "Your crew hears once you choose". (c) The head-count rule: the plan rightly follows `plan/12` L158 (1 is never sent, 2 or more after a tap), but the agent on `oracle/p10b29-rev2-mac` sends a note for 1 or 2 with no new tap (`DESIGN.md` T49, L154). `pui22`'s test "a change sends only after its own tap" would pass on the screen while the agent sends. Add it to the asks for the booking design at L575. (d) The told-or-not line has no "I told them" tap (`DESIGN.md` T60 clears "not told"), so the card stays on "has not been told yet" after the organiser calls. Fix: correct (a), (b) and (d); add (c) to L575.
5. [minor] L338, L399, L475, pui23: the quick re-vote is rightly kept, but with the wrong name and time. `docs/product/04` step 10 (L201) and `plan/12` 1.8 and K18 (L206, L267) call it "Quick re-pick": at most 3 places, 20 minutes, once per plan, offered only when another reachable person is in. The plan cites step 10 and writes "Quick re-vote (10 minutes)"; `pui23`'s done line fixes "10 minutes". The built screen and the approved `re-plan` shot say 10 minutes; the timer table, accepted on 30 Nov, says 20. Fix: take the time from the plan's re-pick deadline, not a number in the screen; name the conflict for the scribe.
6. [minor] L239, L485, L470, pui34, pui35, pui18: "Plan this" on the thing-to-do page has no owner. `pex109` owns the tap on cards, the event folder and `place/sheets.tsx`, not the new `features/thing/` folder. `pui18` lists three other entry points and tests that "no second plan-making path exists". `pui34` draws the button and is not after `pex109`. Fix: make the page a fourth entry point of `pui18` (after `pui34`), or ask `pex109` to take the folder.
7. [minor] L480, L482-484, L491, L558, pui29, pui31 to pui33, pui40: three new rows are larger than the 30 to 90 minutes the plan states, and one question gives Nilay a low cost. `pui29` is twelve parts in two kits with a story and a test per part and state, and about 30 rows wait for it. `pui40` is the venue's answers, booked, the pass, change, running late, cancel and the options on the web in one row. `pui32` has no migration and no source for the tags in its Owns, though "returns only tagged items" needs every place, event and thing to do tagged (a migration is high risk in this repo). Q8 quotes "about 1.0 % more" on that base. Fix: split `pui29` so the first part (chip, field, error state, toast) unblocks the rest; add the migration and the tag source to `pui32` or a new held row; restate Q8's cost.
8. [low] L102, L453: `pui01` says the Tilly bar goes "in place of the old kit's `AskBar`", but its After is plskin, and on plskin Today already has plskin's `SearchField` with a mic that opens `/ask?voice=1` (`TonightScreen.tsx:61`). The row should say it takes that mic out, and test it. L459: "a Kids pick shows the 'Good with kids' reason": in spec 20's own worked Ask (L553) that reason is in the sheet, not in the two on the card. L362: `draft` is in `WITHDRAWABLE` but has no Cancel request in the table, so `pui20`'s "every withdrawable state" test needs an exception. L552, L562, L565: Q2, Q12 and Q15 name rows (`pui05`, `pui16`; `pui03`, `pui08`, `pui38`; `pui14`) whose After does not carry the question.
Tests: pass
Verdict: fix needed

`Tests: pass` means: all six document checks ran and hold (details under "Document checks"). Both round 1 failures are gone: `tonight-feed1` is marked "(shot)" on each of its three lines and toast is marked "(kit helper)"; `tonight/AskBar.tsx` is marked "(new)".

No blocker was found in round 2.

## Round 1, findings 1 to 16

Each was checked against the source, not against the fix hand-over's table.

| # | Verdict | Plan line | Source line | Note |
| --- | --- | --- | --- | --- |
| 1 (blocker) | fixed | L9, L138, L356, L478, L520, L557 | `plan/12` L21 (GD-5: "No venue claim or sign-up is needed"), L195 (K7: K1 plus 20 minutes, "shown on the hold sheet and told to the venue"), L434 (G8 "Not started"), L607 (G6: "the hold sheet shows K7 and the three later messages word for word"); `state-machine.ts` L10-11 ("`held` … is G8's") | No row has the id `pui24`; all four mentions say withdrawn. Every "hold" left in the plan points at G6 or G8. `pui27` is after `pui08`, `pui13`, `pui21`, `pex142`. Q7 is asked against GD-5 with default "no hold". |
| 2 | fixed | L19, L23, L32, L453, L498 | `git diff --stat origin/main...origin/oracle/plskin -- apps packages`: 75 files, with `shell/tabs.ts`, `TabsLayout.tsx`, `RootLayout.tsx`, `Screen.tsx`, Tonight, Explore, place, event, Ask; plskin `TabsLayout.tsx` L20 ("In the layout flow under the screens") | `pui01` is cut to what plskin leaves. "plskin merged" is in `pui01`, `pui07`, `pui08`, `pui10`, `pui34`; `pui13` and `pui26` wait through `pui01` and `pui10`. See finding 8 for one stale line. |
| 3 | fixed | L31, L178, L445, L480 | `packages/ui-native/src/v2` on `main` (no chip, field, switch, toast); plskin `shell/ui.tsx` L93 `Chip`, L115 `Segmented`, L136 `Field`, L173 `Notice`, L193 `Switch`, L213 `ErrorState` | `pui29` is the kit row; every app row that draws kit parts has it in its After chain. Its size: finding 7. |
| 4 | fixed | L47, L191, L253, L481 | `oracle/pex40-build-mac`: `packages/ui-native/src/explore/ExploreParts.tsx`, `model.ts`, `exploreStories.tsx`, `test/explore.test.tsx` (and the same in `ui-web`), exported from the old kit index | Pills are named as the look; `pui30` moves the parts to v2 tokens and adds `windows`; `pui03` and `pui08` follow it. |
| 5 | fixed, as asked | L460, L461, L489, L500, L455, L465-468 | Explore plan L431 (`pex41` after `pex35`, `pex40`, `pltrend`), L420, L415, L433; spec 20 only on `oracle/pex02-spec-mac` | `pui08`, `pui09`, `pui38` no longer follow `pui07`; "pex02 merged" is on `pui03`, `pui13` to `pui16`, `pui34`. But the fix made a larger hidden wait (new finding 1), and "need only pltrend" is wrong on the data (new finding 2). |
| 6 | fixed | L457, L458, L495 | the table against its own summary | After is "none" for `pui05` and `pui06`. With `pui29` now in the plan they should follow it (new finding 3). |
| 7 | fixed | L15, L24, L123, L315, L437, L466, L470, L478, L556, L571 | engagement plan L390 (`pex109`), L392 (`pex111`), L429 (`pex140`), L431 (`pex142`), its rows are block 132; `thursday-nudge.ts` L19-21 and L70 (`thursday_plan` switch) on `main` | One owner for "Plan this" and for the word tests; block 133; G3 "Partial"; Q6 asked again with the facts. The price is the order (new finding 1). |
| 8 | fixed | L49, L194, L229, L456, L459, L482-484, L558 | spec 20 L203 (`pricePerHeadMax`), L205 (`groupSize`), L206 (`kids`), L208 (`setting`), L291 (`kids.ok`); no good-for field or code in it | Four chips, each with a real field. The other four are three held rows on Q8. Their scope: finding 7. |
| 9 | fixed | L139, L149, L360-387, L472 | `state-machine.ts` L42-67 (`BOOKING_STATES`, 24), L117-142 (`TRACKER_TEXT`); `DESIGN.md` L107, L109 (queued send stays in `approved`) | 24 of 24; the plan's source column equals `TRACKER_TEXT` word for word (check 6). `pui20` is after "p10b29 merged". |
| 10 | fixed | L389 (a), L375 and L393 (b), L365-381 (c), L391 (d), L405 (e) | `plan/12` L399 and L611 ("the venue has not been told"), L347 ("Deposit paid"); `state-machine.ts` L102-114 (`WITHDRAWABLE`); `DESIGN.md` L125 (T19), L181 (15 to 60 minutes), L211 ("A tap lasts 30 minutes") | All five lines now match. Cancel request is in every state of `WITHDRAWABLE` but `draft`. New small gaps: finding 4. |
| 11 | fixed | L140, L143, L144, L338, L471-475 | `Booking.tsx` on `main` L206-207 (`they-said-no`, `they-said-yes`), L360 (`cancel-booking`), L393 (`cancel-request`), L414-417 (`take-counter`), L427-449 (Re-plan, `quick-revote`) | B6 and B10 are "Built, old kit"; `pui19` to `pui23` are moves with `Booking.tsx` in Owns, in sequence. The re-vote's name and time: finding 5. |
| 12 | fixed | L33, L108, L190, L294, L297, L457, L462, L464, L555 | `ask/voice/VoiceSheet.tsx` on `main` L8, L37 ("Voice is coming soon. Type your Ask instead.") | T7 is "Off (phone and web)"; no row builds a mic or a voice state. |
| 13 | fixed | L64-68 (E19 to E23), L87 (S1 on Today), L147-149 (B13 to B15), L139 (B5), L485-489 | spec 20 L511 (`GET /activities/:activityId`), L142 (Tomorrow), L512-514 (`/me/hides`); prototype `booking-tracker-loading`, `-error`, `-empty` | Every missing screen has a line and a row. One loose end: finding 6. |
| 14 | fixed | L461, L469, L486, L490, L491, L508, L563 | `apps/web/app/(consumer)` on `main` (the mount files exist, check 4) | Web rows `pui35`, `pui39`, `pui40` added, `pui09` and `pui17` widened; the rest is "phone only at the beta" and asked in Q13. |
| 15 | fixed | L441, L453-491 | `git cat-file -e origin/main:<path>` for each unmarked path: 63 exist, 0 missing; the 22 "from" paths exist on the named branch where there is one | Each row's mount file is in its Owns. The legend's "ordered by After" claim is not true: finding 3. |
| 16 | fixed | L46, L74, L186, L225, L560, L561 | the `explore` and `explore-up` shots (round 1); `KIT.md` L187 for the chip | E1 and C1 are "New design"; Q10 and Q11 are asked; the default is the approved look (map first, no buttons on cards). |

## What the fix added

- **39 rows, block 133.** Ids `pui01` to `pui23` and `pui25` to `pui40`, each once; the total, the 16.6 % and the 1.0 % held match the table (check 1). Every new row (`pui29` to `pui40`) has an Owns, an After and a done line that can be tested. Weak ones: `pui32` (no migration or tag source, finding 7), `pui34` ("Plan this", finding 6), `pui38` and `pui39` (no data, finding 2).
- **No cycle**, inside the plan or across the three plans, as written and with the changes this plan asks of `pex41` and `pex42` (check 2). No row needs a row of a later wave, and no row that is not held needs a held one.
- **No row decides something that is Nilay's**, with one exception: `pui38` and `pui39` remove "Trending now" with no question (finding 2).
- **15 questions.** Each has six columns, a recommended answer, a safe default and the rows that wait. The defaults are the safe ones: all six windows as built, no mic, the nudge unchanged, no hold, four chips, the tray off, the approved Explore layout, no buttons on cards, the spec's buzz pill. Q8's cost is low (finding 7). Four questions name rows whose After does not carry them (finding 8).

## The fix's own choices

| Choice | Judgement |
| --- | --- |
| Pills, not a segmented control, for six windows | Sound. Six labels do not fit one control at 390 points; `pex40` built pills; spec 20 has six windows. It still works if Q1 comes back as three. |
| The quick re-vote kept | Right to keep: it is built, it is in the approved `re-plan` shot, and the decided flow has it. The name and the time are wrong against `04` step 10 and K18 (finding 5). |
| `pex109` and `pex142` as owners, `pui18` and `pui27` cut down | Right as ownership. It is what puts booking behind 33 rows (finding 1) and leaves the thing-to-do page without "Plan this" (finding 6). |
| Proposed words in no source | "Request cancelled." and "Booking cancelled." are marked as proposals and always come with the told-or-not line: fine, and raised for the booking design at L575. "Lantern House cancelled. The crew is told at once" does not match T25 or the shot (finding 4b). The B14 refusal lines are fair, but the fixed "9:00am" is wrong in the pilot (finding 4a). |

## Rules

- `git diff --name-only 49e948e2 2550112e` prints only `.handover/puiplan-fix1.md` and `design/PLANSY-UI-EXPLORE-2026-12-03.md`.
- No real person or secret is added. The example copy no longer names real ticket sellers. Left from round 1 and not worse: Karura Forest shown as "Free", and common first names.
- No assistant or vendor name in the plan (check 5). No GitHub Actions. No row buys, signs up or spends.

## Document checks

Run on `2550112e` with one script kept outside the repo and plain `git` and `grep`. No installs, builds, package tests or servers.

| # | Check | Result |
| --- | --- | --- |
| 1 | Row ids in block 133 are each once and match the total | pass: 39 rows, 39 ids, total 39 |
| 2 | Every After id is a row or a named outside row; no cycle; no later wave | pass |
| 3 | Every prototype id in part 1 is a screen id, or labelled a shot or kit helper | pass: 50 names, 48 screen ids, 2 labelled |
| 4 | Every Owns path is on `origin/main` or marked new or from a branch | pass: 63 on `main`, 49 new, 22 from a row or branch, 0 missing |
| 5 | `grep -n -i "claude"` prints nothing | pass |
| 6 | The tracker table covers every state in `BOOKING_STATES` | pass: 24 and 24 |

```
$ grep -c "^| 133\." design/PLANSY-UI-EXPLORE-2026-12-03.md
39
$ grep -n -i -c "claude" design/PLANSY-UI-EXPLORE-2026-12-03.md
0
$ git diff --name-only 49e948e2 2550112e
.handover/puiplan-fix1.md
design/PLANSY-UI-EXPLORE-2026-12-03.md
$ git grep -n -i -E "buzz" origin/main -- packages/contracts/src apps/api/src
(prints nothing)
```

Script output (the "rows behind" list is cut to the rows that have `pex` rows behind them):

```
== 1. Row ids in block 133 ==
rows: 39 | distinct ids: 39
ids used twice: []
rows without 13 columns: []
Pri number differs from id number: []
stated total: ('39', '16.6', 'three', '1.0')
sum of %: 16.6 | held rows: ['pui31', 'pui32', 'pui33'] | held %: 1.0
empty Owns / After / Done: []
ids missing from pui01..pui40: ['pui24']

== 2. After column ==
unknown After entries: []
outside names: {'Q10': ['pui07', 'pui39'], 'Q11': ['pui03', 'pui18', 'pui19'], 'Q12': ['pui04'], 'Q15': ['pui18'], 'Q2': ['pui10'], 'Q6': ['pui14'], 'Q8': ['pui04', 'pui07', 'pui31', 'pui39'], 'Q9': ['pui15'], 'all `pui` rows that are not held': ['pui28'], 'none': ['pui02', 'pui05', 'pui06', 'pui29'], 'p10b29 merged': ['pui20'], 'pex02 merged': ['pui03', 'pui13', 'pui14', 'pui15', 'pui16', 'pui31', 'pui34'], 'pex109': ['pui18'], 'pex111': ['pui14'], 'pex142': ['pui27'], 'pex20': ['pui34'], 'pex35': ['pui32'], 'pex40 merged': ['pui30'], 'pex41': ['pui07'], 'pex42': ['pui39'], 'pex43': ['pui12'], 'plskin merged': ['pui01', 'pui07', 'pui08', 'pui10', 'pui34'], 'pltrend merged': ['pui08', 'pui38', 'pui39']}
rows that need a row of a later wave: []
not-held rows that need a held row: []
cycle among pui rows: None
pex rows read from the two other plans: 111
pex ids named in After that are in neither plan: []
cycle across the three plans, as written: None
cycle across the three plans, with the asked changes: None

Rows behind each pui row (every row that must finish first; pex rows counted from the two other plans):
  pui07 wave 2: 4 pui, 23 pex
  pui12 wave 2: 2 pui, 24 pex
  pui14 wave 3: 8 pui, 33 pex (pex: pex01 pex02 pex03 pex04 pex05 pex10 pex11 pex12 pex13 pex14 pex20 pex21 pex22 pex23 pex24 pex30 pex31 pex32 pex33 pex34 pex35 pex40 pex41 pex44 pex45 pex46 pex47 pex48 pex105 pex106 pex108 pex109 pex111)
  pui17 wave 3: 10 pui, 33 pex
  pui18 wave 3: 5 pui, 32 pex
  pui19 wave 4: 9 pui, 33 pex
  pui20 wave 4: 10 pui, 33 pex
  pui21 wave 4: 11 pui, 33 pex
  pui22 wave 4: 12 pui, 33 pex
  pui23 wave 4: 13 pui, 33 pex
  pui25 wave 4: 12 pui, 33 pex
  pui27 wave 5: 12 pui, 44 pex
  pui28 wave 5: 35 pui, 46 pex
  pui32 wave 2: 1 pui, 21 pex
  pui33 wave 3: 12 pui, 24 pex
  pui34 wave 2: 3 pui, 3 pex (pex: pex02 pex03 pex20)
  pui35 wave 2: 5 pui, 3 pex
  pui39 wave 2: 7 pui, 23 pex
  pui40 wave 4: 16 pui, 33 pex
  (every other row: 0 pex)

== 2b. Files in the Owns of more than one row, and whether After orders the rows ==
  apps/mobile/src/features/ask/components/OptionCard.tsx: pui18 pui19 | ordered
  apps/mobile/src/features/event/EventScreen.tsx: pui08 pui10 pui26 | ordered
  apps/mobile/src/features/explore/ExploreScreen.tsx: pui07 pui38 | NOT ordered: [('pui07', 'pui38')]
  apps/mobile/src/features/explore/components/GoodFor.tsx: pui07 pui33 | ordered
  apps/mobile/src/features/place/PlaceScreen.tsx: pui08 pui10 | ordered
  apps/mobile/src/features/plan/screens/Booking.tsx: pui10 pui19 pui20 pui21 pui22 pui23 | NOT ordered: [('pui10', 'pui19'), ('pui10', 'pui20'), ('pui10', 'pui21'), ('pui10', 'pui22'), ('pui10', 'pui23')]
  apps/mobile/src/features/plan/screens/PlanHome.tsx: pui10 pui20 | NOT ordered: [('pui10', 'pui20')]
  apps/mobile/src/features/suggest/weekend/: pui14 pui19 | ordered
  apps/mobile/src/features/talk/: pui08 pui10 pui18 | NOT ordered: [('pui10', 'pui18')]
  apps/mobile/src/features/tonight/TonightScreen.tsx: pui01 pui13 pui14 pui38 | NOT ordered: [('pui13', 'pui38'), ('pui14', 'pui38')]
  apps/web/app/(consumer)/events/[eventId]/[[...slug]]/page.tsx: pui09 pui26 | ordered
  apps/web/app/(consumer)/explore/GoodFor.tsx: pui33 pui39 | ordered
  apps/web/app/(consumer)/layout.tsx: pui02 pui12 | ordered
  apps/web/app/(consumer)/plans/[planId]/_booking/: pui25 pui40 | ordered
  apps/web/app/(consumer)/plans/[planId]/page.tsx: pui25 pui40 | ordered
  apps/web/src/consumer/components/Nav.tsx: pui02 pui09 | ordered
  packages/ui-native/src/v2/goodFor.tsx: pui04 pui33 | ordered
  packages/ui-native/src/v2/index.ts: pui03 pui04 pui05 pui29 pui36 | NOT ordered: [('pui03', 'pui04'), ('pui03', 'pui05'), ('pui03', 'pui36'), ('pui04', 'pui05'), ('pui04', 'pui36'), ('pui05', 'pui29'), ('pui05', 'pui36')]
  packages/ui-native/src/v2/stories.tsx: pui03 pui04 pui05 pui29 pui36 | NOT ordered: (the same seven pairs)
  packages/ui-web/src/v2/goodFor.tsx: pui04 pui33 | ordered
  packages/ui-web/src/v2/index.ts: pui03 pui04 pui06 pui29 pui36 | NOT ordered: [('pui03', 'pui04'), ('pui03', 'pui06'), ('pui03', 'pui36'), ('pui04', 'pui06'), ('pui04', 'pui36'), ('pui06', 'pui29'), ('pui06', 'pui36')]
  packages/ui-web/src/v2/stories.tsx: pui03 pui04 pui06 pui29 pui36 | NOT ordered: (the same seven pairs)

== 3. Prototype ids in part 1 ==
distinct names in the Proto column: 50
  not a screen id: toast | lines [125] | labelled on every line: True
  not a screen id: tonight-feed1 | lines [50, 79, 87] | labelled on every line: True
screen ids with no shot: ['ask-empty', 'ask-loading', 'booking-tracker-empty', 'booking-tracker-error', 'booking-tracker-loading', 'buzz-place', 'event-empty', 'event-error', 'explore-empty', 'explore-loading', 'right-now-error', 'search-empty', 'search-error', 'search-loading']
inventory lines: 84 {'E': 23, 'C': 8, 'S': 10, 'T': 14, 'G': 9, 'B': 15, 'P': 5} | status tally: {'New design': 20, 'Proto only': 6, 'Built, old kit': 18, 'Partial': 25, 'Missing': 14, 'Off': 1}
pui ids named anywhere that are not rows: ['pui24']

== 4. Owns paths ==
paths: on origin/main 63 | marked new 49 | marked from a row or branch 22
not on origin/main and not marked: []
marked 'from <branch>' but not on that branch: []

== 5. grep -n -i claude ==
matches: []

== 6. Tracker table against BOOKING_STATES and TRACKER_TEXT ==
BOOKING_STATES: 24 | plan tracker rows: 24
in code, not in plan: []
in plan, not in code: []
source text differs from TRACKER_TEXT: []
withdrawable in code, no 'Cancel request' in the plan's options: ['draft']
not withdrawable in code, but 'Cancel request' in the plan's options: []

== 7. Questions ==
questions: 15 | without 6 columns: [] | empty default or rows: []
  Q2: rows with it in After ['pui10'] | rows the question names ['pui05', 'pui10', 'pui16']
  Q12: rows with it in After ['pui04'] | rows the question names ['pui03', 'pui04', 'pui08', 'pui38']
  Q15: rows with it in After ['pui18'] | rows the question names ['pui14', 'pui18']
  (Q6, Q8 to Q11: the two lists agree, but for the held rows of Q8; Q1, Q3 to Q5, Q7, Q13, Q14: no row has the question in After)
```

How the checks read the plan. A screen id is a name in `screen('<id>'` or `desk('<id>'` in `design/prototype-v2/screens-*.js`. A path is marked when "(new…)", "(from …)" or "(mount, from …)" follows it; every other path is checked with `git cat-file -e origin/main:<path>`. A path marked from plskin, pltrend, `pex40` or `pex02` is also checked on that branch. The 14 state screens with no shot are covered by the plan's own line (L444: re-shot from the prototype first).

## Not checked

- I read the whole corrected plan, not only the diff: the fix rewrote most of the file (304 lines added, 203 removed of 575), so the diff was the larger read.
- Of the shots I opened only `re-plan-light.png`. Finding 16 (map first, no buttons on cards) rests on round 1's reading of `explore` and `explore-up`.
- Paths marked "(from `pex30`)", "(from `pex34`)" and "(from `pex35`)" are files those rows plan to make; they are on no branch yet, so they could not be checked. They match the Owns of those rows in the Explore plan.
- I did not check whether the nudge is on by default (Q6 says so); I checked only that it is built, goes to the organiser once a week, and reads the `thursday_plan` switch.
- Minors 17 to 30 of round 1 were not reviewed again, but where the fix touched one (19 became new finding 2).
- The `pex` row counts in finding 1 come from the After columns of the two other plans as they stand on their branches. If those plans change their order, the counts change.
