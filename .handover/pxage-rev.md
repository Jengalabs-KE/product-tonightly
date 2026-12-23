# pxage-rev hand-over

Status: finished
Model and effort: the model the brief set for this session, effort high. No helpers were started.

## What changed

- Added `.review/pxage-r1.md`: first review of `claude/bar-lock-signup-perms-1vzhmc` at `75e2cb6d2`, merged locally with `main` at `06399e11c`. The merge was not pushed.
- No product code changed.

## Result

Blockers: 0. Majors: 1. Minors: 4. Tests: pass. Verdict: fix needed.

The major: on older plans, the private warning to the person who adds a place uses words that only the age rule produces, so it can still give away someone else's age answer.

## Tests run

- huddle-engine: `Tests  236 passed (236)`
- web, all: `Tests  2059 passed (2059)`
- phone, onboarding, plan, settings and me: `Tests  402 passed | 2 skipped (404)`
- API, six groups on a local database: `Tests  63 passed (63)`, `Tests  102 passed (102)`, `Tests  121 passed (121)`, `Tests  43 passed (43)`, `Tests  83 passed | 10 expected fail (93)`, `Tests  105 passed (105)`
- Type check and lint on changed files: clean for api, web, mobile and huddle-engine
- `First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.9 KB.`

## Done when

- Branch merged locally with main and not pushed: yes.
- Declaration saved only for someone who ticked, web and phone: checked, met.
- Two who declared can lock a bar; one who did not still blocks it: checked, met.
- Nobody learns another person's age answer: checked, not fully met (the major).
- People who signed up earlier are asked and nothing is set for them: checked, met.
- Diff tests, type check and first-screen check run: yes, all pass.
- Report in `.review/pxage-r1.md` with counts and "Tests:" at the top: yes.

## Known limits

- The rest of the API and phone suites were not run. Nothing was looked at on a real phone or in one full run from sign-up to lock.
- This session's branch name was given to it and breaks the repository's branch-name rule (decision 146). The orchestrator may want to rename it when landing.

## What is left

- Fix the major, then a second review round. The four minors can go with it or later.
- Nilay to decide on the older rules the builder lists as "Existing rules, not changed".
