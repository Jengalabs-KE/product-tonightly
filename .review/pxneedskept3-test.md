# Check: saved food needs stay after Done (phone app)

All data in these tests is made up.

File run: `apps/mobile/src/features/onboarding/__tests__/needsKept.test.tsx`, as it is at `d0d409558`.

## 1. On d0d409558, three runs

| Run | Exit | Test files | Tests |
| --- | --- | --- | --- |
| 1 | 0 | 1 passed (1) | 8 passed (8) |
| 2 | 0 | 1 passed (1) | 8 passed (8) |
| 3 | 0 | 1 passed (1) | 8 passed (8) |

No failures. The runs printed React test warnings about updates not wrapped in `act(...)`.

## 2. Same test file on 099d17f03 (not committed), one test

Test: `Done after the page could not read the account keeps what it has no chip for`

Result, as expected: it failed. Exit 1, `Tests  1 failed | 7 skipped (8)`. `shellfish` is missing.

The failing check is at line 76 of the test:

```
expect(h.api.savedSensitive()).toMatchObject({ faithRules: ["halal"], diet: ["vegetarian"], allergies: expect.arrayContaining(["peanut", "tree_nut", "shellfish"]) });
```

Expected (an object that matches this; other properties are not checked):

```
{
  "faithRules": ["halal"],
  "diet": ["vegetarian"],
  "allergies": ArrayContaining ["peanut", "tree_nut", "shellfish"]
}
```

Received (the full value):

```
{"allergies":["peanut","tree_nut"],"intolerances":[],"diet":["vegetarian"],"faithRules":["halal"],"dateOfBirth":null,"usualStartAreas":[],"usualSpendMinor":null,"currency":null,"maxSpendMinor":null,"cantTravelAreaIds":[]}
```

The test runner shortens the received object. To get the full value, one print line was added above line 76 in a throwaway copy, the test was run a second time (same result: 1 failed, 7 skipped), and the file was put back.

## How it was run

- Shared packages built first with `pnpm --filter '@tonightly/mobile^...' run build`, on both commits. The first try through `turbo` did not start (`Exec format error`), so the package manager ran the same build scripts directly.
- Tests run from `apps/mobile` with `npx vitest run <file>`; step 2 added `-t '<test name>'`.
- Work was done in a separate, temporary worktree. No committed code or test changed.
