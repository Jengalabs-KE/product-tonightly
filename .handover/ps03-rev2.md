# Hand-over: ps03 rev2 (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/ps03-rev2-a1-xbkf60 (from origin/oracle/ps03 at 2e360d9b)
Report: `.review/ps03-r2.md`. It has 11 findings: 0 blockers, 2 majors, 5 minors and 4 lows. Verdict: fix needed.
Files changed: `.review/ps03-r2.md` and `.handover/ps03-rev2.md` only.

## Tests run

- `git diff --name-only 05c022b1...origin/oracle/ps03`: pass. It lists only `.handover/ps03-fix1.md` and
  `plan/20-own-data-import-route.md`.
- `grep -n "^## "` on plan/20: pass. There are eight sections, 1 to 8.
- grep for the nine test names: pass. All nine show, at lines 186, 189, 193, 670 and 696-704.
- No code changed, so no suite, lint, typecheck or GitHub Actions run (repo rule 11). Tests: pass.

## Round 1 majors, one line each

1. Pause, opt-out or market-off hides own-only events: fixed. See 5.1, 5.2, 5.4, S15(a), S5 and tests 46 and 47. I
   retried the attack: the writer will not re-show an event a trigger hid (`writer.py:601-611`).
2. No re-check fetches an own item: fixed in intent (S13, test 48). The `next_check_at` null reasoning is
   backwards, and merged items are not covered (report finding 3, minor).
3. Event matching named, own type ranked last, better source wins: fixed (4.1 step 6, S14, test 49). I retried
   the attack: the pipeline dedupes against stored items (`pipeline.py:239-251`). A low wording slip remains
   (finding 9).
4. Purge and one-item takedown scrub own-only events: still open (report finding 2, major). The purge is
   covered. The item takedown leaves `discovery_items.payload`, `venue_name`, `events_history` and
   `ticket_url`, and the design names `events.venue_name`, which does not exist (the column is `venue_text`).
5. Own trend rows earn `talked_about`, with self and paid posts not counted: still open (report finding 1,
   major). S11 adds `voices` and `mentions` columns that already exist as not-null columns. It also sums daily
   voices across the week, so one person counts as up to seven voices, and the venue and paid posters stay
   in `voices`.
6. Social platforms deliver trend counts only; the places plug-in never reads `instagram`: fixed (2.2, S2,
   tests 50 and 51).
7. Free text scrubbed, URL queries removed, social links refused, names limit stated: fixed (2.3, section 8,
   test 54). `clean.scrub` does remove `@handles`.
8. `place_own_ratings` applies all three tests, and the place page reads own ratings only through it: fixed for
   the place page (S6, 7.2, tests 22, 25 and 30). B25's ranking read still bypasses the market switch, and
   the real reader is `packages/ranking/src/ratings/read.ts`, not B09 (finding 7, minor).
9. Switching on needs a founder staff actor at every door: fixed as round 1 asked (S4, test 20). Gaps remain:
   - a service caller can still name the founder's id;
   - `opted_out` true → false is not covered (finding 6, minor);
   - the console door now fails, because `admin_source_update` no longer sets the reason (finding 4, minor);
   - `staff(id)` does not exist; staff are in `staff_roles` (finding 5, minor).

## "Look for" answers, one line each

1. Round 1 majors: 7 are fixed (1, 2, 3, 6, 7, 8 and 9) and 2 are still open (4 and 5). I retried the original
   attacks for 1, 2, 5, 8 and 9 (see above).
2. New issues in the fix diff: five changes cannot be built as written on today's schema or code:
   - S11 columns that already exist;
   - `events.venue_name`;
   - `staff(id)`;
   - S4 without the console reason;
   - `own_post` against S11's self flag.

   Two rules can still be got round: the ranking read ignores the market switch, and `opted_out` is outside
   S4. One test passes while its rule is broken: test 56 does not check `payload`. Test 53 would also pass
   with S11's double count.
3. Cross-references: sections 1 to 8, S1 to S15 and tests 46 to 58 agree with each other. Three slips:
   - the trend example now sits under 2.3 (low, finding 10);
   - the fix1 hand-over cites test 52 for finding 8 (low, finding 11);
   - `venue_name` against `venue_text` (part of finding 2).
4. No secrets, personal data, client data or AI product name in the diff (grep found none). The fix commits
   carry no AI credit line. The orchestrator's merge commit subject on `oracle/ps03` names the fix branch,
   which begins with the vendor prefix. It is outside the two files, so it is noted here, not reported.

## Known limits

- I opened the latest definitions of `refresh_buzz` (b46_03), `trending_inputs` (pltrend_03), `record_buzz`,
  `place_vendor_ratings`, `admin_source_update`, `admin_begin`, `purge_source`, `purge_discovery_source`,
  the discovery writer, re-check and dedupe code, and B25's search-document read.
- I did not re-check the minors and lows from round 1 that the fix also touched (10 to 23), beyond what the
  findings above say. Minors 13 and 16 were left on purpose and are not reported.

## Founder said

(nothing)
