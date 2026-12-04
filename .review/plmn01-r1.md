Round: 1
Findings: 4
Blockers: 0
Majors: 0
1. [minor] apps/admin/src/collections/data.ts:25 Fix finding 1 is only partly done: `VENUE_COLS` still does not read `opted_out`, so `venueProblems` never sees it on the screen. An opted-out member still shows no problem and the page still says "Ready to publish" (app/(console)/collections/[id]/page.tsx:56 and :100), and an opted-out search result still looks addable (:231). The database still refuses add and publish, so nothing wrong is published; the harm is a confusing screen. Severity stays minor. The builder's reason holds: data.ts was not on the allowed list. Fix next round: add data.ts to the list and fill `opted_out` for each venue from one database call (a function that returns the ids that opted out for a list of ids), then show it in the member and search rows.
2. [minor] apps/admin/src/contract/admin.ts:105 Fix findings 2 and 3 were left with a reason that only half holds. The hand-over says a refine in the contract "would break" test/db/actions.test.ts and test/db/rights.test.ts. It would not: those tests call `runSqlAction` directly (test/db/harness.ts:106-108) and skip the contract, and the unit tests that send `claim.decide` always send a reason (test/claims/claims.test.tsx:244-257). So a refine that asks a reason for `verify` too was inside the allowed list and would close the forged `runAdminAction("claim.decide", {decision:"verify"})` path that finding 3 names (src/server/api/index.ts:17 checks the contract on every staff action). The part that needs a migration (the SQL verify branch at supabase/migrations/20261202170000_b21_01_admin_actions.sql:969 taking a null reason) is rightly named, not done. Fix: make the refine require a reason for both decisions, add a unit test that a verify with no reason is refused at the door, and leave the SQL check named for a database change.
3. [minor] apps/admin/src/collections/rules.ts:6 The header is not true now. It still says "The one rule only the database can see is a takedown request on the venue", while the new field note (rules.ts:21-24) says only the database can see an opt-out. The `venueProblems` note (rules.ts:46) "Empty means it may (apart from a takedown the database checks)" also leaves out the opt-out the reader does not pass. Fix: say both rules the screen cannot see today (takedown, and opt-out until the reader fills `opted_out`).
4. [minor] apps/admin/test/collections/collections.db.test.ts:434-436 The parity test copies the opt-out condition out of `private.admin_collection_problems` (b21_02_collections.sql:118-119) into its own select. It proves the sentence and its order, but if the SQL condition changes (for example a new opt-out source) the copy will not follow and the test still passes. The builder named this under known limits. Fix: move the condition into one SQL function (say `private.admin_venue_any_optout(uuid)`) used by `admin_collection_problems`, by the test and by the reader in finding 1. Needs the SQL file, so name it for the round that changes data.ts.
Tests: pass
Verdict: minors only

## Tests run (this review, on the fix branch tip 67ce2fa)

- `npx tsc --noEmit` in apps/admin: clean, exit 0, no output (TypeScript 6.0.3).
- `npx vitest run -c test/collections/vitest.config.ts --project unit` in apps/admin: Test Files 3 passed (3), Tests 33 passed (33).
- `--project db`: NOT RUN. No database on 127.0.0.1:54422 in this session (connection refused). Not run, by name, in test/collections/collections.db.test.ts: "adding a venue: opt-outs > refuses a venue that said STOP, and one that paused messages" (changed: fake phone) and "the screen's checks and the database give the same answers > venueProblems (TypeScript) equals private.admin_collection_problems (SQL) for each kind of venue" (changed: two opted-out kinds), plus the rest of that file. The batched server DB gate must run them before merge.
- `Tests: pass` means every test that could run here passed.

## The five fix findings

| Fix finding | Answer | Reason holds? |
| --- | --- | --- |
| 1. Preview does not know opt-outs | Partly. `VenueFacts.opted_out` added, sentence in the same place as the SQL (after listing, before closed; the SQL's takedown sits between them and the screen never shows it), parity test extended. The reader still does not fill it, so the screen is unchanged. | Yes: data.ts was outside the list. See finding 1. |
| 2. Approve with no reason via a forged `claim.decide` | Not done. | Half. The SQL part needs a migration (holds). The contract refine did not need the tests changed (does not hold). See finding 2. |
| 3. Same bug as 2, audit row without a reason | Not done, same as 2. | Half, as 2. |
| 4. Fixture phone | Fixed. `fakePhone("venue", 1)` and `fakePhone("venue", 2)` are in the reserved fake range (`+254000…`). | n/a |
| 5. Harness not self-contained on the shared database | Not done. | Yes: the brief's text was cut off, and nothing in git holds the full text. The builder could have given a best reading of harness.ts:40 (it applies b21_02_collections.sql and the base harness re-applies every b21 migration inside the test transaction), but asking for the full text is fair. |

## Was round 1 earned

Yes. The fix brief has a Done when. The hand-over lists the files, the runs (tsc clean; unit 33 passed; db NOT RUN with why), a self-check and known limits. The runs are summarised, not pasted in full.

## Checks on the diff

- Only the three allowed files changed. No migration, workflow or other file.
- No real phone numbers, names or secrets. The old `+254700000000` is gone from the file.
- Sentence and order: TS adds "the venue opted out" after the listing line and before the closed line; the SQL adds it after listing and takedown, before closed. Same order for every case the screen can see.
- The flag only fires on `=== true`, so readers that do not pass it behave as before. No regression.
- The new parity cases, traced by hand against the SQL: `optout: "list"` inserts a `place_ids` row (kind allowed, unique per venue id); `optout: "stop"` inserts an opt-in row with `opted_out_at` set (unique is per venue and channel, every venue is new, `how = 'claim_flow'` is allowed, no triggers on the table). Both should give `["the venue opted out"]` and `["the venue opted out", "it is closed temporarily", …stale line for 14-day slugs]` on both sides. No slug has a 20-day window, so the 20-day case does not hit the boundary where the transaction's `now()` and the test's `new Date()` differ.
