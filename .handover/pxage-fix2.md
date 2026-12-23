# pxage-fix2: second fix after the pxage review

Status: finished
Model and effort: the model the brief set for this session, effort medium. No helpers were started.

Base: `origin/claude/pxage-fix1-fbidj2` with the current `origin/main` merged in. The round 2 check is copied to `.review/pxage-c2.md`.

## What changed

- **The major (finding 1) and minor 2, with one rule** (`packages/huddle-engine/src/pitches.ts`). In the private warning to the person who adds a place:
  - a personal limit is named to them when they are one of the people it is about;
  - "it doesn't fit everyone's needs" is added, once and last, whenever anyone else is one of them too. Age is treated like every other limit.
  So another person's missing 18 or older answer reads exactly like any other limit of theirs, before and after the suggester gives their own answer.
- **Words for a person's own limits** (`ownLimitText` in `filters.ts`): "it's over your budget", "it has no vegetarian options for you", "it's not safe for your peanut allergy", "you said no loud tonight", "it's in an area you can't travel to". The age words are unchanged.
- **Order.** The suggester's own limits are sorted by their words. Without this, naming them would have let their order depend on who else has the same limit. There is a test for it.
- **The merge.** Three phone files conflicted. Both sides are kept, as the review says. In `Code.tsx` the early return for an account waiting to be deleted comes first, then the age save.
- The engine README and one comment in the API follow the new rule.

## Minor 3: not done

It is not small. The card would need a new answer from the API ("your own missing answer rules out a place on this plan"), added to the shared contract and passed through two web pages and the phone. One of those is the plan page, last measured at 299.9 KB of 300.0 KB. It should be its own task, after the plan page is made lighter (minor 5).

## Tests run

Only the changed files and those beside them. The full suite was not run.

- huddle-engine, all: `Test Files  20 passed (20)`, `Tests  269 passed (269)`
- The new warning tests against the old rule: `Tests  13 failed | 31 passed (44)`, so they catch the fault.
- API, 8 files on throwaway local databases built from the migrations:
  - age, no-leak, limits, candidates: `Test Files  4 passed (4)`, `Tests  21 passed (21)`
  - group limits, engine paths, phone plan, guest pitch: `Test Files  4 passed (4)`, `Tests  52 passed (52)`
- Phone, onboarding, shell and the age card (the merged files), in two parts:
  - `Test Files  14 passed (14)`, `Tests  186 passed (186)`
  - `Test Files  13 passed (13)`, `Tests  159 passed (159)`
- Type check: huddle-engine, api and mobile, no errors. Lint on the changed files: no errors.

Not run: web tests and the page size check. This fix changes no web file.

## Done when

- Started from the named branch, with main merged and the three conflicts settled: yes.
- Round 2 check read and copied: yes.
- Major and minor 2 fixed with one rule: yes.
- Tests for both, with and without the suggester's own answer missing: yes, in the engine for all six kinds of limit, and through the API for age against budget.
- Minor 3 if small: no, see above.

## Known limits

- In a very small group, people can still guess from which places are refused. The product rule accepts this.
- Suggestions saved before the first fix keep the old order of their group flags (minor 4 of the check).
- The merge with main may have changed the plan page's size. It was not measured here.

## What is left

- A check of this fix.
- Minor 3 and minor 5 as their own tasks, minor 5 first. Minor 4 if wanted.
- `STATUS.md` was not changed; the orchestrator lands the work.
