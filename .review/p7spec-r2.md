Round: 2
Findings: 4
Blockers: 0
Majors: 0
1. [minor] docs/product/11-screens-and-flows.md:153 (with docs/product/04-group-decision.md:122) "More options" from Plan home (23) also offers the shape, but the new "Picks when the vote opens" rule only covers a shape A vote. If the organiser switches a shared shape A plan with picks to B (`pick_time`, place fixed), picks on the other options have nowhere to go, which breaks "Picks are never dropped". A switch to D locks the plan, so it is in effect a "Just pick". Fix: say the shape can change only before sharing (After sharing, "More options" opens the vote on shape A only), or say what picks become on B, C and D.
2. [minor] plan/02-data-model.md:97 The rule turns the existing `pick` rows into `vote` once, when the vote opens. It does not say what kind a later write gets when it comes from a Simple-mode surface. Examples: a guest whose W1 page loaded before the vote opened taps "I'm in, B works", or a friend replies to the people number in the Simple-mode format. A new `pick` row in an open plan is never converted, and nothing says whether step 7 counts it. Fix: one line in plan/02, for example "the server sets the kind from `plans.mode` at the time of the write, never from the client".
3. [minor] plan/02-data-model.md:97 (with docs/product/13-metrics.md:75-76) Picks are turned into `vote` rows in place ("no new row"), so nothing records that a vote started as a Simple-mode pick. 13 says its metrics are "read for each mode apart". "Maybe share" (the evidence for the decision 17 provision) and "Open vote taps" would count the converted picks as open-vote Ins, although Maybe was never offered for them, so Maybe share comes out too low. Fix: keep a `from_pick` flag (or the original kind) on the row, or count only votes cast after the vote opened.
4. [low] docs/product/04-group-decision.md:42 "Their own pick counts as their In until they vote otherwise" can be read as "any other vote replaces the pick". The new step 5 rule says an In on another place does not replace it; only a new answer on the same place does. Fix: "...until they change their answer on that place (step 5)".
Tests: pass
Verdict: minors only

## Round 1 findings

- Round 1 major (Simple-mode picks when the vote is opened): **fixed.** 04 step 5 (line 122) states the rule and works through the round 1 example. 11 F-4a step 1 (line 153) points to it. The plan/02 `votes` row (line 97) and the "Vote values" paragraph (line 107) both say the same thing: each pick becomes an In of kind `vote` on the same place, there is one answer per friend per place, nobody is counted twice and no pick is dropped. The three files agree.
  - The `votes` keys are consistent. A partial unique index on (pitch, member) for kinds `pick` and `vote` allows both "one In per place" and Simple mode's "one pick per plan" (a partial unique index on (plan, member) where kind is `pick`). Converting every row at once leaves no row in conflict. `repick` rows stay separate, as the quick re-pick needs.
  - Attacks re-run against the fix, and the result of each:
    - 3 B picks, then 2 In on C: B leads, 3 to 2. Correct.
    - A B picker also votes In on C: B still has 3. Correct.
    - A B picker votes Pass on B: the In is replaced, not added to, so the Pass guard counts that friend once. Correct.
    - Friends who do not vote again keep their In. Correct.
    - Step 7 (most In, fewest Pass, most Maybe, the guard) reads the converted rows with no special case. Correct.
    - Organiser's tap count (04:77, "plus 1 to open the vote"): unchanged and still right.
    - Re-open after lock (T10) and the quick re-pick (kind `repick`) do not touch the conversion. Correct.
  - The fix contradicts nothing in 04, 07, 11, 13, plan/02, plan/03 or plan/12. Findings 1 to 4 above are gaps at its edges, not wrong results in a normal plan.
- Round 1 minors 2 to 13: not in the fix brief, so the fix diff (13ce007) leaves them unchanged. Under decision 144 they go to OPEN-ITEMS.md and are not counted again here.

## Notes

- What I reviewed: `oracle/p7spec` at 4a94fa3 against `main` at b4e373b. I read the fix diff (13ce007) in full, plus the parts of 04, 11, 13 and plan/02 that the fix touches.
- Checks run (docs only, so there is no suite):
  - Every backtick path added in the branch diff resolves.
  - The branch adds no Markdown links.
  - Every changed file is under `docs/`, `plan/`, `.review/` or `.handover/`.
  - The branch has no `main` change, no secret and no personal data.
- The fix stayed in scope. It changed 3 docs and its own hand-over. Its hand-over gives the model and effort, the new lines word for word, a self-check and known limits. It had no tests to run.
- Rule 8 (decision 146): merge commit 4a94fa3 names a `claude/...` branch. This comes from the orchestrator's branch scheme (the brief assigns those names), not from the builder. I record it here and do not count it as a finding.
