# Hand-over: pllomount, review round 1

Status: finished

Model and effort I ran as: fable, high.

## What I did

- Reviewed `oracle/pllomount` (tip 5d80510) against `main` (7cf1cff): the diff, and the link-out module's existing code that this part puts into service (`index.ts`, `targets.ts`, `visitor.ts`, `pg-store.ts`, `linkouts.sql`, `packages/analytics/src/linkouts.ts`).
- Wrote the report: `.review/pllomount-r1.md`. Report only; no code changed.

## Result

- Round 1. Findings: 10. Blockers: 0. Majors: 2. Minors: 7. Low: 1.
- Tests: pass. Verdict: fix needed.

The two majors:

1. `/out` sets a counting cookie (`lo_v`) on every signed-out visitor. The cookie note (`docs/legal/06-cookie-note.md`) says we count without cookies and ask first before any non-essential cookie. This needs a fix or Nilay's decision.
2. `?to=` only checks the host. For a record whose link is on a shared host (a ticket site, Instagram, linktr.ee, bit.ly) anyone can send people to another page on that host through a Plansy link, and the tap is counted for the real listing.

The mount itself is right: three routes served once each, the contract table lists exactly those, the migration equals `linkouts.sql` and sorts last, and the app roles have no access to the two tables.

## Files changed

- `.review/pllomount-r1.md` (new)
- `.handover/pllomount-rev1.md` (new)

## Checks that ran

```
$ TEST_DB_REUSE=1 timeout 900 pnpm --filter @tonightly/api exec vitest run test/route-table.test.ts test/contract/linkouts.test.ts
 Test Files  2 passed (2)
      Tests  38 passed (38)
   Duration  2.90s
```

- `cmp` of `linkouts.sql` and the migration: no difference.
- A throw-away probe outside the repo (memory store, stub records) to confirm findings 1, 2, 6 and 7. Its output is in the report.

## Checks that did not run, and why

- `test/contract/linkouts-db.test.ts`: this session has no Docker, so no `supabase_db_tonightly` container. I read the test and the builder's pasted output. The builder's 47 tests equal the 38 that passed here plus the 9 in that file.
- Typecheck, lint, pgTAP, the full suite: the brief allows only the targeted tests.
- No CI and no `gh workflow` command (repo rule 11).

## Set-up in this session, not committed

- `pnpm install --frozen-lockfile`. It added all packages, then ended with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp). The tests run without those build scripts.
- Built `@tonightly/huddle-engine` and `@tonightly/geo` (their `dist` was missing).

## Known limits of this review

- The database test, the migration from zero and the coverage pgTAP file are judged by reading, not by running.
- I did not check whether the staff edit and vendor import paths can store a link with no scheme (it would answer 404, not an unsafe redirect). The report notes it and does not count it.
- The cookie finding rests on the repo's own cookie note, which is a draft for the advocate. Whether `lo_v` could count as strictly necessary is Nilay's and the advocate's call; the note as written says no.

## Founder said

Nothing. Nilay did not type in this session.
