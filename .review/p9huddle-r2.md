# Review: p9huddle, round 2

Round: 2
Findings: 14
Blockers: 0
Majors: 0
1. [minor] packages/huddle-engine/src/v2/decide.ts:428 The new "everyone passed" check only fires when every place is guarded. A place nobody voted on is never guarded, so it still wins. Example: 3 friends pass on A and B and leave C untouched. C wins with the line "Place C won. 0 of 6 said In, nobody passed.", and `lockStep` locks on C at K2. The rule's steps do allow this, but 04 step 10 ("Everyone passes on everything": Tilly offers 2 new places) suggests no lock, and "nobody passed" misleads when nobody voted at all. Fix: get a spec ruling. If it is "no lock", return `nothing_passes` when no place has an In and every place with votes is guarded. If C may win, give it its own line (for example "Nobody voted on Place C; everyone passed on the rest") and have the organiser confirm it (`needs_organiser`) instead of a silent K2 lock. Add a test either way.
2. [minor] packages/huddle-engine/src/v2/repick.ts:139 Fix1 narrowed the `pick_lost` ground. A friend who picked B and then tapped In on B in the open vote (the normal "I'm in, B works" button) cannot ask for a re-pick when C wins. Before fix1 they could. Their answer did not change (In to In), so their pick still lost. A picker who switched to Maybe or Pass rightly loses the ground. Fix: keep `pick_lost` while the latest vote on the picked place is still In or Love. Add a test (pick B, vote In on B, C wins: ground `pick_lost`). Ask for a spec ruling if unsure.
3. [minor] packages/huddle-engine/src/v2/decide.ts:79 `votesWithPicks` (through `latestPicks`) chooses each person's latest pick only from places still on the list. If someone's latest pick is on a place a Can't removed, their older, replaced pick comes back as an In. Example: Amani picks B, then switches to D, and D is removed by a Can't. B gets 1 In and ties with C. Fix: take each person's latest pick over all places first, then drop it if that place is off the list. The same applies to `decideSimple`. Add a test.
4. [minor] packages/huddle-engine/src/v2/decide.ts:351 (r1 #3, still open) The tie order can go in a circle when only some places have travel times, so the winner depends on list order. The code is unchanged. Fix as in r1.
5. [minor] packages/huddle-engine/src/v2/repick.ts:217 (r1 #4, still open) A quick re-pick runs the open-vote guard, so it can drop the current place for one with fewer In. 04 says "Most In wins; a tie keeps the current place". Fix as in r1.
6. [minor] packages/huddle-engine/src/v2/decide.ts:154 (r1 #5, still open) Whether a Can't removes a place depends on the caller's `source` field, not on `Person.kind`. Fix as in r1.
7. [minor] packages/huddle-engine/src/v2/ktable.ts:161 (r1 #6, still open) K1 can fall after the table time for a plan made close to the table. Fix as in r1.
8. [minor] packages/huddle-engine/src/v2/plan.ts:298 (r1 #7, still open) At K2 `lockStep` locks even when fewer than 2 people are in. 04 step 10 asks "go anyway, move, or cancel?" Fix as in r1.
9. [minor] packages/huddle-engine/src/v2/repick.ts:136 (r1 #8, part fixed) The ground now uses each person's latest vote; I checked that a later Pass no longer counts. It still accepts an In on any place other than the winner, not only on the leader the organiser overrode. Fix: check against the place that led when "Just pick" was used.
10. [minor] packages/huddle-engine/src/v2/plan.ts:330 (r1 #9, still open) `everyoneVoted` still counts places a Can't removed (it filters on `breaksLimit` only). Fix: use `applyStep1(...).inList`.
11. [minor] packages/huddle-engine/src/v2/decide.ts:295 (r1 #10, still open) In a Simple-mode tie with equal fit scores, list order wins but the line says "fits the group a little better". Fix as in r1.
12. [minor] .handover/p9huddle-g1.md:22 (r1 #11, part done) In this round I ran the `apps/mobile` typecheck and tests (pass, 395 tests) and the `apps/api` typecheck (pass). The `apps/api` tests still need the Docker database and have not run anywhere. The fix only changes `src/v2`, which api and mobile do not import yet. Fix: run the api tests on the server before merge.
13. [low] packages/huddle-engine/src/v2/plan.ts:52 (r1 #12, still open) Shape B with the wrong number of places reports `rsvp_needs_one_place`. `nextAfterDecline` calls any next place "the runner-up". Fix as in r1.
14. [low] commit 174b9fc The merge commit's subject names the session branch `claude/p9huddle-fix1-...`. CLAUDE.md rule 8 says commits do not mention the AI vendor. The orchestrator's merge step wrote it, not the fix. Fix: have the merge step word subjects as "Merge part fix1 into oracle/p9huddle". Do not rewrite history.
Tests: pass
Verdict: minors only

## Round-1 majors: both fixed

- **r1 #1 (picks dropped when the vote opens): fixed.** `votesWithPicks` turns each person's latest pick into one In of kind `vote` on that place, until they vote on that place. `decideOpen`, `everyoneVoted` and the re-pick grounds all use it.
  - Against `origin/oracle/p7spec` 04 step 5, end to end through `decidePlan` in open mode: 3 pick B and 2 vote In on C gives B, "3 of 6 said In".
  - A B picker who also votes In on C holds one In on each, so B stays at 3. A B picker who votes Pass or Maybe on B replaces their In.
  - The organiser's own pick counts as their In. A repeated pick counts once. A switched pick counts only the latest.
  - Picks by named guests and by people who are out are ignored. A light guest's pick counts.
  - The result is the same whatever order the votes arrive in.
  - The guard counts the pick's In correctly (3 pick B, 4 pass B: B is guarded and C wins, with the guard line).
  - K5 early agreement now counts the Ins from picks.
  - "Just pick" against a lead made of picks asks first ("The group is leaning to Place A (2 In)").
  - Quick re-pick (kind `repick`) does not take in Simple-mode picks.
- **r1 #2 (everyone passes on everything gives a winner): fixed for the case the spec names.**
  - When every place is guarded and none has an In, `decideOpen` returns `nothing_passes`, with no place and why code `everyone_passed`.
  - `lockStep` never locks on `nothing_passes`: it returns `none` before K1 and the `cutoff` prompt from K1 on, also past K2. I checked this in shapes A and C.
  - It still returns `nothing_passes` when a single Maybe is among the passes.
  - With one In on a guarded place and every place guarded, the guard lifts and that place wins, as the rule says.
  - "Just pick" after everyone passed gives the plain "Org picked this." with no "leaning" prompt.
  - A quick re-pick where everyone passes keeps the current place.
  - The gap left is finding 1: a place nobody voted on.
- **Did the fix break anything?** It made one side change to re-pick grounds, `pick_lost` (finding 2). I found nothing else. The 169 earlier tests still pass, and Simple mode (`decideSimple`) is unchanged.
- The fix's 5 new tests fail with the round-1 source and pass with the fix. I checked this by putting the c7642f7 `src/v2` back for one run, then restoring it.

## What I checked

- Spec: `origin/oracle/p7spec` `docs/product/04-group-decision.md` step 5 ("Picks when the vote opens"), step 7 (the guard) and step 10 ("Everyone passes on everything").
- Fix diff: `c7642f7..174b9fc`. It touches `decide.ts`, `plan.ts`, `repick.ts`, `types.ts`, `test/v2/open.test.ts` and the hand-overs. Nothing outside the engine changed. `main` was not changed by the branch.
- Checks I ran on `oracle/p9huddle` as it is (174b9fc), in this cloud session:
  - `pnpm install --frozen-lockfile`: installed. It printed only the usual notice about ignored build scripts.
  - `packages/huddle-engine` typecheck (`tsc --noEmit`): clean.
  - `packages/huddle-engine` lint (`eslint .`): clean.
  - `packages/huddle-engine` tests (`vitest run`): 14 files, 174 tests passed.
  - I built the workspace packages the api and mobile apps use, then ran:
    - `apps/api` typecheck: clean.
    - `apps/mobile` typecheck: clean.
    - `apps/mobile` tests: 22 files, 395 tests passed.
  - `apps/api` tests: not run. `scripts/test-db.sh` needs the Docker database, which this session does not have (finding 12).
  - No CI or GitHub workflow was run.
- I ran 22 attack cases in a temporary test file, then deleted it; it was never committed. They cover:
  - the 04 example end to end;
  - picks on removed or limit-breaking places, switched picks, repeated picks and guests' picks;
  - Maybe replacing a pick;
  - everyone passing, with and without a Maybe, a lone In or a place nobody voted on;
  - `lockStep` before K1, at K1 and after K2;
  - `everyoneVoted` with picks;
  - Simple mode unchanged;
  - quick re-pick;
  - vote order;
  - the guard with picks;
  - the re-pick grounds;
  - "Just pick";
  - K5 early agreement;
  - shape C.

  Three found minors (findings 1 to 3). None found a blocker or a major.
- Rules:
  - No secrets, hard-coded paths, paid services or new dependencies.
  - The test names are made up.
  - The commits are by Jenga Labs / jenga-cloud.
  - No workflow change.
  - Finding 14 is the only rule point.
