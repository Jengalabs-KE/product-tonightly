# pxrep2, database test run before landing

Result: **every named test passes on the merged code.** One test fails only on a database already used by an earlier run, and it fails the same way on plain main. No product code was changed.

## What was tested

- Branch `oracle/pxrep2`: `5f9024355beca142363f96c6cb059b5edbabd3ab`
- `origin/main`: `d08d1609e0298b3e3543b38c27e729cd0da6e651` (unchanged when the run ended)
- Local merge of the two: `8f5acca0718b75cee44ce8500269a8134612e1f0`. No conflicts. Not pushed.
- Local database built from all 148 migrations, made-up data, run from `apps/api`.

## Count lines on the merged code

```
test/contract/listings.test.ts      Test Files  1 passed (1)    Tests  31 passed (31)
test/parties/parties.test.ts        Test Files  1 passed (1)    Tests  30 passed (30)
test/route-table.test.ts            Test Files  1 passed (1)    Tests  11 passed (11)
  (those three together)            Test Files  3 passed (3)    Tests  72 passed (72)
takes: moderation, text-hold,
  trust, social (fresh database)    Test Files  4 passed (4)    Tests  81 passed (81)
takes moderation (reused database)  Test Files  1 passed (1)    Tests  56 passed (56)
takes text-hold  (reused database)  Test Files  1 failed (1)    Tests  1 failed | 9 passed (10)
takes text-hold  (fresh, 3 times)   Test Files  1 passed (1)    Tests  10 passed (10), each time
takes trust      (reused database)  Test Files  1 passed (1)    Tests  6 passed (6)
takes social     (reused database)  Test Files  1 passed (1)    Tests  9 passed (9)
```

Type check (`pnpm run typecheck`): exit 0. Lint (`pnpm run lint`, the whole API): exit 0.

## Failures

### 1. text-hold, only on a used database

Test: `src/modules/takes/test/text-hold.test.ts > a phone number and abusive words together > stay hidden until both are cleared, with a notice for each`

```
AssertionError: expected [ 'auto_abusive_text', …(2) ] to deeply equal [ 'auto_abusive_text', …(1) ]
  [
    "auto_abusive_text",
    "auto_phone_number",
+   "pattern",
  ]
 ❯ src/modules/takes/test/text-hold.test.ts:151:63
```

- **On plain main: the same test fails the same way** (same order of runs, reused database, `1 failed | 9 passed (10)`). On a fresh database it passes there too (`10 passed (10)`, and `75 passed (75)` for the four Takes files).
- So pxrep2 did not cause it. The likely reason is rows left by earlier runs adding a third open report. I did not trace it further.
- It does not show in a normal run, which builds the database first.

## Set-up problems (not test failures)

- The first run could not load any test file: `Failed to resolve entry for package "@tonightly/huddle-engine"`. The workspace packages had not been built in the new checkout. After `npx turbo run build --filter='@tonightly/api^...'` everything ran, and the type check passed.
- `scripts/db-start.sh` stops on this machine's Docker version when its network does not exist yet (`network supabase_network_tonightly not found`). Creating the network by hand with the script's own option let it start. This is the same file on main.

## Not run

The full suites, the database (SQL) tests, web, console and phone tests.
