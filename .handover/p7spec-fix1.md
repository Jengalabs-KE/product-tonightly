Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added the "Picks when the vote opens" rule to 04 step 5 (each pick becomes an In of kind `vote` on the same place; one In per friend per place; nobody counted twice), with the review's example worked through.
11 F-4a step 1 now points to it. plan/02 `votes` row: unique key and the pick-to-vote conversion now say the same; the Vote values paragraph has one matching sentence.
Files changed: docs/product/04-group-decision.md, docs/product/11-screens-and-flows.md, plan/02-data-model.md, .handover/p7spec-fix1.md
Tests run and result: none (docs only). New lines:
- 04 step 5: "**Picks when the vote opens (keeps people's choice).** ... turns each pick into an **In of kind `vote` on the same place**. Each friend holds **at most one In per place**, and nobody is counted twice ... Example: 3 friends pick B, the organiser opens the vote, 2 friends vote In on C. B has 3 In and C has 2, so B leads ..."
- 11 F-4a: "If friends already picked, each pick becomes an In on the same place, one In per friend per place, nobody counted twice (`04` step 5, "Picks when the vote opens")."
- plan/02 votes: "unique (pitch, member) among kinds `pick` and `vote` (one In per friend per place); unique (pitch, member, kind) for `repick` ... each `pick` row is updated to kind `vote` on the same pitch, same value, no new row"
Self-check against the brief:
- 04 states the rule with the example: quoted above, and re-read.
- 11 and plan/02 agree: all say pick becomes vote-kind In on the same place, one In per friend per place.
- No other change: git diff --stat shows only the three docs (plus this hand-over).
Known limits: A friend with a pick on B who votes In on C keeps both Ins (one per place); a plan allowing only one In per plan would need a different rule. The `04:77` tap count ("plus 1 to open the vote") is unchanged.
What is left or risky: nothing. Minors 2 to 13 are out of scope.

## Founder said
nothing
