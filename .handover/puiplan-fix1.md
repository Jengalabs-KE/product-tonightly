Status: finished
Model and effort I ran as: fable, medium

What I did: Copied the UI plan unchanged from `origin/oracle/tonightly-ui-plan-mac`, checked each of findings 1 to 16 against its source (all 16 hold; none is wrong), then corrected the plan.
The plan now has 39 rows (`pui01` to `pui23`, `pui25` to `pui40`; pui24 is withdrawn), Pri block 133, 84 inventory lines and 15 questions, each with a safe default and the rows that wait.
The fixes went in as one commit, not one per group: the corrections touch the same tables, so I rewrote the file once and checked it as a whole.

Files changed:
- `design/PLANSY-UI-EXPLORE-2026-12-03.md`
- `.handover/puiplan-fix1.md`

Wiring files touched: none

Unchanged-copy commit: `82ac5498` (diff from it to see the fixes: `git diff 82ac5498 HEAD -- design/PLANSY-UI-EXPLORE-2026-12-03.md`). The branch's copy is the same as the reviewed commit: `git diff --stat 08c2f1c5e origin/oracle/tonightly-ui-plan-mac -- design/PLANSY-UI-EXPLORE-2026-12-03.md` printed nothing. The fix commit is `68ed919e`.

Nothing was pushed (the session rule: commit only; the orchestrator reads the folder). No `claude/...` branch was assigned or made.

## Findings

Plan lines (L…) are lines of the corrected plan. "Source" is what I read to check the finding before changing anything.

