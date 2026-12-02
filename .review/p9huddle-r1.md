# Review: p9huddle, round 1

Round: 1
Findings: 12
Blockers: 0
Majors: 2
1. [major] packages/huddle-engine/src/v2/decide.ts:361 Picks are dropped when the vote opens. `decideOpen` counts only votes of kind `vote`, and nothing in v2 turns each Simple-mode pick into an In of kind `vote` on the same place (04 step 5, "Picks are never dropped"). The organiser's own pick also does not count as their In. The spec's own example gives the wrong winner: 3 friends pick B, the vote opens, 2 friends vote In on C, and the engine says "Place C won. 2 of 6 said In" when B should lead 3 to 2. `everyoneVoted` and `repickEligibility` have the same gap. No test covers the rule. Fix: add an `openVote` step, or have `decideOpen` read each person's latest pick as their In on that place until they vote on that place. Keep one In per person per place, let a later vote on that place replace the pick, and add a test of the 04 example (B 3, C 2; a B picker votes In on C, B still 3; a B picker votes Pass on B, B drops to 2).
2. [major] packages/huddle-engine/src/v2/decide.ts:405 "Everyone passes on everything" gives a winner. When every voter passes on every place, every place is guarded, so the guard is lifted. The normal steps then return status `decided`, and `lockStep` locks on that place at K2 with reason `deadline`. The why line is "A tie. Place A fits the group's taste a little better and is easier to book." 04 step 10 says Tilly offers 2 new places and the organiser can "Just pick". Fix: when no place has an In and every place left is guarded, return `nothing_passes` (or `needs_organiser`) with a line saying everyone passed. `lockStep` must then not lock on its own. Add a test.
3. [minor] packages/huddle-engine/src/v2/decide.ts:330 The tie order breaks when only some places have travel times. The shorter-trip step is skipped for any pair where one place lacks travel times, so the ranking can go in a circle (A beats C on trip, C beats B on fit, B beats A on fit). The winner then depends on list order: the 6 orders of the same 3 places gave 3 different winners. Fix: decide once, before sorting, whether step 5 runs for all the tied places (only when every one of them has a longest trip). Otherwise skip it for all of them.
4. [minor] packages/huddle-engine/src/v2/repick.ts:209 A quick re-pick runs the open-vote guard, so it can drop the current place for one with fewer In. With 3 In and 4 Pass on the current place and 1 In on X, it moves to X. 04 and plan/12 1.8 say "Most In wins; a tie keeps the current place". The why line ("Quick re-pick: Place X 1, Place CUR 3.") does not say why the lower count won. Fix: either rank by most In only, as the spec says, or keep the guard and give it its own line. Ask for a spec ruling if unsure.
5. [minor] packages/huddle-engine/src/v2/decide.ts:136 Whether a Can't removes a place depends on the `source` field the caller sends, not on the person's `kind`. A light guest's Can't sent with `source: "member"` removes the place. Fix: work out member or guest from `people` (Person.kind) and ignore `source`, or reject a mismatch.
6. [minor] packages/huddle-engine/src/v2/ktable.ts:161 K1 can fall after the table time. A plan made 10 minutes before the table gets a cutoff 10 minutes after the table (the 20-minute floor), and K2 comes later still. Fix: cap the cutoff at the table time (or refuse an open vote that close to the table) and add a test.
7. [minor] packages/huddle-engine/src/v2/plan.ts:296 At K2 `lockStep` locks even when fewer than 2 people are in. 04 step 10 says: "Fewer than 2 in at K1: go anyway, move, or cancel?" Fix: at K1, with fewer than 2 in, return a `too_few` prompt and do not lock on its own at K2.
8. [minor] packages/huddle-engine/src/v2/repick.ts:127 The `in_overridden` ground is too broad. It accepts an In on any place other than the winner, not only on the leader the organiser overrode. It also reads stale votes: an In later changed to Pass still counts. Fix: use each person's latest vote, and check it against the place that was leading when "Just pick" was used.
9. [minor] packages/huddle-engine/src/v2/plan.ts:328 `everyoneVoted` counts places that a Can't removed. A crew that voted on every place still on the list never gets the T3 "everyone voted" prompt. Fix: use the step-1 list (`applyStep1(...).inList`) instead of filtering on `breaksLimit` alone.
10. [minor] packages/huddle-engine/src/v2/decide.ts:274 In a Simple-mode tie with equal fit scores, the option shown first wins (README choice 2), but the line still says "<place> fits the group a little better", which is untrue. Fix: give a separate line for the list-order case.
11. [minor] .handover/p9huddle-g1.md:22 The builder did not run the tests of the packages that depend on the engine (api, mobile), though `src/scoring.ts` is shared v1 code. CLAUDE.md rule 11 asks for `--filter='...[origin/main]'`. I ran `apps/api` typecheck (pass). The `apps/api` tests need the local database (Docker), which this cloud session does not have, so they did not run. Fix: run the api and mobile tests on the server before merge.
12. [low] packages/huddle-engine/src/v2/plan.ts:52 Shape B with the wrong number of places reports `rsvp_needs_one_place`. Separately, `nextAfterDecline` calls any next place "the runner-up", even when it is third or lower. Fix: add a `needs_one_place` reason, and word the line "Next up is <place>".
Tests: pass
Verdict: fix needed

