Round: 1
Findings: 5
Blockers: 0
Majors: 0

Reviewed: `origin/oracle/plmin8` at `c048dc2c` (forked from `main` at `801de84d`), diff `origin/main...origin/oracle/plmin8`.
Files: `docs/product/22-habit-loop.md`, `docs/design/fix-2026-12-04/pdes02/README.md`, `.handover/plmin8-fix1.md`.
Builder's hand-over: `.handover/plmin8-fix1.md` (sonnet, medium; `Status: finished`).

1. [minor] `docs/product/22-habit-loop.md:143` (also :134, :140, :141, :609) **Findings 13 and 14 are marked "fixed here", but the work they hand out was already built on the reviewed base.** `pex31` is on `801de84` (commit `6741f06`, "Consents: the For you switch and personalisation in feeds (pex31)"). It does three things. `supabase/migrations/20261207120500_pex_07_consent_switch.sql` makes `taste_profiles.personalisation` a copy of the latest C-PER answer, where no answer means no. A trigger writes that copy in the same transaction as every consent insert, and again on every insert or update of a profile, so onboarding cannot write a "true". A backfill corrects the rows that already exist. `20261207120600_pex31_for_you_consent.sql` gates For You on the consent. `ranking.context` reads the column (`b25_02_search.sql:251`), so `this_weekend` (the Thursday ideas) follows the consent too. The notify producers already treat a missing answer as no (`coalesce(..., false)`, `services/notify/src/producers.ts:245,318`, `producers/saved-place.ts:52`). The spec does not reflect any of this. It calls `pex31` the owner of a future `ranking.feed` change. It gives the column default and the onboarding write to "a new `pbp` row that Nilay names". It keeps the beta gate shut "until both rows are done". That asks Nilay to name a row for work that is already built, and it invites a second build of the same switch, which is the duplicate finding 13 warned about. Text the fix touched or sits next to still describes the old code: row 10 (:609) says `coalesce(..., true)`, and :134 and :140 say nothing sets the column to false. **Fix:** in the hand-over, mark 13 and 14 "already fixed (pex31)". Restate prerequisite 2 as built, naming the two migrations. Keep open only what is still open: the 24-hour deletion of the stored profile (`STATUS.md:926`) with its owner, and running the gate's test cases against the built code. Correct :134, :140, :141 and row 10 to match.

2. [minor] `docs/product/22-habit-loop.md:502` and `:526` (finding 6), `:527` (finding 7) **Both were not defects. Every event already carries a built `screen` field.** The field is in the event envelope (`packages/analytics/src/contract.ts:35`), is checked against `SCREENS` (`validate.ts:20,51`), is checked again in the database (`b32_warehouse.sql:191`), is stored in `events_raw.screen` (:288) and is exported (:755). The app fills it from the route on every event (`apps/mobile/src/shell/RootLayout.tsx:108`, `screenFor`: `/explore` gives `explore`, `/settings` gives `settings`, `/privacy` gives `privacy`). A withdrawal in Settings sends `consent_declined` from `apps/mobile/src/features/settings/Privacy.tsx:103`. So E2 (`ask_submitted` with `screen = explore`) could already be read as built. E6 can already tell a Settings withdrawal (screen `privacy`) from a "no" at sign-up (an onboarding screen, or `permissions`). The fix took both findings as true without checking the envelope. E6 now says the two "cannot be told" apart, which is wrong. It also adds two rows to the `pbp96` table: a new `consent_withdrawn` event, and a `screen` *property* on `ask_submitted` that duplicates the envelope field. `pbp96`'s tracking-plan part is already on the base (`0459d4c`). The two rows also disagree with each other: E6 names `consent_withdrawn`, while the `pbp96` row lets `pbp96` pick either an event or a property. **Fix:** in the hand-over, mark 6 and 7 "not a defect". Put E6 back as `consent_declined` (`type = personalisation`) [B], read with the event's `screen` in (`privacy`, `settings`). The withdrawal is on `privacy`, so the old `screen = settings` alone was too narrow. Drop the two new `pbp96` rows, and say E2 reads the event's `screen` field.

3. [minor] `docs/product/22-habit-loop.md:203` (finding 8) **"Dropped, not carried over: … an alert not queued today is not picked tomorrow" does not hold for `new_near_you`.** `produceNewNearYou` looks back `newNearYouDays`, a week (`services/notify/src/producers.ts:307,321,332`). It skips a place only when a `notifications` row with its dedupe key already exists. An alert the new rule 1 never queues leaves no such row, so the same place is picked again the next day, which is a carry-over. Saved-place news does drop as the spec says, apart from one gap: the 26-hour window overlaps the previous run by 2 hours, so news first seen between 09:00 and 11:00 is eligible on two runs. **Fix:** say which types really drop (saved-place news and deals by their 26-hour window, `opening_soon` by its date). Say `new_near_you` comes back the next day unless `pbp99` records the drop, and pick one.

