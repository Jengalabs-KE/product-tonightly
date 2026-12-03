Check: 3
Fixed: 1
Still open: 0
1. [fixed] 1 apps/admin/e2e/collections-publish.spec.ts:59 The queue keyboard e2e and the collections spec now have pasted runs (server, 3 Dec): queue `13 passed (3.0m)` (fixe) and `13 passed (2.9m)` (fixf); collections `5 passed (56.8s)` (fixe, old spec) and `5 passed (51.0s)` (fixf, with the spec change that is now in fixg). The spec change is a real fix, not a longer wait: test 1 now polls for a `admin.collection.define` row written after `clickedAt` (click time minus 2 s) instead of "any row in the last 5 minutes". Test 4 still asserts exactly one `admin.collection.publish` row for the collection's id, and that id is new each run (setup deletes the row; `admin_collection_start` inserts a fresh one), so the row is this run's publish.
Tests: pending (this draft is from reading; results follow)

## What I read and what I ran

Read: `.review/pladmin-c2.md`, `.handover/pladmin-fixg.md`, `git diff b8d0ee01 4f9ba19a`, the whole
`apps/admin/e2e/collections-publish.spec.ts`, `apps/admin/e2e/collections-setup.ts`, the grants at the end of
`apps/admin/src/collections/sql/b21_02_collections.sql`, `apps/admin/src/collections/contract.ts`.

Browser suites: NOT run by me. The verdict on the major rests on the server runs the brief pastes (attempts fixe and
fixf, jenga-cloud, 3 Dec) plus my reading of the spec change.

(Test results to follow.)
