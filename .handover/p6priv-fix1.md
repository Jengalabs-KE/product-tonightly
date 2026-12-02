Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Major 2 fixed in code: the data download leaves out staff-decision sections and shows counts. Major 1 fixed by the reviewer's fallback: copy and README now say what really happens, because the real fix is in auth files I may not touch.
Files changed: apps/api/src/modules/privacy/routes.ts, apps/api/src/modules/privacy/README.md, apps/web/app/(consumer)/me/privacy/_parts/DataRights.tsx, apps/api/test/contract/privacy.test.ts, .handover/p6priv-fix1.md

| Finding | Change | Test |
| --- | --- | --- |
| 1 major (cancel after the first minutes) | Auth (sign-in/refresh) is outside my files. Copy now says: undo on this screen for a few minutes, after that write to support. README and `UNDO_MINUTES` comment say the real window (about 15 min, also covers finding 3). README "Needs the auth owner" now says it blocks the 7-day promise and what to restore. | Quote: DataRights.tsx "This stays open only for a few minutes; after that, write to support to keep it." Existing test already expects the sign-in 404. |
| 2 major (staff export) | `STAFF_DECISION_SECTIONS` + `withoutStaffDecisions` in routes.ts drop those sections before the zip is built (and before other-person ID scan); counts go under `staff_decisions`. | New test "leaves out cases a staff member decided" (decided report + takedown; reporter note, takedown text and reporter ID must be absent). |
| 3 minor | Covered by the comment/README change on the same lines. | n/a |
| 4-6 | Not touched (minor/low; 4 is a different file area and needs SessionProvider; 5 is the integrator's). | n/a |

Tests run and result:
- pnpm install --frozen-lockfile: ran.
- `pnpm --filter @tonightly/api typecheck`: fails on missing workspace packages (@tonightly/huddle-engine, geo) in this cloud container (packages not built); no errors in privacy files (grepped).
- `pnpm --filter @tonightly/web typecheck`: same cause (@tonightly/ui-web not built).
- `vitest run test/contract/privacy.test.ts`: could NOT run: no Docker daemon in this container, the test harness needs it ("Test Files no tests, 1 error" at global setup).
So the new test has not been run. Red/green is NOT shown.

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: major 2 has a new test (unrun, see above); major 1 has the quoted copy line (fallback allowed by the review).
- No file outside the list changed: all five files above are in the allowed list (check with git diff --stat).
- Hand-over says finished and is pushed: yes.

Known limits: The new test and typecheck were not run here (no Docker, unbuilt workspace packages). Run `pnpm --filter @tonightly/api exec vitest run test/contract/privacy.test.ts` on the server. Finding 1 is not truly fixed: after about 15 minutes a person cannot cancel from the app; the auth owner must let sign-in and refresh load a pending-deletion account, then restore the 7-day copy. The staff list is the one in `private.user_columns()` (B08); a new staff column added there must be added to `STAFF_DECISION_SECTIONS`.
What is left or risky: auth change (finding 1), SessionProvider getToken (4), vitest include and app.ts lines (5), Takes count label (6).

## Founder said
nothing