4. [low] `docs/design/fix-2026-12-04/pdes02/README.md:75` (finding 1) **The favicon was left "not known to show the v2 icon". Recording it was the cheap half of the finding, and this part's own file could hold the result.** `apps/mobile/assets/favicon.png` (48 × 48) shows the white v2 "p" on the Cobalt tile, the same mark as `icon.png`; this review opened both. The rest of finding 1 is rightly left. The simulator shots need a Mac. The masked Android composite needs a new JPEG, which is outside the file list. **Fix:** write what the favicon shows and change "NOT RECORDED" to recorded. The home-screen spec line stays unticked.

5. [low] `docs/design/fix-2026-12-04/pdes02/README.md:85` "(round 1 finding 6)" names a finding from another review without saying which file it is in, so a reader cannot find it. **Fix:** name it as `.review/pdes02-r1.md`, finding 6, on `oracle/pdes02`.

## Each finding of the fix brief, checked

| # | Builder says | This review |
| --- | --- | --- |
| 1 | Left (Mac) | Left is right for the shots. Favicon could have been recorded (finding 4 above) |
| 2 | Fixed | Agree. `policy.ts:246-248`: an alert is held by `counts.today >= 1` or `counts.week >= 5`, both any class. `review_nudge` is a plan message (`catalogue.ts:160`) at 10:00 (`config.ts:71`). `today_capped` counts plan and alert (`facts.ts:243`). The test fails on the built rule and passes on the change |
| 3 | Fixed | Agree on the base `801de84`, with one catch. There, `via` and `minutes_from_create` were in `plan.ts` only (`MIGRATION_PENDING = true`), and the database would refuse them as `unknown_property` (`b32_warehouse.sql:197`). Current `main` adds `20261207130000_pbp32_trending_feed_tracking.sql`, which holds both, so [B] for the schema is now true. No sender fills them yet, which the spec gives to `pbp96` |
| 4 | Fixed | Agree |
| 5 | Fixed | Agree. G1, G3 and G4 carry a person or plan; G2 has no person id; G5 is by hand |
| 6 | Fixed | Not a defect (finding 2 above) |
| 7 | Fixed | Not a defect (finding 2 above) |
| 8 | Fixed | Only partly true (finding 3 above) |
| 9 | Fixed | Agree. The Activity row is written in every case, and the watch ends then |
| 10 | Fixed | Agree |
| 11 | Fixed | Agree (row 1a) |
| 12 | Fixed | Agree. `docs/legal/07-consent-wording.md:31-32` has C-MKT and C-WAR at version 1; `STATUS.md:927` notes the placeholders |
| 13 | Fixed | Already built by `pex31` (finding 1 above) |
| 14 | Fixed | The three readers do read the column (`b25_03_feeds.sql:213`; `b25_04_taste_embeddings_rights.sql:52,87,127`; `b32_warehouse.sql:438`). The column write they rely on is already built by `pex31` (finding 1 above) |

## The build's "Done when"

- **Every numbered finding has one line in the hand-over: fixed, already fixed, not a defect, or left.** Met in form: 14 lines. Four of the states are wrong. 6 and 7 are "not a defect", and 13 and 14 are "already fixed", not "fixed here" (findings 1 and 2 above).
- **Each code fix has a test that failed before and passes now (documents: the source checked is named).** Met in form: no code changed, and the sources are named. The named sources missed `contract.ts`/`validate.ts` (the envelope `screen`) and the built `pex31` migrations.
- **No existing test is weakened.** Met: no test file changed.
- **Only listed files changed, the commands pass, the hand-over says `Status: finished` and is pushed.** Met. Only the two documents and the hand-over changed. No package changed, and `git grep` finds no test or script that reads either document, so no lint, typecheck or test applies. The builder pasted none, which is acceptable for documents only. The hand-over says `Status: finished` and is merged into `oracle/plmin8`.
- **Round 1 earned:** yes. The fix brief has its "Done when" lines. The hand-over has the self-check (a line per finding) and known limits ("What is left or risky"). No commands were needed (see above).

## Rules

- No secrets, personal data or hard-coded paths in the diff. No workflow touched. `main` untouched.
- Not counted: the orchestrator's merge commit `c048dc2` names the branch it merged (`claude/plmin8-fix1-…`). That branch name was assigned to the part, not chosen by the builder.

## Tests

No package, test file or script changed. The diff is two Markdown documents, and `git grep` finds no test that reads them. So there is no targeted test, typecheck or lint to run, and none was run. No database or browser test applies.

Tests: pass (nothing applies; none run)
Verdict: minors only
