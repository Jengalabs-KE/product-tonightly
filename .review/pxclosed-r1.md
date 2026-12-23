Round: 1
Findings: 8
Blockers: 0
Majors: 2
Minors: 6
Tests: fail (two tests fail because of this branch: findings 1 and 2. Three more fail the same way on main)
Verdict: not ready to land. Both majors are small fixes. After them, a check of those two changes is enough.

# pxclosed: a closed place, a called-off vote, and the merge of main into pf20

Reviewed by a session that did not write it. Branch `origin/claude/pf20-merge-main-b9ycot` at `6d7b31978`: the merge `2e845d16d` and the change `33a5b9f9a`. Compared with pf20 (`5a970c9ce`) and `origin/main` (`11a3e8cd5`). pf20's own open findings are not counted.

"Shown" means I made it happen with made-up data. "Read" means code only.

## Findings

1. [major] `services/agents/src/finder/extract.ts:87-90`. **The merge breaks a test that passes on main, and an event with a date but no time loses its date.**
   - Shown: `test/start-year-first.test.ts`, "2027-03-05 is read", fails here and on a trial merge with today's main. It passes with main's own `extract.ts`.
   - Why: main keeps a start that begins with the year, and keeps any other start as words for the curator (`startAsWritten`). pf20's `startInText` accepts only a start with a time and deletes the rest. The merge runs both, so a date alone is deleted and no words are kept.
   - What people get: the find reaches the curator with no day and no note. The same happens to any start that the page's text does not back up (read).
   - The hand-over reports 6 agents test files on the merge. The full suite has 49, and this one was not among the 6.
   - Smallest fix: when `startInText` says no, move the start to `startAsWritten` instead of deleting it. Then change main's one test, so that a date alone is kept as words. Do not simply let a date alone through as a start: the finder would treat it as midnight UTC, which is 3am in Nairobi.

2. [major] `apps/api/src/modules/plans/loop.ts:445`. **The new words for a plan with no place break an existing test.**
   - Shown: `test/contract/plans-alone.test.ts:246` expects "Add a place". The message is now "There is no place on the list yet. Add one, then lock it."
   - The new words are fine for people. It is major only because main would go red. The hand-over does not list it.
   - Smallest fix: change the test to the new words.

3. [minor] `apps/api/src/modules/plans/routes.ts:810`. **A "just say you're in" (RSVP) plan on a closed place still gets the old, wrong reason.** Shown: creating one says "That place doesn't fit everyone's needs." when the place is only closed. Smallest fix: use the same words as `cantPick` in `loop.ts`.

4. [minor] `apps/api/src/modules/plans/loop.ts:438-456`. **With hidden votes, the co-organiser is told how a place did.** Shown: with "hide votes" on, their "Lock it now" answers "Place 1: got Passes and nobody in." The rule (T39) is that only the organiser sees votes before the close. The old message named no place. Smallest fix: when votes are hidden from the caller, say "can't win yet" for that place.

5. [minor] `apps/api/src/modules/plans/i-decide-state.ts:78` with `packages/contracts/src/i-decide.ts:156` and `IDecideHome.tsx:167`. **A place that has closed for good is described as a matter of hours.** Shown: the API sends `closed: "all"` for one. Read: the page then says it "is closed at that time, by the hours we have" and offers "or change the time". Another time does not help. Smallest fix: a third value for a place marked closed, with its own line and no offer of another time.

6. [minor] `apps/api/src/modules/plans/loop.ts:458-460`. **A full list can offer a way out that nobody has.** Shown by setting the data by hand: with three places from Tilly, it says "ask someone to take their pitch back". Only the member who added a place can take it back. Read: a guest has no such route either. This is rare, because the organiser usually added at least one. Smallest fix: say it only when a member added one of the places; otherwise offer another time or a new plan.

7. [minor] `apps/api/src/modules/plans/engine.ts` (`closedIn`) and `packages/huddle-engine/src/time.ts:64`. **An event on at another time is called "closed at the plan's time".** Read: an event outside the plan's time fails the same hours check, so its card and the guest page now use a place's word. Smallest fix: "not on at the plan's time" for events.

8. [minor] Documents left behind.
   - `tests/journey/README.md:38` still says the table size counts account holders only and is typed because of F3. The merge fixed F3.
   - `apps/web/app/(guest)/_lib/linkPlans.ts:11` still lists "called off" as a link that stopped working.
   - The hand-over points to `.review/pf20-c2.md`, which is not on this branch. It is on `claude/pf20-c2-review-y8nc9c`.