## What I checked

- Base: `main` at 1788b1b94. The branch is `oracle/p9huddle` at c7642f7, with 18 files changed: v2 under `packages/huddle-engine/src/v2/`, tests under `test/v2/`, a small v1 flag in `scoring.ts` and `config.ts`, the README and the hand-over.
- Spec: `origin/oracle/p7spec` `docs/product/04-group-decision.md` (G0) and `plan/12` sections 1.0 to 1.10.
- Round 1 earned (decision 144 (6)):
  - The self-check against the brief and the known limits are in the hand-over.
  - The package tests, lint, typecheck and build output are pasted.
  - The dependents were not run (finding 11).
  - The part brief's "Done when" is not in this repository, so I could not read it. The self-check is laid out by "Done when" items, each with named tests.
- Checks I ran on the branch as it is, in this cloud session:
  - `pnpm install --frozen-lockfile`: pass (only the usual ignored build scripts notice).
  - `packages/huddle-engine`: `tsc --noEmit` clean, `eslint .` clean, `vitest run` 14 files, 169 tests passed.
  - Built the api's workspace dependencies, then `apps/api` `tsc --noEmit`: clean.
  - `apps/api` vitest: not run, because it needs the local Supabase database in Docker.
  - `pnpm turbo run ...`: turbo could not start child processes in this container ("Exec format error"). That is the container, not the code.
- 22 attack cases ran in a temporary test file, deleted and not committed. Two showed a major (findings 1 and 2). These held:
  - Love counts as In; Maybe never outweighs an In.
  - Exactly half passing does not trip the guard.
  - The coin flip gives the same result whatever the input order.
  - The floor of 2; one Can't per person.
  - "Just pick" is refused for a member, on a locked plan, and on a place that breaks a limit.
  - Named guests' and out people's votes are ignored.
  - K16 is closed by a paid deposit.
  - The K16 and K18 times of the worked example; K24 is closed on a Wednesday; no K7 hold inside 2 hours of the table.
  - After a decline, the next place skips places that break a limit.
  - Shape D has a non-empty why.
- K-table: K1 to K18 and K24 checked against plan/12 1.6, with the worked example (made 1pm, 4pm and 6:30pm) traced by hand for K1, K2, K3, K7, K9, K13, K16 and K18. They match.
  - K10, K11, K12 and K19 to K23 are values only, with no functions. That is fine for this part, because the booking engine is not in scope.
  - No time values sit outside `ktable.ts`.
- Tie rules: steps 2 to 7 are in the spec's order, with Maybe at step 4 as 04 says. The guard counts In, Maybe and Pass as "voted on that place".
- "Every pick has a why": every return path has a non-empty line. Findings 2, 4 and 10 are lines that are wrong, not empty.
- Rules:
  - No paid service, key or vendor, and no new dependency (zero-spend rule).
  - No secrets, no hard-coded paths, no real people's data. The test names are made up.
  - No mention of the AI vendor in code or commits. Commits are by `jenga-cloud`.
  - No `main` change and no workflow change.
