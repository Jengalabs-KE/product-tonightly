# Hand-over: plg3r-chk (targeted check 1)

Status: finished
Model and effort: Opus 5.5 (opus), effort high
Branch: claude/plg3r-chk-a1-9ele3m
Report: `.review/plg3r-c1.md` (Fixed 1, Still open 0, Tests pass)

## What I checked

The one major of `.review/plg3r-r1.md` (finding 1) against fix1b's diff, `git diff 01f349ab 9fd6559b`.

```
$ git diff --stat 01f349ab 9fd6559b
 .handover/plg3r-fix1b.md                    | 23 +++++++++++++++++++++++
 apps/api/test/contract/plans-cancel.test.ts |  4 ++--
 2 files changed, 25 insertions(+), 2 deletions(-)
```

- No product file changed. The only code change (0d782f36) is the fixture insert at
  `apps/api/test/contract/plans-cancel.test.ts:391-392`: it adds `confirmed_by = 'venue'` and
  `confirmed_slot = p.slot`. No assertion changed or was weakened.
- The case still asserts: 409 `conflict`, the message contains "booking sheet", and the snapshot
  (plan status and version, bookings, pending timers, lock changes, sent counts) is the same after the call.
- It reaches the right refusal. The plan is `booked`, so `reopenLoop` passes the `booking` and "only a decided Plan"
  checks (`close.ts:107-108`). The `whatsapp` route is not a self route (`bookings/self/routes.ts:33-34`), so
  `close.ts:111` throws `bookingSheet()`. No other 409 in that path has code `conflict` with "booking sheet"
  (the shape D refusal at :104 has another message; the plan here is a loop).
- Mutation check: with `close.ts:111` commented out locally, the case fails ("expected 409 conflict, but the call
  succeeded"). Reverted with `git checkout`; `git status` clean. So the test really guards that line.

## Tests run and result

All under `timeout 900`, in `apps/api`, with `TEST_DB_REUSE=1` and
`TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test`:

- `vitest run test/contract/plans-cancel.test.ts test/contract/plans.test.ts test/contract/plan-rules.test.ts test/contract/bookings-self.test.ts`:
  pass. `Test Files  4 passed (4)`, `Tests  75 passed (75)`.
- `vitest run test/contract/plans-cancel.test.ts -t "agent booking" --reporter=verbose`: pass.
  `✓ re-open the vote (T10) > from booked with an agent booking: refuses and nothing changes`,
  `Tests  2 passed | 18 skipped (20)`.
- Same case by name with `close.ts:111` disabled (local, reverted): `Tests  1 failed | 19 skipped (20)`, as expected.

## Other notes (not counted)

- Set-up in this cloud container: started `dockerd` myself; `scripts/db-start.sh` stops on its network check when the
  network is missing (`docker network inspect` prints `[]` before the `|| echo missing`, so the "missing" branch is
  never taken). I created `supabase_network_tonightly` by hand with the same 127.0.0.1 bind, then it ran.
- `TEST_DB_FROM_TEMPLATE=1 bash apps/api/scripts/test-db.sh` failed twice ("Could not copy postgres") because
  realtime, rest, storage, auth and pg-meta reconnect to `postgres` faster than the script can terminate them. I
  stopped those five containers (my own stack), built the copy, and started them again.
- Nothing else in the fix diff needs a finding.

## Founder said

nothing
