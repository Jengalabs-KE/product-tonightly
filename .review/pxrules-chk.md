Round: 1
Findings: 6
Blockers: 0
Majors: 1
Minors: 5
Tests: fail (1 old test in one plans file; it fails the same on main, and depends on the time of day. Everything else passes: the whole API suite, every API module, the huddle engine and the type checks.)

Checked: `claude/scorecard-guest-count-b466gg` at `bd30f3ca1`, merged locally with `origin/main` at `1a34c5bd438a3c882160a0659b633ad677c3f336`. The merge was not pushed. Both were still the newest at the end of this check.
Reviewer: a fresh session that did not write the code. Made-up data only.

**Not ready to land yet: one small fix first.** The rules asked for are built and work. But when guests make a group too big for a place, nobody is told. The list shows no warning, and the page then says nobody picked it. The fix is about two lines plus a test (finding 1).

## The questions asked

| Question | Answer |
|---|---|
| Does the shorter-trip tie-break run through the server? | **Yes**, by the organiser's tap and by the worker's timer. |
| Does the winner rule's size check use the plan's one head count? | **Yes.** It is `headCountOf`, the number on the card. The warning on the list of places is a second size check, and it still counts members only (finding 1). |
| Did any other rule change? | **No.** The only source file changed is `apps/api/src/modules/plans/loop.ts` (8 lines added, 1 changed). The engine is untouched. |
| Do the new tests catch the fault? | **Yes.** On `main`, 4 of the 10 tests in the two files fail. On the merge all pass. |
| Which `main`? | `1a34c5bd438a3c882160a0659b633ad677c3f336` |

## Tried through the server, on the merge and on main

**Head count.** A place that takes 3, a place that takes 20, and 2 members in:

