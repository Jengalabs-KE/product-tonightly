# Hand-over: plself, part chkz (targeted check 3)

Status: finished
Model and effort: Opus 5.5, effort high

What I did: one targeted check of the final fix `fixz` against check 2's open major. Report: `.review/plself-c3.md`.

Verdict: Fixed 1, Still open 0. Tests: pass.
- The major (no full test run pasted) is fixed on the evidence, but only on `claude/plself-fixz-a1-eejjfm` (head df0793b8b). `.handover/plself-fixz.md` pastes the full API suite (21 files, 235/235), typecheck and lint at exit 0, and g4 SQL at 42 tests PASS, on commit 3e850b2 with the G2 files from main 7cf1cff0.
- I checked that tree. 3e850b2 is eef1238 plus the hand-over only. `origin/oracle/plself` is still at eef1238. Since check 2's tree (37a3e44), only review and hand-over files have changed. So the run holds for the current `oracle/plself` head.
- The three G2 files and the dropped policy do not weaken the run. G2 comes from main and is untracked. The policy was dropped only in the scratch `postgres`, and the b09 migration made it again in the tested databases.

Files changed: `.review/plself-c3.md` (new) and `.handover/plself-chkz.md` (new). Nothing else.

Tests I ran (each under `timeout 900`), on eef1238 plus main's three G2 migrations placed untracked:
- `pnpm install --frozen-lockfile` (ended in ERR_PNPM_IGNORED_BUILDS, as expected); built `@tonightly/geo` and `@tonightly/huddle-engine`; started dockerd; `pnpm exec supabase db start` (47 migrations, no error).
- vitest `bookings-self.test.ts` and `approvals-standing.test.ts` with `TEST_DB_FROM_TEMPLATE=1`: 2 files, 37/37 passed.
- g4 SQL test: Tests=42, Result: PASS.
- API typecheck and lint: both exit 0.
- Clean-up: G2 files deleted, stack stopped with `--no-backup`, `git status --short` clean.

For the orchestrator:
- To close the major on `oracle/plself` itself, collect `.handover/plself-fixz.md` from `claude/plself-fixz-a1-eejjfm` (copy the file; do not merge), or take this report as the record.
- Minor: `apps/api/scripts/test-db.sh` fails when `postgres` already holds the migrations (the `plan_topic_members_listen` policy is carried in the realtime dump). This is tooling only. It goes to OPEN-ITEMS.md.
- Minor: the branch is 43 behind main. A run after the merge on main is still needed.
- Low: this cloud container sets a stray `TEST_DATABASE_URL` (port 5432, another project's database). Set it to `postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test` before you run the API tests, or every sign-in returns 500.

## Founder said

nothing
