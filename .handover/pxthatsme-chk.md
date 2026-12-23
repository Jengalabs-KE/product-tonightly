# PXTHATSME check: a guest who joins can open the plan

Status: finished

Ran as: the model and effort the brief set (effort: high).

Result: no blockers, no majors, two minors. Ready to land. Report: `.review/pxthatsme-r1.md`.

## What changed

- `.review/pxthatsme-r1.md`: the report.
- This hand-over. No code. The merge was local and was not pushed. `STATUS.md` was left alone, because the brief said report only.

## Tests run

On `6a83e2b2a` merged with `origin/main` at `6db548251`:

- plans: `Tests  231 passed (231)` and `Tests  9 failed | 293 passed (302)`. The nine fail the same on `main`, and only in the evening.
- guests: `Tests  152 passed (152)`; auth: `Tests  122 passed (122)`
- whatsapp: `Tests  82 passed (82)`, twice. On `main`: `Tests  1 failed | 81 passed (82)`, twice, a different test each time
- whatsapp offline: `Tests  29 passed (29)`; ask: `Tests  118 passed (118)`; takes: `Tests  143 passed (143)`; seen: `Tests  20 passed (20)`
- advisory: `Tests  39 passed (39)`; consents: `Tests  31 passed (31)`; editorial: `Tests  6 passed (6)`; freshness: `Tests  20 passed (20)`
- contracts: `Tests  357 passed (357)`
- Type checks: API, contracts, web and phone clean.

## Done when

- Branch merged locally with `origin/main`, merge not pushed: yes.
- The plan opens on web, voting open and decided: yes, in a real browser.
- The plan opens on the phone, voting open and decided: yes, in the app's own screens on the real API; not on a real phone.
- Votes already moved: yes. Moved on main's server, opened on the merged one.
- API plans, guest and auth tests, all API module tests, contracts tests, type checks: run. All pass but the nine.
- The sha of main and what fails there: `6db548251`, listed in the report.
- No steps to abuse anything: none in the report.
- Report with counts and the tests line at the top: yes.

## Known limits

- Not tried on a real phone or on the live server.
- The rest of the API suite and the full web and phone suites were not run.

## What is left

- Landing: `STATUS.md` conflicts with `main`; keep both sides. Then the API needs a deploy.
- A small job of its own: `plans-late-close.test.ts` should not depend on the time of day.
