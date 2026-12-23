# PXRULES-CHK2 hand-over

Status: finished

Ran as: the model the brief names, effort high as briefed. (No model name here: the brief and CLAUDE.md rule 8 forbid naming a vendor or tool.)
Branch: `claude/pxrules-chk2-review-yd4ssp`, the one this session was given. Its name does not follow CLAUDE.md, so rename it when landing.

## Founder said

Nothing typed in this session.

## Result

0 blockers, 0 majors, 5 minors. **`claude/pxrules-fix1-9qilyj` at `59621b681` is ready to land.** The full report is `.review/pxrules-chk2.md`.

The major is closed: the list, the result, the lock line and the refusal all say the place can't take the group. One rule changed, the tie fix the last check asked for.

## What changed

Only two files, both new: `.review/pxrules-chk2.md` and this one. No code. `STATUS.md` was left alone. The merge was local and was not pushed.

## Tests run

Merged with `origin/main` at `f58ce8595618f53070db215cbc946f4d01a6e902`.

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

## Done when, line by line

- Fix merged locally with `origin/main`, merge not pushed: **done**. One conflict, in `STATUS.md`.
- The major is closed: **yes**.
- The fix broke nothing: **yes**, by every test run and the cases tried.
- No other rule changed: **yes**, apart from the tie fix (finding 5 of the last check).
- Huddle engine, API plans, guest and scenario tests, all API module tests, type checks: **run**. All pass but the one old failure above. The fix changes no other package.
- The sha of `main`: **said**, above and in the report.
- Report only, with the counts and the "Tests:" line at the top: **done**.

## Known limits

- The web and phone screens were not opened. What they show is read from their code and the server's answers.
- The cases tried by hand ran on the merge with `main` at `f8a1fbb11`. `main` moved after that. Every test was run on the newer one, and it changes none of the code files the fix changes.

## What is left

- Land the fix. Keep both entries in `STATUS.md`, and run `plans-late-close.test.ts` once in the daytime.
- Nilay's choice: the trip line in a group of 2 (finding 5).
- Findings 1 to 4 can be their own small jobs. The guest page (finding 1) matters most.
