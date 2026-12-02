Status: blocked
Model and effort I ran as: sonnet, medium
What I did: Read .review/pguest-r2.md (0 blockers, 1 major, 1 minor, 1 low). The only major cannot be fixed in the files this part may touch. I changed no code.
Files changed: .handover/pguest-fix2.md only

| Finding | Change | Test |
|---|---|---|
| Major 1: guest-token API routes (`/guest/plans/*`) do not exist | None. Checked: `grep -rl "guest/plans"` over *.ts/*.tsx finds only `_lib/guest/contract.ts` and `_lib/guest/backend.ts` (the page's own proposal and client). No route in `apps/api` or `packages/contracts`. | n/a |
| Minor 2 (contract rule for "out" and picks) | Not touched: a minor, and no line of it is changed by a major fix. | n/a |
| Low 3 (e2e test ends too weakly) | Not touched, same reason. | n/a |

Tests run and result: none run (no code changed).
Self-check against the brief:
- "Each blocker and major has a fix and a test or quote": NOT met for major 1. The reviewer says it cannot be fixed inside `apps/web/app/(guest)/`; the fix is to build the five routes in `packages/contracts` and `apps/api` (G3), then a short follow-up part runs the page and its Playwright suite against the real API. I did not write them: outside my file list and the brief says do not guess.
- "No file outside the list changed": true; `git diff --stat` shows only this hand-over.
- "Hand-over says finished and is pushed": it says blocked, pushed.
Known limits: pguest stays "built on the mock", not done. In production every `/p/<code>` link falls back to the old phone-and-code page.
What is left or risky: Orchestrator or Nilay must decide to run G3 (routes, contract in `packages/contracts` first). Optional small follow-up in this folder: add to the contract comment "answer out clears the guest's pick and their votes stop counting", make the e2e test also expect `you-are-in` and, after "Done", the button "Your pick: Saffron Yard".
Blocked on: API routes `/guest/plans/:linkCode` (GET, join, vote, answer, name). Looked in: apps/api, packages/contracts, whole repo grep.

## Founder said
nothing
