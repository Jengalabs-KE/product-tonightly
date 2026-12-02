# Hand-over: p12life-rev1 (review round 1)

Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), high
Branch: claude/p12life-rev1-a1-4f1q6p (cloud; pushed)
Reviewed: `oracle/p12life` at fab99fb against `main` at 9f031980b (`git diff main...oracle/p12life`, 10 files), read together with
huddle engine v2 from `oracle/p9huddle` and the G2 migrations from `oracle/p11schema`.

## Result

Report: `.review/p12life-r1.md`. Round 1, 11 findings: 0 blockers, 2 majors, 8 minors, 1 low. Verdict: fix needed.

- Major 1: the K2 lock never happens in normal use. The `plan_lock_confirm` timer is written, but the worker's
  `TIMER_JOBS` does not fire it, so after the K1 prompt a silent organiser's Plan stays open. The K2 test passes only because it
  moves the cutoff 20 minutes into the past.
- Major 2: round 1 was not fully earned. The full API suite ran before the last two fixes; after them only 2 files ran, and
  lint ran only on the changed folders with no output pasted.
- Minors: why-line wording after a lock, the B09 re-open still reachable on group-loop Plans (a 500 on shape D), Simple mode
  with 1 option, shapes B and C locking without a time, "Just pick" not asking first, "Suggest another" with no setting, the
  full-list rule and K3, and missing tests (head count, co-organiser, preview). Low: preset and mode can clash.

Done-when check: each part has a test, and the tests read right. Opening the vote turns picks into In votes, nobody counted
twice: yes. Everyone passing gives no winner: yes. A vote after lock is refused: yes. "Each lifecycle route has a contract
test" misses the head count, co-organiser and preview paths (finding 10).

Build brief Rule lines: the build brief lives outside this repo (agency-plan) and could not be read from this cloud session.
I checked against the review brief's Done when, `CLAUDE.md` and `plan/12` instead. `CLAUDE.md`: no secrets, no personal data
(made-up names), no hard-coded paths, no `main` changes, no workflow changes, commits by jenga-cloud with no AI credit.

## Checks that ran (cloud, integration copy: p12life + G2 migrations + huddle engine v2, nothing committed)

- API `tsc --noEmit`: pass (after building the workspace packages).
- Typecheck of everything that depends on contracts (`pnpm --filter '...@tonightly/contracts' typecheck`): pass. turbo
  itself would not start in this sandbox ("Exec format error").
- eslint on the changed folders, the new test file and `packages/contracts/src/plans.ts`: no findings.
- huddle-engine tests: Test Files 14 passed (14), Tests 174 passed (174).
- **Not run: the full API vitest suite and `plans-lifecycle.test.ts`.** There is no Docker here. On a plain Postgres 16 the
  migrations stop at `20261201120100_b25_02_search.sql`, which needs pgvector 0.8 (`hnsw.iterative_scan`). Installing a newer
  pgvector was refused by the session's permission check, and I did not work around it. So the report says `Tests: fail` with
  that reason. Run the API suite on jenga-cloud (Docker), through the heavy gate.
- Side effects in this throwaway container only: apt installed postgis and pgvector 0.6 for the attempt. The test database
  folder and the worktree were removed.

## Next

The builder fixes majors 1 and 2 (and the minors it chooses), then round 2. Minors left after a round with no majors go to
OPEN-ITEMS.md.

## Founder said

(nothing)