| Case | Main | Merge |
|---|---|---|
| 4 link guests join | Small place wins | Big place wins |
| 2 link guests join (4 people) | Small place leads | Big place leads |
| One of those guests is not approved yet, or guests are out | Not ruled out | Not ruled out |
| A guest the organiser added by name makes it 4 | Small place leads | Big place leads |
| A member says Maybe (3 left) | Not ruled out | Not ruled out |
| Count set by hand to 3, then cleared (4 in) | Small place leads both times | Small leads, then big |
| Both places too small | Small place wins | Nothing locks; the organiser is asked to add a place |
| "Pick another" onto a too-small place after the lock | Allowed | Refused |
| "We decided in the chat" on a too-small place | Allowed | Allowed (the organiser's word, as before) |

**The shorter trip.**

- With 2 start points known, a tie goes to the shorter trip.
- With 0 or 1 known, or when one of the two people is out, the step is skipped and the fit score decides.
- More In, fewer Pass and more Maybe each still come before the trip.
- Simple mode still uses its own tie rule: the organiser's pick, then fit.

**The fit score** does not change with the head count. The count only decides whether a place is ruled out.

## Findings

1. **[major] A place is ruled out for size and nobody is told.** `apps/api/src/modules/pitches/routes.ts:110`.
   - The list of places warns "can't take a group of N", but N counts members only. On `main` the warning and the winner rule used the same number. Now they differ whenever there are guests or a count set by hand.
   - Tried: 2 members and 4 guests, and all 6 chose the small place. The list showed no size warning. When the vote closed, the page said "Nobody has picked yet, so the first option, P1, stands." In the open vote it said "Nobody voted". If the organiser picks the small place, the answer is "That place doesn't fit everyone's needs", which points at a person and not at the size.
   - Guests are the main way friends join, so this can happen on any plan where the place's size is known.
   - Fix: use `headCountOf(...).total` there for group-loop plans, with a test. I tried it on the merge and did not keep it: the list then says "can't take a group of 6". Older plans still decide on members only, so their warning should stay as it is.

2. **[minor, old, now easier to reach] False words when the chosen place is ruled out.** `packages/huddle-engine/src/v2/decide.ts` (`no_picks_default`, `no_votes`), and the refusal in `loop.ts`.
   - Before the lock the page says nobody picked or voted, when people did. It also keeps waiting "for the rest to vote" after all have voted. The line stored at the lock is right, but does not say the place was too small.
   - `main` does the same when members alone are too many.
   - Fix: say "P0 can't take 6" when size is the reason. Size is a fact about the place, so it can be said.

3. **[minor, old, now easier to reach] The decided page can call the winner second best.** `loop.ts`, `resultOf`.
   - The result is worked out again after the lock. Tried: the big place locks because the small one is too small, then the guests drop out. The server then gives the locked place as the runner-up. By the code, web shows "Second best" and the phone app "Runner-up" from it when no runner-up was stored, as here.
   - Fix: once a plan is decided, take the winner and runner-up from the stored result.

4. **[minor] A one-place plan can now be refused when it is made.** `apps/api/src/modules/plans/routes.ts:912`.
   - If the count set by hand is above the place's size, the plan is refused with "That place doesn't fit everyone's needs." On `main` it was made. The hand-over does not mention it. A repeat of an old plan carries its count over, so it can meet this too.
   - No app screen sets the count today. Fix: say it is the size, and add a test.

5. **[minor, old engine rule, live now] A three-way tie can depend on list order.** `packages/huddle-engine/src/v2/decide.ts`, `compareOpen`.
   - An event with no map point has no trip time. It is compared by fit while the other two are compared by trip. Tried in the engine with one such event and two places: three different winners, by list order alone. It needs an exact three-way tie, so it is rare.
   - Fix: use the trip step only when every tied place has a trip time.

6. **[minor, for Nilay] In a group of 2, the trip line hints at where the other person starts.** The builder noted this too.
   - The words are from `docs/product/04`, step 7. The older flow gives a travel time only in groups of 4 or more, for this reason.
   - Choice: keep the line, or in groups under 4 say only "A tie. Mama Rocks was a little better for the group."

## Good to know when landing

- **The shorter trip will not show up for users yet.** No web or phone screen sends a start point or start area to the server. Both apps keep start areas on the device. The rule is ready for when a screen does. The hand-over says it is now shown "in real use"; that is not so today.
- The hand-over lists `plans/list.ts` and `pitches/room.ts` as still using the member count. They read only the fit score, which the head count does not change, so nothing is wrong there. The suggestion files it lists can still offer a too-small place.
- `STATUS.md` conflicts with `main` at the top. It is the only conflict: keep both entries.
- The branch name breaks CLAUDE.md. Rename it when landing, as the hand-over says.

## Tests run

Local database stack, all 143 migrations. Separate test databases, on the merge unless it says otherwise. Run from 21:23 to 21:29, Nairobi time.

The one failure is `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". Alone on the merge: `Tests  1 failed | 32 passed (33)`. Alone on `main`: `Tests  1 failed | 32 passed (33)`. It is the evening problem already in `docs/OPEN-ITEMS.md`.

- Huddle engine: `Test Files  20 passed (20)`, `Tests  272 passed (272)`
- API plans, part 1: `Test Files  10 passed (10)`, `Tests  183 passed (183)`
- API plans, part 2: `Test Files  1 failed | 8 passed (9)`, `Tests  1 failed | 196 passed (197)`
- API plans, part 3: `Test Files  9 passed (9)`, `Tests  127 passed (127)`
- API guests: `Test Files  10 passed (10)`, `Tests  152 passed (152)`
- API scenarios and integration: `Test Files  17 passed (17)`, `Tests  170 passed | 9 expected fail (179)`
- The rest of the API suite, part 1: `Test Files  46 passed (46)`, `Tests  465 passed (465)`
- The rest of the API suite, part 2: `Test Files  45 passed (45)`, `Tests  598 passed (598)`

API modules, each with its own settings:

- whatsapp: `Test Files  10 passed (10)`, `Tests  82 passed (82)`
- whatsapp offline, with the real SQL: `Test Files  4 passed (4)`, `Tests  29 passed (29)`
- takes: `Test Files  11 passed (11)`, `Tests  143 passed (143)`
- ask: `Test Files  15 passed (15)`, `Tests  118 passed (118)`
- seen: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
- advisory: `Test Files  3 passed (3)`, `Tests  39 passed (39)`
- consents: `Test Files  1 passed (1)`, `Tests  31 passed (31)`
- editorial: `Test Files  1 passed (1)`, `Tests  6 passed (6)`
- freshness: `Test Files  2 passed (2)`, `Tests  20 passed (20)`

Type checks: API and huddle engine clean. Lint of the three code files the branch changes: clean.

The branch's two test files on `main`'s code: `Test Files  2 failed (2)`, `Tests  4 failed | 6 passed (10)`.

The cases above were throwaway checks. They are not in the repository.

## Not checked

- The web and phone screens in a browser or on a phone. What they show is read from their code and from the server's answers.
- Older plans that are not group-loop plans. They decide by another path, which this branch does not touch.
- How many real places have a known size.
