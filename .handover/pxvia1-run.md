# pxvia1-run

Status: running
Commit under test: c2b64ecd52ffccb5e2c7d1b49c7881ba1e368061 (detached checkout; head checked before the first run)

## Counts

### Part 1
| Run | Result |
|---|---|
| apps/web, `vitest run` | Test Files 242 passed (242); Tests 3250 passed (3250); exit 0 |
| apps/mobile, `vitest run` | Test Files 200 passed (200); Tests 3131 passed, 2 skipped (3133); exit 0 |
| API, part 1 of 4 (`vitest run --shard=1/4`), fresh database from 171 migrations | Test Files 46 passed (46); Tests 663 passed (663); exit 0 |
| API, part 2 of 4, fresh database | Test Files 46 passed (46); Tests 626 passed, 5 expected fail (631); exit 0 |
| API, part 3 of 4, fresh database | Test Files 46 passed (46); Tests 773 passed, 4 expected fail (777); exit 0 |
| API, part 4 of 4, fresh database | Test Files 45 passed (45); Tests 629 passed (629); exit 0 |

### Part 2
| Run | Result |
|---|---|
| `supabase test db`, database reset first and built from 171 migrations | Files=81, Tests=6051; All tests successful; Result: PASS; exit 0 |