| # | Verdict | What changed | Plan line | Source line |
| --- | --- | --- | --- | --- |
| 1 (blocker) | fixed | The hold row is out (pui24 is withdrawn). The hold section is replaced by "Holds are not in this plan", which states GD-5, K7 and that G6 owns the sheet and G8 the agent's hold. B4 points at G6 and G8. Q7 is asked again against GD-5 (pull G6's sheet forward or not; default no). `pui27` waits on `pui21`, not on a hold. Part 5 no longer names a venue's hold release time or "Let it go" | L9, L138, L356, L478, L557, part 5 | `plan/12` L21 (GD-5 "No venue claim or sign-up is needed"), L195 (K7), L356 (the sheet shows K7 and the three messages), L584 (G8), L607 (G6 owns the hold sheet); `state-machine.ts` header on `oracle/p10b29-rev2-mac` ("`held` … is G8's … not in this table") |
| 2 | fixed | plskin, UI-2a and UI-2b are named. `pui01` is cut to what plskin leaves (Tilly bar on Today, floating tab bar, swap of the stand-in parts). "plskin merged" is in the After of `pui01`, `pui07`, `pui08`, `pui10`, `pui34`; `pui13`, `pui14`, `pui38` wait through `pui01`; `pui26` through `pui10` | L21, L29, L453, L497 | `git diff --stat origin/main...origin/oracle/plskin` (75 app files: `shell/tabs.ts`, `TabsLayout.tsx`, `RootLayout.tsx`, `Screen.tsx`, Tonight, Explore, place, event, Ask); `.handover/plskin-a.md` on that branch; `plan/13` L207-208 |
| 3 | fixed | New wave 1 kit row `pui29` (both kits) for the chip, segmented control, field, switch, stepper, toast, error state, offline bar, step bar, callout, tag tones and `passesAA`. App rows come after it. The composer is built by `pui05` and `pui06`. 2.0 says what the app kits really have | L28, L178, L480 | `git grep "export (function|const)" origin/main -- packages/ui-*/src/v2` (no chip, segmented, toast, field, switch); plskin's `shell/ui.tsx` exports (`Chip`, `Segmented`, `Field`, `Notice`, `Switch`, `ErrorState`) |
| 4 | fixed | Settled as pills: six pills as `pex40` built, not a segmented control. New row `pui30` moves the `pex40` parts onto v2 and adds the `windows` limit; it names pex40's files. `pui03` and `pui08` come after `pui30` | L191, L481, L455, L460 | `packages/ui-native/src/explore/model.ts` on `oracle/pex40-build-mac` L7-13 (six windows); `.handover/pex40-build.md` (parts in `src/explore/`, old kit, no day picker) |
| 5 | fixed | `pui08`, `pui09` and the new shelf row `pui38` follow `pui04`, `pui30` and pltrend, not `pui07`. "What waits, said plainly" spells out the 15-row server chain behind `pui07`, `pui39`, `pui12`, `pui34`. "pex02 merged" is in the After of `pui03`, `pui13`, `pui14`, `pui15`, `pui16`, `pui34` | L459-461, L465-468, L497 | Explore plan L431 (`pex41` after `pex35`, `pex40`, `pltrend`), L420 (`pex35` after `pex34`), L415 (`pex30` after `pex20`, `pex24`, `pex14`), L433 (`pex43` after `pex42`); spec 20 exists only on `oracle/pex02-spec-mac` |
| 6 | fixed | After is "none" for `pui05` and `pui06`. The summary says `pui02`, `pui05`, `pui06` and `pui29` can start today, and that `pui01` waits for plskin | L457, L458, L495 | the first draft's own table against its summary (review L14) |
| 7 | fixed | `pex109` is the one owner of "Plan this"; `pui18` is cut to the other entry points and the shared-screen rules, after `pex109`. `pex142` owns the word, switch, consent and reach tests; `pui27` keeps the four screen checks, after `pex142`. `pui14` is built on the existing nudge and `pex111`, sends no push. G3 is "Partial" (push built). Q6 is asked again with the true facts. Pri block is now 133, so the engagement plan keeps 132. "What the other plans must change" lists what each should do (nothing must be dropped) | L123, L155, L466, L470, L478, L437, L556, L567 | engagement plan L390 (`pex109`), L392 (`pex111`), L429 (`pex140`), L431 (`pex142`), 54 rows in block 132; `services/notify/src/producers/thursday-nudge.ts` L18-21 on main; block 133 is used by no plan on main or the two plan branches |
| 8 | fixed | Cut to the four chips that map (Kids, Groups, Outdoors, On a budget) as the safe default. The other four have their rows: `pui31` (spec), `pui32` (server), `pui33` (chips), all "held: Q8". `pui04`, `pui07`, `pui39` name Q8 in After and start on four | L49, L194, L456, L459, L482-484, L558 | spec 20 on `oracle/pex02-spec-mac` L203-209 (`pricePerHeadMax`, `free`, `groupSize`, `kids`, `minAge`, `setting`, `bookable`; no good-for), L291 (`kids.ok`); no `goodfor` anywhere in it |
| 9 | fixed | The tracker table has all 24 states, with `TRACKER_TEXT` as its own column and named as the source. `completed` and `no_show` are in. "Queued for 09:00" is shown as `approved` with a queued send, not a state. `pui20` waits for "p10b29 merged" and replaces the phone's shorter list | L139, L149, L360-387, L472 | `state-machine.ts` L42-67 (`BOOKING_STATES`, 24) and L117-142 (`TRACKER_TEXT`) on `oracle/p10b29-rev2-mac`; `DESIGN.md` L107-109 (T01, T03: queued send in `approved`) |
| 10 | fixed | (a) "We told Lantern House" only after a delivered cancel; otherwise "has not been told yet" with the text and Call; self-booked wording kept. (b) The deposit tap is "Deposit paid"; no "OK". (c) Cancel request is in every withdrawable state. (d) The answer window is always shown: 15 minutes, the venue's if longer, 60 at most, reminder at 10. (e) Offline: "Nothing was sent"; nothing is kept and sent later | L389, L393, L362-387, L391, L405 | `plan/12` L399 and L611 ("the card says the venue has not been told"), L347 ("Deposit paid"); `state-machine.ts` L102-114 (`WITHDRAWABLE`); `DESIGN.md` L125 (T19), L181 (15 to 60 minutes), L144 (T39), L211 ("A tap lasts 30 minutes") |
| 11 | fixed | B6 and B10 are "Built, old kit"; B9 says cancel is built, change and running late are not. `pui19` to `pui23` are written as moves of the built code, each with `Booking.tsx` in Owns, in sequence. The venue's reply stays quoted. The quick re-vote is kept on purpose, and the plan says why | L140, L143, L144, L338, L471-475 | `apps/mobile/src/features/plan/screens/Booking.tsx` on main L206-207 (they-said-yes/no), L360, L393, L414-417, L427-450 (re-plan, `quick-revote`, "Contact … myself") |
| 12 | fixed | T7 is "Off (phone and web)". No mic on the Tilly bar, in the composer or on the web. Voice states are cut from `pui05`, `pui10`, `pui12`. Q5 starts with the fact | L108, L190, L297, L457, L462, L464, L555 | `apps/mobile/src/features/ask/voice/VoiceSheet.tsx` on main L8, L13, L37 |
| 13 | fixed | New inventory lines and rows: thing-to-do page E19 (`pui34`, `pui35`); day picker E20 and area picker E21 (`pui36`, mounted by `pex41`, `pex42`); Tomorrow E22 (`pex40`, `pui30`); hidden list E23 (`pui37`); the shelf on Today S1 (`pui38`); self-route return B13 (built; `pui19` keeps it); refusals before sending B14 (`pui19`); `completed` and `no_show` B15 (`pui20`); tracker loading, error, empty in B5 (`pui20`) | L64-68, L87, L139, L147-149, L485-489 | spec 20 L511 (`GET /activities/:activityId`), L142 (Tomorrow); `.handover/pex40-build.md` ("the day picker itself is not in this part"); `Booking.tsx` L128-133, L206-207; prototype `screens-plan.js` L303-325 |
| 14 | fixed | Web rows added: `pui39` (chips and shelf on web Explore), `pui40` (venue answers, booked, change, late, cancel, options), buzz line on web place and event pages in `pui09`, Not for me and Why this on web cards in `pui17`, thing-to-do page `pui35`. The rest is written as "phone only at the beta" and asked in Q13 | L461, L469, L486, L490, L491, L508, L563 | review finding 14; `apps/web/app/(consumer)` tree on main |
| 15 | fixed | Every row's mount file is in Owns, marked "(mount)". New files are "(new)"; files that arrive with a branch are "(from …)". `AskBar.tsx` is "(new)". A legend explains the marks | L445, L453-491 | `git cat-file -e origin/main:<path>` for each unmarked path (check 4 below: 63 on main, 0 missing) |
| 16 | fixed | E1 and C1 are "New design". 2.1 and 2.2 say so at the top, and say what is built until answered (map first as approved; no buttons on cards). Q10 and Q11 are added | L46, L74, L186, L225, L560, L561 | review finding 16 (the `explore` and `explore-up` shots; I did not open the shots myself, see limits) |

