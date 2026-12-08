# ps16 review, round 1: hand-over

Status: finished
Model: opus, effort: high

Reviewed `origin/oracle/ps16` at `53ff6fb32417b55184970cfde361d5e2422a8b45` against `cee1baed` and the build brief (plan/19 row 1.6). Report: `.review/ps16-r1.md`.

Round 1 was earned: the brief's "Done when" has a test per line, the builder pasted test, typecheck and lint output, and its self-check and known limits are in `.handover/ps16-build.md`.

Result: 8 findings, all minor. No blocker, no major. Verdict: minors only. Tests: pass.

- The staging gate holds: `/view-as` and `/view-as/guest/<code>` are 404 unless `TONIGHTLY_ENV` is exactly `staging`, read on the server per request, never static. No open redirect or header injection through the guest route.
- Minors: no "Viewing as" strip on the guest pages; the `--db` guard is a substring test (`prod_latest` passes, shown by running the script); "expired" is set by SQL that copies `expirePlan` rather than only moving time; booking and booked (and draft) cannot be made on today's staging, as named; the page's held organiser token is not dropped on a 401; the guest route changes a cookie on a cross-site GET; demo plans that move on pile up and can fall off the 100-plan list; the `--api`/`--db` match is checked only after three plans are made.

What ran:
- `pnpm install --frozen-lockfile`, then built `ui-web`, `fixtures`, `geo` and `payments` (a fresh checkout has no `dist`).
- Web `viewas.test.ts` and `view-as.test.tsx`: 35 passed. Web typecheck: pass.
- The script's guard by hand: `--db postgres` refused; `--db prod_latest` accepted.
- Not run: api `test/demo-plans.test.ts` (no Docker daemon here, so no Supabase database); lint; full suites; anything against staging.

Files written: `.review/ps16-r1.md`, `.handover/ps16-rev1.md` only. No code changed.

## Founder said

Nothing this session.
