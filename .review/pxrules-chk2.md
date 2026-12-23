Round: 2
Findings: 5
Blockers: 0
Majors: 0
Minors: 5
Tests: fail (1 old test in one plans file; it fails the same on main alone, and depends on the time of day. Everything else passes: the whole API suite, every API module, the huddle engine and the type checks.)

Checked: `claude/pxrules-fix1-9qilyj` at `59621b681`, merged locally with `origin/main` at `f58ce8595618f53070db215cbc946f4d01a6e902`. The merge was not pushed.
Reviewer: a fresh session that did not write the code. Made-up data only.

**Ready to land.** The major is closed. The fix broke nothing that was tried or tested. One rule changed, the tie fix the last check asked for, and nothing else.

## The questions asked

| Question | Answer |
|---|---|
| Is the major closed? | **Yes.** The list, the result, the lock line and the refusal all say the size now. |
| Did the fix break anything? | **No.** Every suite was run. See "Tests run". |
| Did any other rule change? | **No.** Only the tie fix from finding 5 of the last check. |
| Do the new tests catch the faults? | **Yes.** On `main`'s code, 10 of 14 in the API file and 1 of 25 in the engine file fail. On the merge all pass. |
| Which `main`? | `f58ce8595618f53070db215cbc946f4d01a6e902`. It moved during this check, so the merge was made again and every test was run on the new one. The cases tried by hand ran on the merge with the `main` before it, `f8a1fbb11`. The newer `main` changes none of the code files the fix changes. |

## The major, tried through the server

A place that takes 3, a place that takes 20, 2 members and 4 link guests. All 6 chose the small place, in the open vote and in Simple mode, and the organiser locked. The closed vote and the timer were tried with only the 2 members' votes in.

| Where | What it says now |
|---|---|
| The list, for the organiser and a friend | "can't take a group of 6" on the small place |
| The result when the vote closes | "Small can't take a group of 6. No votes for a place still in the running, so ..." |
| The organiser's lock, and the worker's timer | The same line, stored and posted on the plan |
| The organiser picks the small place | "That place can't take a group of 6, so it can't be picked." |
| A new place added to the list | The warning is there at once |

- **The number is right.** A guest still waiting for approval is not counted. A count set by hand is used, and clearing it goes back to the people in. An older plan still counts members only, as it decides.
- **Nobody's private need is said.** When a place is out only for someone's own need, it is not named. When it is out for both, only the size is said.
- When nobody chose anything, the page still says "Nobody voted".

## No other rule changed

- **The open vote and Simple mode, old rule against new.** 400,000 made-up plans were run through both. Simple mode: no difference at all. Open vote: 1,781 differ, and every one is a tie of three or more where a place has no trip time. That is the fix asked for.
- **List order.** With the old rule, 242 of those plans changed winner when only the list order changed. With the new rule, none do, apart from full ties that the organiser or the coin settles.
- **The stored result.** Once decided, the page keeps the winner, the reason and the runner-up from the lock. Tried: guests drop out, a swap, the vote opened again and locked again, a booked plan, "We decided in the chat", and a runner-up taken off the list. Each showed the right winner, never as its own runner-up. On `main` the page still named the old winner after a swap; the fix puts that right too.

## Findings

None of these stops the landing.

1. **[minor, old, now easier to reach] A guest's own page does not say why.** `apps/api/src/modules/guests/routes.ts`, the options and `winner.why`.
   - Tried: a guest sees 6 In on the small place and no warning, then sees the big place win with no reason. Members see both.
   - The guest page never carried a size warning or a reason, so the fix did not cause this. Guests now change the outcome, so it matters more.
   - Fix: send the size warning per option, and the stored line once decided.

2. **[minor, old, now easier to reach] The phone says "Every place was turned down" when they are too small.** `apps/mobile/src/features/plan/ui/Flow.tsx:67`.
   - In Simple mode with every place too small, the server says "offer new options", even before anyone picks. The phone shows its own fixed words for that, and nobody turned anything down. Read from the code, not seen on a phone.
   - Fix: show the server's reason when there is one, or say "None of these places works for the group."

3. **[minor, known] The page can still wait for votes, or say "Nobody voted", when people did.** `packages/huddle-engine/src/v2/plan.ts:336` and `loop.ts`, `resultOf`.
   - If everyone chose only the too-small place, the vote stays open until the cutoff. That lets them choose again, and the list now says why. The builder left it because changing it is a rule change. That is right.
   - When a place is out for someone's own need, the page says "Nobody voted" until the lock, then "No votes for a place still in the running". `main` does the same. Fix: use the second line in both places. It names nobody.

