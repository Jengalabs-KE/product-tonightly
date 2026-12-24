# pxneedskept-test: run of `needsKept.test.tsx`

Commit tested: `099d17f03` (`origin/mac/food-needs-kept`).
File: `apps/mobile/src/features/onboarding/__tests__/needsKept.test.tsx`. No code or test was changed. All data is made up.

## Result

| Test | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| 1. a tap after the page could not read the account keeps what it has no chip for | fail | fail | fail |
| 2. a tap as the page is drawn keeps what it has no chip for | fail | fail | fail |
| 3. a tap in the moment the saved needs are drawn changes the need, and does not ask again | fail | fail | fail |

All three tests reached their assertions. None stopped on a missing page or button.

## Full values

The failure output shortens some lists, and does not show lists that an assertion does not name.
To get the whole record, a temporary copy of the file, with one print before each assertion, was run 3 times and then deleted. It was never committed.
The 3 runs of the copy printed the same values. All 3 tests failed in them too.

`intolerances` was `[]` at every point.

### Test 1 (fails at line 57)

The first assertion (line 54, after the failed read, before the tap) passed. The record then held
`allergies ["peanut","tree_nut","shellfish"]`, `diet []`, `faithRules ["halal"]`.

After the tap on "Vegetarian":

| List | Expected | Received |
|---|---|---|
| allergies | contains `"peanut"`, `"tree_nut"`, `"shellfish"` | `["peanut","tree_nut"]` |
| diet | `["vegetarian"]` | `["vegetarian"]` |
| faithRules | `["halal"]` | `["halal"]` |

Difference: `"shellfish"` is not in the saved list.

### Test 2 (fails at line 66)

After the early tap on "Nut allergy":

| List | Expected | Received |
|---|---|---|
| allergies | `["shellfish"]` | `[]` |
| diet | not asserted | `[]` |
| faithRules | `["halal"]` | `["halal"]` |

Difference: `"shellfish"` is not in the saved list.

### Test 3 (fails at line 78)

Assertion: `router.push` is not called with `"/food-consent"`.
Expected: no such call. Received: 1 call, `["/food-consent"]`.

The test stops there, so line 79 did not run. The record at line 78, read from the temporary copy:

| List | Line 79 expects | Held at line 78 |
|---|---|---|
| allergies | contains `"peanut"`, `"tree_nut"`, `"shellfish"` | `["peanut","tree_nut","shellfish"]` |
| diet | `["vegetarian"]` | `[]` |
| faithRules | not asserted | `[]` |

The saved allergies are complete. The "Vegetarian" tap is not saved, and the person is sent to the consent page again.

## Type check and lint

| Check | Command (in `apps/mobile`) | Result |
|---|---|---|
| Phone type check | `pnpm run typecheck` | exit 0 |
| Lint, this file only | `pnpm exec eslint src/features/onboarding/__tests__/needsKept.test.tsx` | exit 0 |

## Notes

- Shared packages were built with `pnpm --filter='@tonightly/mobile^...' run build` (4 packages, all done).
  The `turbo run build` form failed on this machine with `Exec format error` before any package compiled.
- The run of test 1 prints a React warning: `Flow` (a helper in the test file) updates `OnboardingProvider` while it renders.
  Tests 1 and 2 also print "not wrapped in act(...)" warnings. None of these is the reason for a failure shown above.