**Minor and low findings.** Fixed where it was a line I was already editing:
- 17: the selected chip is ink fill with light text (L194, `pui29`).
- 18, part: Q12 asks pill place and tone, default spec 19; `pui04`'s stories include "held"; the rounding test is scoped to pills (`pui08`, `pui27`); the sheet's words come from the code.
- 19: pltrend's contract is named; `TrendingNow` and `TrendingSection` are replaced on purpose (`pui38`, `pui39`); venue posts (S5) are held until `pex50`.
- 20: counts redone; "later kit move" on T5, T6, T12, P3, P4; the "Read with" line names only the screen rows.
- 21, part: `tonight-feed1` is labelled a shot and toast a kit helper; the tracker's three state screens are named; a state with no shot is re-shot first.
- 23: six windows; Q1 has the true count and names D5; the default window is raised for the spec, not set here.
- 24, part: the refused-link words and Google (T9, 2.4, `pui11`); "waitlist" is gone (`pui26`); the invented crew words are replaced by the spec's; the D7 words are "once approved"; real company names are out of the example copy.
- 25: Q14 and one line in part 4.
- 29: every question has its default and its rows.
- 30: the "no filled button" line names its exception; the `PosterSheet` path is right.

Left as they are:
- 22: what Activity does on the web, and a real test for the focus ring (`pui02`).
- 24, rest: the source line's four forms; no source line on the card; the Google rating example while Google ratings are paused; the reply has no rating or friend-faces field.
- 26: the eight large rows are not split (the plan names them and says the build plan may split them).
- 27: the shot command and test tool are not named; "Can run on" still says mac.
- 28: Karura Forest shown as "Free", common first names, the 24-hour clock in examples, and the poster check against the data plan.
- 18, rest: the pill still reads "150+ this week" where the prototype reads "150+ mentions".

## Tests run and result

All run with one script (`/tmp/claude-1001/s/324098721117/scratchpad/checks.sh`, not in the repo) on commit `68ed919e`. No installs, builds, package tests or servers.

| Check | Result |
| --- | --- |
| Row ids | pass: 39 rows in block 133, 39 distinct ids, none twice |
| After ids, cycles, waves | pass |
| Prototype ids | pass: 48 of 49 names are screen ids; the one other is `tonight-feed1`, labelled a shot on each of its 3 lines |
| Owns paths | pass: 131 paths, 63 on `origin/main`, 68 marked new or from a named branch, 0 unmarked and missing |
| Vendor name | pass: the grep prints nothing |
| Tracker against `BOOKING_STATES` | pass: 24 and 24, no difference |
| Only two files changed | pass |

