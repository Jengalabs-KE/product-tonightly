# Hand-over: pstore rev1 (merge review of store readiness)

Status: finished
Model: opus, effort: high
Branch: claude/pstore-rev1-a1-wmd65u

## What was reviewed

`origin/mac/tonightly-store-readiness` at 6a9d6352: 16 commits since main cee1baed, no merge commits, 52 files. It was checked against `docs/store/STORE-READINESS.md` (every rule marked "Done (this branch)") and the brief's list of things to look for: the reviewer sign-in, the C-AI gate, the block routes, the consent migration, the overlap with `oracle/plsblock`, the public pages and legal texts, and the repo rules. Main is at 9c124f40, and the branch still merges cleanly onto it.

Report: `.review/pstore-r1.md`. Verdict **fix needed**: 5 findings, 0 blockers, 2 majors, 2 minors, 1 low.
- Major 1: `ai_assistant` was added to the analytics tracking plan with no migration. The plan test fails, and the warehouse refuses every C-AI consent event.
- Major 2: a block on this branch leaves the blocked person's comments and plan chat visible, and leaves them in the blocker's plans and Crews. The app and STORE-READINESS promise otherwise.
- Landing order: `oracle/plsblock` first. This branch then drops its block routes, contracts, test and app switches (the list is in the report). Merged as they are, the API mounts PUT/DELETE `/users/:userId/block` and GET `/me/blocks` twice. This was shown with a scratch merge and the route-table test.

## Tests

Tests: fail. The analytics plan test fails because of finding 1. Every other test that ran passed.
- packages/analytics plan.test.ts: 13 passed, 1 failed
- apps/api coverage + route-table: 13 passed; store-review config tests: 3 passed
- apps/mobile ask, ai-gate and me tests: 149 passed (6 files)
- apps/site app-privacy: 8 passed
- packages/contracts: 26 passed
- Typecheck of api, contracts and mobile: passed
- Left out, because no database was available here: 3 API test files (store-review API tests, staging-seed-signin, people). Their command is under "Database tests owed (server gate)" in the report.

Scratch worktree `/tmp/pstore-src` (detached, never pushed) was used for the runs.

## Founder said

nothing
