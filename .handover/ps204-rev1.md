# ps204 rev1 hand-over

Status: finished
Part: ps204, review round 1, attempt 1
Model: opus, effort: high
Branch: claude/ps204-rev1-a1-tadx4i (from origin/oracle/ps204 at efeb74b9)

## Result

Report: `.review/ps204-r1.md`. Round 1: 9 findings, 0 blockers, 1 major, 6 minor, 2 low. Verdict: fix needed.

The major: a photo added or swapped in an edit of a Take takes the consent the Take's earlier photos had, so a new
picture reaches the place page without a tick given for it (apps/api/src/modules/takes/takes.ts:321).

Round 1 was earned: the hand-over of the build has test counts, the database tests owed, a self-check and known limits.
All six "Look for" points are answered in the report. ps204 merges cleanly with oracle/ps202 and current main
(`git merge-tree`, nothing written).

## Tests run (cloud container, no database)

- `pnpm install --frozen-lockfile`: installed; exit 1 only on ignored build scripts (esbuild, sharp), as expected.
- `pnpm --filter "@tonightly/api^..." --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." --if-present build`: exit 0.
- typecheck, contracts, api, web, mobile: pass ("packages/contracts typecheck: Done", "apps/web typecheck: Done",
  "apps/api typecheck: Done", "apps/mobile typecheck: Done").
- lint, same four: pass ("packages/contracts lint: Done", "apps/api lint: Done", "apps/web lint: Done", "apps/mobile lint: Done").
- apps/api `TEST_DB_REUSE=1 npx vitest run test/place-photo-list.test.ts test/route-table.test.ts test/coverage.test.ts`:
  "Test Files  3 passed (3)", "Tests  22 passed (22)".
- apps/mobile `npx vitest run src/features/place/__tests__/photo.test.ts src/features/takes/__tests__/photoConsent.test.ts`:
  "Test Files  2 passed (2)", "Tests  7 passed (7)".
- apps/web `npx vitest run "app/(consumer)/places/_lib/photo.test.tsx"`: "Test Files  1 passed (1)", "Tests  3 passed (3)".
- Database tests not run (none allowed here); the owed ones are listed in the build hand-over and read as sound.

## Founder said

(nothing)