Output:
```
== 1. Row ids ==
rows in block 133: 39
distinct ids: 39
ids used twice:
ids: pui01 pui02 pui03 pui04 pui05 pui06 pui07 pui08 pui09 pui10 pui11 pui12 pui13 pui14 pui15 pui16 pui17 pui18 pui19 pui20 pui21 pui22 pui23 pui25 pui26 pui27 pui28 pui29 pui30 pui31 pui32 pui33 pui34 pui35 pui36 pui37 pui38 pui39 pui40
Pri equals id number, mismatches:
% sum: 16.6
% sum of held rows: 1.0
pui24 lines: 9, 356, 506, 557 (each says "pui24 is withdrawn"; full lines below)

== 2. After column ==
unknown After entries: []
rows that need a row of a later wave: []
outside names used: ['Q10', 'Q11', 'Q12', 'Q15', 'Q2', 'Q6', 'Q8', 'Q9', '`pex109`', '`pex111`', '`pex142`', '`pex20`', '`pex35`', '`pex41`', '`pex42`', '`pex43`', 'all `pui` rows that are not held', 'none', 'p10b29 merged', 'pex02 merged', 'pex40 merged', 'plskin merged', 'pltrend merged']
cycles: []

== 3. Prototype ids in part 1 ==
distinct names in the Proto column: 49
not a screen id: tonight-feed1 (lines that label it a shot: 3)
kit helper mentions in the Proto column: 2
status tally:
  Built, old kit: 18
  Missing: 14
  New design: 20
  Off: 1
  Partial: 25
  Proto only: 6
lines per table: E=23 C=8 S=10 T=14 G=9 B=15 P=5 total=84

== 4. Owns paths ==
paths checked: 131 | marked new or from a branch: 68 | on origin/main: 63
not on origin/main and not marked: []

== 5. Vendor name ==
(end of grep; nothing above means no match)

== 6. Tracker states against BOOKING_STATES ==
BOOKING_STATES: 24 | plan tracker table: 24
in code, not in plan:
in plan, not in code:
plan list: approved cancelled_by_user cancelled_by_venue clarifying completed confirmed counter_offered declined delivered deposit_info draft expired followed_up human_review needs_info no_reply no_show read send_failed sending sent venue_opted_out waiting withdrawn

== 7. Question table ==
15
 Q1 columns=6; Q2 columns=6; Q3 columns=6; Q4 columns=6; Q5 columns=6; Q6 columns=6; Q7 columns=6; Q8 columns=6; Q9 columns=6; Q10 columns=6; Q11 columns=6; Q12 columns=6; Q13 columns=6; Q14 columns=6; Q15 columns=6;
```

`grep -c "^| 133\." design/PLANSY-UI-EXPLORE-2026-12-03.md` gives 39; `grep -c "^| 132\."` gives 0 (the block changed, see finding 7).

`grep -n "pui24" design/PLANSY-UI-EXPLORE-2026-12-03.md` (first words of each line):
```
9:**Row ids.** … The hold row of the first draft is withdrawn (pui24 is withdrawn: holds belong to `plan/12` G6 and G8). …
356:**Holds are not in this plan.** … That row is withdrawn (pui24 is withdrawn) and nothing here builds or draws a hold. …
506:**Not in these rows (on purpose):** … holds (`plan/12` G6 and G8; pui24 is withdrawn); …
557:| Q7 | Holds. … | none (the hold row is withdrawn; pui24 is withdrawn) |
```

`git diff --name-only origin/oracle/puiplan HEAD`:
```
.handover/puiplan-fix1.md
design/PLANSY-UI-EXPLORE-2026-12-03.md
```

How the checks read the plan: the screen-id check counts a name as a screen id when `screens-*.js` has `screen('<id>'` or `desk('<id>'` (the web screens use `desk`). The path check takes "(new…)", "(from …)" and "(mount, from …)" after a path as its mark, and runs `git cat-file -e origin/main:<path>` on every other path.

## Self-check against the brief

