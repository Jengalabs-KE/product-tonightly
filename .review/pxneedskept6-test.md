# pxneedskept6-test: one phone test file, run 10 times

Code checked: origin/mac/food-needs-kept at 8c1ef101f. No code or test changed.

## Result

| Check | Result |
|---|---|
| Build of the shared packages | passed |
| twoPeople.test.tsx, alone, 10 runs | failed 10 of 10 runs (each run: 1 failed, 9 passed) |
| Phone type check | passed (exit 0) |
| Lint of twoPeople.test.tsx | passed (exit 0) |

The same test failed every time: "two people in turn > limits still waiting to be saved are not saved for the next person".
The check at line 59 failed: the test expects no navigation call to "/moved", and one call was recorded.
The check just before it, at line 58, passed. The cause was not looked into.

## Count lines

```
run 1:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 2:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 3:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 4:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 5:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 6:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 7:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 8:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 9:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
run 10:  Test Files 1 failed (1); Tests 1 failed | 9 passed (10);
```

## Full failure message

The failure block is the same, byte for byte, in all 10 runs. From run 1:

```
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  src/features/onboarding/__tests__/twoPeople.test.tsx > two people in turn > limits still waiting to be saved are not saved for the next person
AssertionError: expected "vi.fn()" to not be called with arguments: [ '/moved' ]

Received:

  1st vi.fn() call:

Compared values have no visual difference.


Number of calls: 1

 ❯ src/features/onboarding/__tests__/twoPeople.test.tsx:59:29
     57|     await quiet();
     58|     expect(h.api.savedSensitive()).toBeNull();
     59|     expect(router.push).not.toHaveBeenCalledWith("/moved");
       |                             ^
     60|   });
     61|

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
```

The line after "1st vi.fn() call:" is empty in the output itself.

## Commands

- Install: pnpm install --frozen-lockfile
- Build: pnpm --filter '@tonightly/mobile^...' run build
- Test, from apps/mobile, 10 times: npx vitest run src/features/onboarding/__tests__/twoPeople.test.tsx
- Type check, from apps/mobile: pnpm typecheck
- Lint, from apps/mobile: npx eslint src/features/onboarding/__tests__/twoPeople.test.tsx

Node 22.24.0, pnpm 12.23.0, 4 processors.

The build was first tried with: pnpm turbo run build --filter='@tonightly/mobile^...'. It stopped before compiling with
"unable to spawn child process: Exec format error (os error 8)". The pnpm command above built the same packages.
