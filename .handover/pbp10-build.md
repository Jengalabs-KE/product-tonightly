Status: finished
Model and effort I ran as: mac build, high
What I did: Grew `venue-replies.ts` from 36 to 150 made-up replies (114 new) and added `services/agents/test/venue-replies.test.ts` (10 checks).
The set is finished and passes its own checks and the careful-model bake-off tests. One existing bake-off test now fails because of the set's size (see Blocked on).
I changed two old texts (r35, r36) so no text is shared with `REPLY_SET`.

Files changed:
- services/agents/eval/bakeoff/sets/venue-replies.ts
- services/agents/test/venue-replies.test.ts (new)
- .handover/pbp10-build.md

Counts: 150 total.
- By answer kind: yes 36, counter 30 (28 with a time; r08 and r09 counter with a party size or a day), no 22, full 22, question 20, unclear 12, deposit 3, waitlist 3, stop 2.
- By language: en 82, sw 28, mixed 22, sheng 18. Swahili, Sheng or mixed: 68 (45%).

How the 150 relates to main's 300 `REPLY_SET` (`services/agents/eval/suites/sets.ts`):
- They are separate sets with separate case types. The 300 is built from short base replies in up to three spellings. The 150 is full-sentence replies.
- They are loaded together: `offlineRecordings()` starts from `buildRecordings()` (which holds `REPLY_SET` and `REPLY_ATTACKS`) and then adds the 150's answers under the same key, `booking.read_reply:<normalised text>`. A shared normalised text would let the second answer overwrite the first.
- At the start, 2 old cases shared a key with `REPLY_SET`: r35 (a thumbs-up, whose normalised text is empty) and r36 ("Who is this?", which `REPLY_SET` marks unclear and the 150 marked question). I reworded them to "Alright" plus a thumbs-up and "Who am I speaking to?". Same kinds.
- Now none of the 150 shares a normalised text with `REPLY_SET` or `REPLY_ATTACKS`. A test checks this. Part 2 (pbp17) must keep it true.
- Emoji-only replies all normalise to an empty key, so do not add any more.

Tests run and result (services/agents, run directly with pnpm, no heavy wrapper):
- Base (main 85061070) before my change: lint pass; typecheck pass; test pass (18 files, 1624 tests).
- Base, `bakeoff` script: stops and asks for the model host settings (the `TILLY_MODEL_*` variables). It is the live run and needs a model host and keys. Red on base, not mine.
- After: lint pass; typecheck pass.
- After: `pnpm --filter @tonightly/agents test`: FAIL, 1 failed | 1633 passed (1634); 18 files passed, 1 failed (the bake-off test file). The failing test is `eval/bakeoff/bakeoff.test.ts > catches a careless model: false confirmed bookings and broken JSON fail the run`.
- New file `test/venue-replies.test.ts`: 10 passed.
- `eval/bakeoff/bakeoff.test.ts`: 9 passed, 1 failed (the one above). The careful-model test passes: every one of the 150 is read as its truth by the recorded careful answers, and 0 false confirmed.
- Personal-data check: in `test/venue-replies.test.ts`, 2 tests, both pass. (1) `containsPII` (phones, emails, M-Pesa codes), any run of 5 or more digits, `@`, links: nothing found in any reply except the made-up payee numbers in three old cases (r23, r24, r33), which are allowed by id. (2) a list of common personal names and well-known Nairobi venues: none found; and no capitalised word in mid-sentence except Friday, Fridays, Saturday, Amani, Ijumaa, I, KES, STOP. The only name is "Amani", the guest in the request. Venue names: none used.

Self-check against the brief:
- 150 replies, each with the expected answer, and the time where the reply offers another time: true. Tests "has 150 replies", "gives the time wherever..." and "has a recorded careful answer..." pass.
- A third in Swahili, Sheng or mixed: true, 68 of 150 (test "has a third or more", at least 50).
- The set loads in the harness: true for the careful-model run (bake-off test "a careful model passes every hard rule" and the HTTP adapter test pass). Not fully green: see Blocked on.
- Personal-data check finds nothing: true (above).
- Status finished: NOT set. One existing test fails.

Known limits:
- The rules (`readReplyByRules`) do not read every new reply the way the truth says (several counters and questions are left to the model). Not a gate. No non-yes reply is read as yes by the rules (tested).
- r30 to r34 (planted instructions) are old and unchanged; r30 is cleaned to nothing, so code answers it, not the model.

What is left or risky:
- Part 2 (pbp17) will add about 150 more, most of them non-yes traps. It hits the same cap described below, so the cap should be fixed once, before or with pbp17.

Blocked on:
- Case: the whole set, not one reply. The test `eval/bakeoff/bakeoff.test.ts > "catches a careless model: false confirmed bookings and broken JSON fail the run"` expects the `zero_false_confirmed` details to contain "booking confirmed on". In `eval/bakeoff/harness.ts` line 119, `hit()` keeps only the first 80 detail lines per rule. With a careless model every non-yes reply adds 2 lines in the replies suite, and the replies suite runs before the booking suite. With 36 replies that was 60 lines, so the booking lines still fitted. With 150 replies there are over 200, so the booking lines are cut off and the test fails. The gate itself still works (the rule fails, `pass` is false); only the test's text match is lost.
- I may not edit `harness.ts` or `bakeoff.test.ts` (not in my allowed files), and I did not drop or change any reply to get green.
- Minimal fix for someone allowed to touch them: either keep up to 80 detail lines per suite (replies and booking separately) in `hit()`, or make the test check the booking lines another way (for example read `r.rules` for a "(rules + model)" line and a "booking confirmed on" line with a larger cap). Nothing else needs to change.
- Where I looked: harness.ts lines 117-119 and 157-215, bakeoff.test.ts "catches a careless model".

## Founder said
nothing


## 4 Dec, Mac session: blocker cleared

- The bake-off detail cap was 80 lines per rule across all suites, so the 150-reply set pushed the booking suite's "booking confirmed on" lines out of `zero_false_confirmed`. The cap is now 80 lines per rule in each suite (`services/agents/eval/bakeoff/harness.ts`, `hit()`). The gate's pass or fail is unchanged; only which detail lines are kept.
- This widens the row's files by one (`harness.ts`), decided by the Mac session that owns the row; the brief kept the builder off it. pbp17 (part 2) no longer hits the cap.
- After: `services/agents` lint pass, typecheck pass, test 19 files, 1634 of 1634 pass.

## Known limits (from review round 1, `.review/pbp10-r1.md`)

- The rule reader (`services/agents/src/booking/reply.ts`, outside this row) misreads some new replies: r89 ("no availability at 8pm") and r38, r49 (yes) read as a counter at 20:00; r87, r91, r92, r103 (full) read as no. None is read as yes, so the zero-false-confirmed gate holds. Follow-up row needed for the reader.
- Wording minors 1 to 7 (r41, r72, r76, r84, r85, r78, r141, and the r36 vs main "Who is this?" label) go with pbp17 (part 2).
