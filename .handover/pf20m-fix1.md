# pf20m-fix1

Status: finished
Model and effort: sonnet, medium (as the brief sets).
Built on: origin/claude/pf20m-product-tonightly-juig92. `main` was not merged. Lands after pf20.
Branch: claude/pf20m-fix1-bv3x4v

## What changed
- Major 1: Activity keeps "How was it?" after its delivery expiry (`services/notify/src/api.ts`). Other expired messages still leave.
- Major 2: removed the unused `MONTHS` (contracts `data-rules.ts`) and `formatKes` (agents `suggest/agent.ts`) imports.
- Minor 3, words only: "Ideas for this weekend with {{1}}" in `catalogue.ts` and `TEMPLATES.md`.
  - `meta/templates.json` changed too: it is generated from the catalogue and `template-pack.test.ts` requires them to match. Rebuilt with `scripts/template-pack.ts`.
  - The expected words in `weekend-ideas.test.ts` were updated.
- The first review is copied to `.review/pf20m-r1.md`.

## Tests run (only the changed files and those beside them)
The new assertion in `dry-run-api.test.ts`, before the fix:
    Tests  1 failed | 10 passed (11)
After the fix, on a local test database with all migrations:
- notify `dry-run-api` (database): `Tests  11 passed (11)`
- notify `contract` (database): `Tests  3 passed (3)`
- whatsapp `weekend-ideas`, `template-pack`, `templates`: `Tests  34 passed (34)`
- contracts, files matching `data`: `Tests  53 passed (53)`
- agents `suggest-explore`: `Tests  20 passed (20)`
- agents `screen-claims`, both files: `Tests  27 passed (27)`
- Lint (`eslint .`) in notify, agents, whatsapp, contracts: clean.
- Type check (`tsc --noEmit`) in the same four: clean.

## Done when
- "How was it?" stays in Activity, with a test that failed first: done.
- Lint passes in contracts and agents: done.
- Minor 3, words only: done, plus the generated JSON and the one test line above.
- Review copied into the branch: done.
- Lint run as well as tests: done.

## Known limits
- The full suite was not run (brief). The merge session tests the merged result.
- A "How was it?" now stays in Activity with no time limit, as it did before this branch.
- WhatsApp words must still go to Meta for approval as written here; nothing was submitted.
- To start the local database, `scripts/db-start.sh` needed its Docker network made by hand first: its "missing" check did not work with this Docker version. The script was not changed.

## Left
- Minors 4 to 9 of the review are not done (not in this brief).
- pf20 must land first; its own open findings were not checked here.
