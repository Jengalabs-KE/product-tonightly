# PXRULES-FIX1 hand-over

Status: finished

Ran as: the model the brief names, effort medium. (No model name here: the brief and CLAUDE.md rule 8 forbid naming a vendor or tool.)
Branch: `claude/pxrules-fix1-9qilyj`, the one this session was given. It holds `claude/scorecard-guest-count-b466gg` at `bd30f3ca1`, merged with `origin/main` at `6a3333550`. `STATUS.md` was the only conflict; both entries are kept. The branch name does not follow CLAUDE.md, so rename it when landing.

## Founder said

Nothing typed in this session.

## What changed

Findings are numbered as in `.review/pxrules-chk.md`.

1. **Major, fixed: the group is told when a place is too small.** The list of places now warns with the plan's one head count (guests and a count set by hand included): "can't take a group of 6". Older plans still count members only, because they decide that way. File: `apps/api/src/modules/pitches/routes.ts`.
2. **Minor, fixed in part: no more "Nobody voted" when people did.** When the votes are on a place that is too small, the result says "P1 can't take a group of 6. No votes for a place still in the running, so ...". The same line is stored at the lock. The organiser who picks that place is told "That place can't take a group of 6, so it can't be picked." Only size is said; a place out for someone's private need is never named. File: `plans/loop.ts`. Not changed: see "Known limits".
3. **Minor, fixed: a decided plan keeps its result.** The winner, reason and runner-up in the plan view come from the stored result, so the winner can no longer show as "second best" when guests drop out. File: `plans/loop.ts`.
4. **Minor, fixed: a one-place plan refused for size says so.** "That place can't take a group of 6." Files: `plans/routes.ts`, `plans/loop.ts`.
5. **Minor, fixed: a tie no longer depends on the list order.** The shorter-trip step is used only when every place in the tie has a trip time; otherwise the fit score decides. **This is the one change to how a winner is picked.** It touches only a tie of three or more where some place has no map point. Files: `packages/huddle-engine/src/v2/decide.ts`, and row 5 of the table in `docs/product/04-group-decision.md`.
6. **Minor, left for Nilay.** See "What is left".

Tests added: 9 in `apps/api/test/contract/plans-group-size.test.ts`, 1 in `packages/huddle-engine/test/v2/open.test.ts`. No contract, database step, web or phone code changed.

## Failing first

- The API file, before the fix: `Test Files  1 failed (1)`, `Tests  7 failed | 7 passed (14)`. The other 2 new tests guard what must not change, so they passed before too.
- The engine file, before the fix: `Test Files  1 failed (1)`, `Tests  1 failed | 24 passed (25)`.

## Tests run, with the fix

Local database stack, every migration, a separate database per run.

- Huddle engine: `Test Files  20 passed (20)`, `Tests  273 passed (273)`
- API plans, part 1: `Test Files  14 passed (14)`, `Tests  237 passed (237)`
- API plans, part 2: `Test Files  1 failed | 13 passed (14)`, `Tests  1 failed | 278 passed (279)`. See "The one failure".
- API guests, with the plan and pitch files beside the change: `Test Files  29 passed (29)`, `Tests  350 passed (350)`
- API scenarios, integration and privacy: `Test Files  18 passed (18)`, `Tests  175 passed | 9 expected fail (184)`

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

Type checks: API and huddle engine clean. Lint of the changed code files: clean.

Not run: the rest of the API suite (the brief says so), and web and phone tests (no web or phone code changed).

### The one failure

`plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". With `main`'s own API and engine code put back it fails the same way: `Tests  1 failed | 32 passed (33)`. It is the evening problem in `docs/OPEN-ITEMS.md`. Run the file again in the daytime when landing.

## Done when, line by line

- Current `origin/main` merged in: **done**.
- The one major fixed, with a test: **done**.
- The minors, if small: **3, 4 and 5 done, 2 done in part, 6 left for Nilay**.
- No other rule changed: **done**, apart from the tie fix the check asked for (5).
- Huddle engine, API plans, guests, scenarios, all API modules, type checks: **run**; all pass but the one failure above.
- Web and phone tests: **not needed**, nothing there changed.
- This hand-over: **done**.

## Known limits

- **The plan can still say it is waiting for votes after all have voted.** If everyone voted only for the too-small place, the vote stays open until the cutoff so they can choose again. Changing that is a rule change, so it was left. The list now tells them why.
- When every place is ruled out, the line still says "Nothing on the list works for everyone". The warnings on the list give the size.
- Suggestions (`tilly-pick.ts`, `candidates.ts`, `ask/suggest.ts`) still count members only, so a too-small place can still be suggested. It now carries the warning on the list.
- The shorter trip will not show up for users yet: no web or phone screen sends a start point. The sentence in `.handover/pxrules.md` that it is "in real use" is wrong.
- The new words were checked through the server, not on a web or phone screen.

## What is left

- A check of this work, then landing.
- **For Nilay (finding 6):** in a group of 2, "the shorter trip for whoever travels furthest" hints at where the other person starts. Keep the line, or in groups under 4 say only "A tie. Mama Rocks was a little better for the group."