## The merge: is anything lost?

**No file and no line of code is lost. One rule is lost: finding 1.**

- I compared every file both sides changed (50), line by line apart from the snapshots. All 169 files from pf20 and 886 from main are there. The only lines missing are pf20's old `going` count, which was replaced on purpose, and import lines that were joined.
- Six files that only one side had changed were also edited: four pf20 tests moved to `coming`, and two journey tests that no longer expect fault F3. All are right.
- One count: `coming` everywhere, as `.review/pf35a-r1.md` asked. No plan screen reads `going` any more. The booking helper counts through `headCountOf`.
- Both sides' fixes stay: event called off or sold out, "N invited", the phone's "No booking saved" words, main's shared outbox for WhatsApp bookings, and pf20's rule that a real site gets no made-up places.
- `STATUS.md`: every line from both sides is there.

## pxclosed's own work: checked and fine

- The lock message names each place and a reason. A person's need is only "doesn't fit everyone's needs", and no name or budget is said (shown).
- Both ways out, another place and another time, lead to a locked plan (its tests).
- A called-off vote plan shows no places, counts, names or organiser. A link that was switched off stays gone, and the page ends two days after the plan's end (its tests).
- Every guest change on a called-off plan is refused with the same words. Reading the album or the bill stays closed. Bringing the plan back opens it again.
- An open guest page switches to "This plan was called off" at the next refresh or tap (read).
- Hours we do not have give no warning, on the vote and on "I decide" (its tests).
- The known limits in the hand-over are honest. One to plan for: a vote plan can still lock on a place marked closed for good, with no warning (shown).

## Before landing

- Main has moved by two changes (pxsplit, pxnightm). A trial merge has no conflicts. On it, types are clean for the API and web, the web plan and night tests pass, and finding 1 still fails.
- **pf20m merged main into pf20 as well, on its own** (`claude/pf20m-fix1-bv3x4v`). The two branches conflict in 14 files, among them `Decided.tsx`, `PlanHeader.tsx`, `SelfBooking.tsx`, `Pitches.tsx` and `PlanHome.tsx`. Land one, then settle the other on top of it. Do not take one side whole.
- This change adds no migration.

## Tests

On the branch, with a fresh database for each API part:

```
huddle-engine     Test Files  20 passed (20)               Tests  272 passed (272)
contracts         Test Files  25 passed (25)               Tests  347 passed (347)
API, part 1 of 3  Test Files  47 passed (47)               Tests  552 passed | 1 expected fail (553)
API, part 2 of 3  Test Files  47 passed (47)               Tests  571 passed | 9 expected fail (580)
API, part 3 of 3  Test Files  1 failed | 45 passed (46)    Tests  1 failed | 637 passed (638)       finding 2
web, all          Test Files  150 passed (150)             Tests  2291 passed (2291)
phone, all        Test Files  124 passed (124)             Tests  1979 passed | 2 skipped (1981)
agents            Test Files  1 failed | 48 passed (49)    Tests  1 failed | 2221 passed (2222)     finding 1
notify            Test Files  15 passed (15)               Tests  277 passed (277)
whatsapp          Test Files  29 passed (29)               Tests  868 passed (868)
tests/            Test Files  1 failed | 25 passed (26)    Tests  1 failed | 393 passed | 4 expected fail | 48 todo (446)   also fails on main
browser journey   16 passed (2.0m), four of them known faults that fail as expected
```

- API tests kept beside their modules, outside the package's own test command: takes 143, ask 117 of 118, whatsapp 71 of 73, whatsapp offline 20 (9 skipped), consents 31, advisory 39, freshness 20, seen 20, editorial 6 passed.
- **Failing on main too, so not from this branch** (I ran each on both): `tests/unit/visible-name.test.ts` (the old name in six storage or lock keys), `ask/test/level1.test.ts` (free hosts at their limit) and `whatsapp/test/webhook.test.ts` (each event stored once). A fourth, `whatsapp/test/order-and-crash.test.ts`, failed once on a database other tests had used, and passes on a fresh one.
- Types: clean for contracts, huddle-engine, API, web and phone. In `tests/` the type check has the same errors as main. Lint on pxclosed's files: clean.
- First screens, on the branch: `63 measured, 0 over 300.0 KB; biggest /me at 298.1 KB.` On the trial merge with today's main the check also passes, with `/plans/[id]` at 295.8 KB.
- Not run: the database's own SQL tests (no migration changed here), the web app's other browser suites, a real phone, and lint on the whole repository. I did not look at the new pages by eye.