4. **[minor] The runner-up shown may not be the one a swap picks.** `loop.ts`, `resultOf` and `repickLoop`.
   - The page shows the runner-up stored at the lock. "Swap to the runner-up" with no place named takes the best other place as it stands now. Tried: the page named one big place, guests dropped out, and the swap went to the small place, which then fitted.
   - No web or phone screen offers that swap on this kind of plan today.
   - Fix: swap to the stored runner-up when it still fits.

5. **[minor, for Nilay, open from the last check] In a group of 2, the trip line hints at where the other person starts.** Keep the line, or in groups under 4 say only "A tie. Mama Rocks was a little better for the group."

## The last check's findings

| # | Then | Now |
|---|---|---|
| 1 | Major: nobody is told | **Closed** |
| 2 | False words when the chosen place is out | **Closed for size.** The rest is finding 3 here |
| 3 | The winner shown as second best | **Closed** |
| 4 | A one-place plan refused without the reason | **Closed.** It says the size, and has a test |
| 5 | A three-way tie depends on list order | **Closed** |
| 6 | The trip line in a group of 2 | Open, for Nilay |

## Good to know when landing

- `STATUS.md` conflicts with `main` at the top. It is the only conflict: keep both entries, and change "waiting for a check".
- `docs/product/04-group-decision.md` has the new tie words. `plan/12-group-loop-build-out.md` 1.9, step 4, still has the old ones. One line to add.
- The branch name breaks CLAUDE.md. Rename it when landing.
- No database step, no contract change, no web or phone code.

## Tests run

Local database stack, all 145 migrations, a separate copy of the database for each run. On the merge unless it says otherwise. Run from 21:50 to 21:58, Nairobi time.

**The one failure** is `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". That file alone on `main`: `Tests  1 failed | 32 passed (33)`, the same test. It is the evening problem already in `docs/OPEN-ITEMS.md`. Run the file again in the daytime when landing.

- Huddle engine: `Test Files  20 passed (20)`, `Tests  273 passed (273)`
- API plans, part 1: `Test Files  10 passed (10)`, `Tests  161 passed (161)`
- API plans, part 2: `Test Files  1 failed | 9 passed (10)`, `Tests  1 failed | 177 passed (178)`
- API plans, part 3: `Test Files  10 passed (10)`, `Tests  142 passed (142)`
- API plans, part 4: `Test Files  9 passed (9)`, `Tests  135 passed (135)`
- API guests: `Test Files  10 passed (10)`, `Tests  152 passed (152)`
- API scenarios, integration and privacy: `Test Files  18 passed (18)`, `Tests  175 passed | 9 expected fail (184)`
- The rest of the API suite, part 1: `Test Files  21 passed (21)`, `Tests  266 passed (266)`
- The rest of the API suite, part 2: `Test Files  20 passed (20)`, `Tests  256 passed (256)`
- The rest of the API suite, part 3: `Test Files  20 passed (20)`, `Tests  267 passed (267)`
- The rest of the API suite, part 4: `Test Files  20 passed (20)`, `Tests  183 passed (183)`

API modules, each with its own settings:

- whatsapp: `Test Files  10 passed (10)`, `Tests  82 passed (82)`
- whatsapp offline, with the real SQL: `Test Files  4 passed (4)`, `Tests  29 passed (29)`
- takes: `Test Files  11 passed (11)`, `Tests  143 passed (143)`
- ask: `Test Files  16 passed (16)`, `Tests  124 passed (124)`
- seen: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
- advisory: `Test Files  3 passed (3)`, `Tests  39 passed (39)`
- consents: `Test Files  1 passed (1)`, `Tests  31 passed (31)`
- editorial: `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- freshness: `Test Files  2 passed (2)`, `Tests  20 passed (20)`

Type checks: API and huddle engine clean. Lint of the seven code files the branch changes: clean.

The branch's tests on `main`'s code:

- `plans-group-size.test.ts`: `Test Files  1 failed (1)`, `Tests  10 failed | 4 passed (14)`
- `open.test.ts`: `Test Files  1 failed (1)`, `Tests  1 failed | 24 passed (25)`

## Not checked

- The web and phone screens in a browser or on a phone. What they show is read from their code and the server's answers.
- The web and phone tests: the fix changes no code there.
- The cases above were throwaway checks. They are not in the repository.
