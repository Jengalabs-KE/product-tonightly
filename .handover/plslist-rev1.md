# Hand-over: plslist, review round 1

Status: finished
Model and effort: opus, high
Branch: claude/plslist-rev1-a1-80gc2o (from origin/oracle/plslist at ccb3669)
Started: 3 December 2026, 21:48 UTC

What I did: reviewed `oracle/plslist` against `main` (8506107) to the review brief. Report: `.review/plslist-r1.md`.

Result: 13 findings, 0 blockers, 4 majors. Verdict: fix needed. Tests: pass.
- Majors: (1) the what's new text promises in-app feedback the app does not have; (2) the reviewer notes say Tilly asks consent before sending, and that the app says Tilly is an AI, and neither is true; (3) the test never checks `apple.promo`, `google.short` or `review.notes` for claims (shown on a scratch edit, restored); (4) checklist row 4 (accept terms before posting) is really `not ready` and missing from "Before submission".
- Minors and lows: plan chat cannot be reported, the old name is still in the sign-in SMS, "people who went", the shared-location age answer, F14 photo status, a test file cited as screen proof, loose topic substrings in the test, Tilly's web search, and the builder's model.

Checks run: `pnpm install --frozen-lockfile` (packages installed; exits 1 on the known ignored-build-scripts notice), the targeted vitest run (51 passed), and lint and typecheck for `@tonightly/tests` (both clean). I did not run the full suite or any GitHub Actions.

Files changed: `.review/plslist-r1.md` (new), `.handover/plslist-rev1.md` (new). No fixes made (report only).

## Founder said

(nothing)
