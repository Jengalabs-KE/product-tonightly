# pxeight-test

Ran on `origin/mac/pxeight-fix1` at `5d8be06a27e0bb0cef88912b86a48a61b9b8acda`, checked out as it is. No code and no test was changed.

**Result: no test failed and every type check run exited 0.** So nothing was compared with `origin/main`.

| Part | What ran | Test files | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- | --- |
| API | 18 files (listed below) | 18 | 266 | 0 | 0 |
| API, Takes module | the whole module config, `social` included | 11 | 154 | 0 | 0 |
| Web | `pnpm test` | 222 | 2906 | 0 | 0 |
| Phone | `pnpm test`, `src/features/takes` included | 163 | 2507 | 0 | 2 |
| Website | `pnpm test`, `app-privacy` included (it builds the site) | - | 38 | 0 | 0 |
| Backup | `infra/monitoring/test-backup.sh` | - | 100 | 0 | 0 |

Type checks, exit 0: API, web, phone.

Web `pnpm test` also ran the first-screen check: 67 measured, 0 over 300.0 KB.

The 2 skipped phone tests are the `shots` tests in `src/features/plan/__tests__/sheet.test.tsx`, which run only when `SHOTS_HTML` is set.

## API files

- `test/contract/`: `wiring2` (whole file), `album`, `kept-photos`, `privacy`, `place-photos`, `takedown-everywhere`, `consent-cleanup`, `fix1-read-links`
- `test/privacy/no-leak`, `test/worker/` (all files)
- `test/`: `fix1-wire`, `venue-guard`, `place-photo-list`, `route-table`, `submissions/submissions`, `guests/my-data`

For "the upload tests", every API test file outside the Takes module that mentions uploads was run.

## Set-up

- Shared packages built with `pnpm --filter './packages/*' run build`. The same build through `turbo` stopped here with "Exec format error".
- Local database stack in Docker on this machine. `pnpm db:start` first stopped with "network supabase_network_tonightly not found". The network was then created by hand, bound to 127.0.0.1, and the script ran through.
