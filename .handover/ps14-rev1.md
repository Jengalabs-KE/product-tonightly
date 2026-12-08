# Hand-over: ps14 review, round 1

Status: finished
Model and effort: opus (claude-opus-5-5), high
Kind: review (a fresh session that did not write this code)
Branch: `claude/ps14-rev1-a1-llpine`. Reviewed `origin/oracle/ps14` at `72bcd8f9` against `main` at `cee1baed`.

## Result

The report is `.review/ps14-r1.md`: 7 findings, 0 blockers, 1 major, 2 minor, 3 low (the counts are by finding number below).
`Tests: pass` (for every check that could run here). `Verdict: fix needed`.

- **Major (1):** the console still cannot publish on a deployed server, because the API has no `POST /admin/actions/{name}` route. So the "publish from the console" Done-when line is met only on a database, and staging still cannot show the 12 curated collections. This gap is older than this part and its fix is outside the part's files: it needs a follow-up part in `apps/api`, or Nilay's ruling that 1.4 is done without it.
- **Minor (2, 3, 4):** a published collection is not taken down when it falls below its minimum; the admin collections e2e setup no longer loads the functions (`db-apply.sh` only loads `*_b21_*` files); the demo seed's Docker and container checks can be got round by setting environment variables on purpose.
- **Low (5, 6, 7):** the web e2e test `f02` checks a heading that is now hidden when no tile is filled (it probably still passes on the fixture data, but I did not run it); the `demo-` prefix is not reserved for demo collections; an unknown collection page returns HTTP 200, not 404.

Round 1 was earned: the brief had a test for each Done-when line, the builder pasted its test output, and its self-check is there.

## Checks run here

- web `test/collections.test.ts`: 10 passed
- admin `collections.unit.test.ts` + `pages.unit.test.tsx`: 34 passed
- mobile `feedsScreens.test.tsx`: 32 passed
- `test_seed_demo_collections.py`: 6 passed, 9 skipped (no database)
- `infra/staging/test-staging.sh`: all ok

Not run, because there is no Docker or database here: admin `collections.db.test.ts`; api `collections-feed.test.ts` and `collections-web.test.ts`; the seed's 9 database tests. Run them on the server before merge.

I built only the workspace packages the tests import (`pnpm --filter … run build`), so they could run. Nothing was committed from that.

## Founder said

nothing
