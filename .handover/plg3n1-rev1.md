# Hand-over: plg3n1 review, round 1

Status: finished
Model: opus, effort: high

## What I did

I reviewed `git diff ad6fffae...1ea544da` (oracle/plg3n1 against main). I judged it against plg3n1's section of `plan/G3-PARTS.md` on `oracle/g3split`, `plan/12` 1.7 and the builder's hand-over. The report is `.review/plg3n1-r1.md`.

Result: 11 findings: 0 blockers, 6 majors, 4 minors, 1 low. Verdict: fix needed.

The majors:
1. Three type ids differ from the fixed table.
2. Five of the table's ids are missing.
3. There is no shared list in `packages/contracts/src/notify.ts`.
4. The lifecycle test was not written, and the database test was never run.
5. The table's in-app types still push.
6. Four new types can be routed to WhatsApp, where the worker has no template, so those rows end `failed`.

The table was written after the build commit, so findings 1 to 3 are not the builder's oversight. They still need fixing before other G3 parts write those ids.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: ok.
- The five unit test files from the diff: "Test Files  5 passed (5)", "Tests  143 passed (143)".
- `pnpm --filter @tonightly/notify typecheck`: pass.
- Not run: `services/notify/test/db/plan-cap.test.ts` and `apps/api/test/contract/plans-lifecycle.test.ts`. This box has no Docker daemon and no Supabase stack. I read the database test closely instead.

No fixes made (report only). Nothing outside `.review/plg3n1-r1.md` and this file was changed.

## Founder said

Nilay typed nothing in this session.