- Blocker 1, no row builds a hold that needs a venue's agreement; pui24 is out; `pui27` does not wait on it: the table has no row with that id (check 1), `pui27`'s After is `pui08`, `pui13`, `pui21`, `pex142`, and all four mentions say "withdrawn" (pasted above).
- Each of majors 2 to 16 is fixed or shown wrong: the table above has all 16 as fixed, with plan line and source line. None was wrong.
- The tracker table covers every state in `BOOKING_STATES`: check 6, 24 against 24, no difference.
- Every decision that is Nilay's is a question with a safe default and the rows that wait: Q1 to Q15 each have six columns (question, options, recommended, safe default, rows that wait); Q6 and Q7 are asked again with the facts first; Q10 to Q15 are added (check 7).
- Counts, summary and totals match the tables: 84 lines and the status tally (check 3), 39 rows and 16.6 % with 1.0 % held (check 1), the "can start today" rows have After "none".
- Only the plan and the hand-over changed: the diff list above. Nothing under `tests/**`, `.review/`, `plan/`, `docs/`, `DECISIONS.md` or `STATUS.md` changed.
- The hand-over says `Status: finished` and is committed. It is not pushed, by this session's rule.

## Known limits

- I rewrote the file in one pass, so the fixes are one commit and not one per group (a, b, c, d, e).
- Paths marked "(from pex30)", "(from pex34)", "(from pex35)" are files those rows plan to make; they exist on no branch yet. Paths marked from plskin, pltrend and pex40 I saw on those branches.
- I did not open the prototype shots. Finding 16 (map first, no buttons on cards) rests on the review's reading and on the screen names in `screens-ios.js`.
- No crew page file is on `main` (`apps/mobile/app/crew/[crewId]/` has only `new-plan.tsx`). `pui16` makes the page file "unless a crew page exists by then". I did not check whether `plan/12` G5 plans one.
- E21 (area picker) is marked Partial from the file name `LocationParts.tsx`; I did not read that file.
- The row count grew from 28 to 39 and the usage from about 13 % to about 16.6 %. The new rows are small, but the eight rows the review calls too large are still not split.
- Three choices in the plan are mine, not the review's, and a reviewer may disagree: pills over a segmented control for six windows; the quick re-vote kept; `pex109` and `pex142` as the owners, with `pui18` and `pui27` cut down.
- Proposed words that are in no source are marked as proposals: the closing lines for the three cancelled states, "Booking cancelled.", and the refusal sentences in B14.

## What is left or risky

Questions waiting for Nilay (the safe default applies until he answers):
- Q1 windows (default all six). Q2 Tilly button (nav bar). Q3 page name. Q4 ship before Meta (yes, with the note). Q5 voice (no mic). Q6 Thursday nudge (keep as built). Q7 holds (none until G6 and G8). Q8 good-for (four chips). Q9 after-save tray (off). Q10 Explore layout (map first, as approved). Q11 buttons on cards (none). Q12 buzz pill (spec 19). Q13 phone-only parts (as listed). Q14 Android (shared code now, shots later). Q15 "Plan this" (one tap, `pex109`).
- His answer changes real scope in four places: Q8 adds three rows, Q10 and Q11 change what `pex41`, `pui03`, `pui07` and `pui19` draw, Q13 can add or cut web rows.

What other plans must change (this part edited none of them; the plan's last section says the same):
- Engagement plan: keeps Pri block 132. `pex109` should name `pui18`; `pex142` should not add count, countdown or copied-post checks; `pex111` should say the weekend page shows the same ideas as the nudge. Nothing must be dropped.
- Explore plan: `pex41` and `pex42` should add `pui30` and `pui36` to their After, mount the pickers, and build the approved map-first layout until Q10. Its D5 is this plan's Q1.
- Spec 20: the default window is proposed here for its review; good-for is Q8.
- `plan/13`: UI-2a is plskin; `pui29` is the kit work plskin's hand-over asks for.
- Booking design: one label for the deposit tap ("Deposit paid" in `plan/12`, "I've paid" in `DESIGN.md`); words for the three cancelled states.

Risky:
- Much of wave 2 to 4 waits on branches that are not merged: plskin, pltrend, pex40, the spec, the booking agent. Only `pui02`, `pui05`, `pui06` and `pui29` can start today.
- Several rows edit the same mount files (`TonightScreen.tsx`, `EventScreen.tsx`, `PlaceScreen.tsx`, `Booking.tsx`, `v2/index.ts`). The After column puts them in sequence; running them side by side would clash.

## Founder said
nothing
