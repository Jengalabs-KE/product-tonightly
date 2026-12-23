# pxage-fix1: first fix after the pxage review

Status: finished
Model and effort: the model the brief set for this session, effort medium. No helpers were started.

Base: `origin/claude/bar-lock-signup-perms-1vzhmc` with the current `origin/main` merged in (no conflicts). The review is copied to `.review/pxage-r1.md`.

## What changed

- **The major (finding 1).** The private warning to the person who adds a place now says "it doesn't fit everyone's needs" for every reason that comes from a person: age, budget, diet, allergy, "not tonight" and area. It is said once, however many such reasons there are. Facts about the place (closed, too small) are still said as they are. Only the person's own missing 18 or older answer is named, and only to them.
- **The order of the reasons.** Before, the place of the general phrase next to "can't take a group of N" differed by kind of limit, so the order could hint at which it was. Facts now come first and the general phrase last. The same was true of the flags the whole group sees (`flagsOf`), so that is fixed too.
- The list of personal limits is now in one place (`isPersonal` in huddle-engine), used by the warning, the flags and the "nothing fits" line.
- **Minor 2.** The card on web and phone now says "Your account doesn't say you're 18 or older. Until it does, ...". "Not now" is kept on the device, per account, for 30 days. On the phone it is removed at sign-out.
- **Minor 3.** The message about the person's own missing answer now points to Me only.
- **Minor 5.** New API tests: changing the place after the lock, and a plan with one fixed place, each for the person concerned and for someone else.

The rule "the pitcher's private warning keeps the detail" is gone, as the review proposed. The comments, the huddle-engine README example and the check in `no-leak.test.ts` follow the new rule.

## Tests run

Only the changed files and those beside them. The full suite was not run.

- huddle-engine, all: `Test Files  20 passed (20)`, `Tests  250 passed (250)`
- The new warning tests against the old code: `Tests  12 failed | 13 passed (25)`, so they catch the fault.
- API, 8 files (age, no-leak, limits, group limits, candidates, engine paths, phone plan, guest pitch), on a local database built from the migrations: `Test Files  8 passed (8)`, `Tests  71 passed (71)`
- Web, the two age files: `Test Files  2 passed (2)`, `Tests  13 passed (13)`
- Phone, the age card and the session: `Test Files  2 passed (2)`, `Tests  27 passed (27)`
- Type check: api, web, mobile and huddle-engine, no errors. Lint on the changed files: no errors.
- `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.`

## Done when

- Started from the named branch, with main merged: yes.
- Review read and copied: yes.
- Major fixed, with a test: yes. Every personal reason about someone else is word for word the same, alone and next to a fact about the place. An API test compares the age warning with a budget warning.
- Minors 2, 3 and 5: done.
- Plan page within 300 KB: yes, 299.9 KB, unchanged.

## Known limits

- The person who adds a place no longer learns what kind of need it misses (for example "no vegetarian options"). That is the cost of the fix.
- Flags already saved on older pitches keep their old order. New pitches use the new one.
- On the web, the "Not now" note (a time, under the account's ID) stays in the browser after sign-out, as the terms note does.
- The new card words were tested but not looked at by eye.
- `STATUS.md` was not changed; the orchestrator lands the work.

## What is left

- A second review round.
- Minor 4: move one more part of the plan page to load on demand, as its own task.
