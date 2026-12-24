# pxneedskept2-test: test results

Tested: `origin/mac/food-needs-kept` at 17c384f37. No code, test or snapshot changed.

## Result

Not clean: 2 phone tests fail, and lint has 2 errors in web test files. Everything else that ran passed.

| Step | What ran | Result |
|---|---|---|
| 1 | Phone: onboarding, settings, me | Test Files 1 failed, 21 passed (22). Tests 2 failed, 373 passed (375) |
| 1 | Phone: all tests | Test Files 1 failed, 164 passed (165). Tests 2 failed, 2534 passed, 2 skipped (2538) |
| 2 | needsKept, lostAnswer, screens, 10 times under load | 10 of 10 passed: Test Files 3 passed (3), Tests 68 passed (68) each run |
| 3 | Web: one-account, signed-out, account, privacy-food, sign-in | Test Files 5 passed (5). Tests 82 passed (82) |
| 3 | Web: all unit tests | Test Files 222 passed (222). Tests 2910 passed (2910) |
| 4 | API on a throw-away local database (164 migrations) | Test Files 4 passed (4). Tests 43 passed (43) |
| 5 | packages/contracts tests | Test Files 30 passed (30). Tests 378 passed (378) |
| 5 | Type check: contracts, api, web, mobile | All four passed |
| 5 | Lint of changed files | contracts, api, mobile passed. web: 2 errors |
| 6 | One new test on the old page code | Skipped: it does not compile there |

No snapshot differences.

## Failures

Both are in `apps/mobile/src/features/onboarding/__tests__/twoPeople.test.tsx`, which the branch does not change.
The same file on origin/main (845407c87): Tests 10 passed (10). On the branch, run alone: 2 failed, 8 passed (10).

### 1. one person who changes their answer > a slow yes never lands after the no that followed it

Line 160: `fireEvent.click(screen.getByText("Halal"));`

Expected: an element with the text `Halal`.

    TestingLibraryElementError: Unable to find an element with the text: Halal. This could be because the text is broken up by multiple elements. In this case, you can provide a function for your text matcher to make your matcher more flexible.

Received: no such element. All the text on the page:

    Three quick taps
    So we can filter places for you. Always tell the venue about an allergy.
    Checking your food needs…
    Food needs
    Allergies are health facts: kept private, used only to filter. Other people see a count, never who set what.
    Most I'll spend each (KSh)
    1,000
    2,000
    4,000
    No limit
    Can't travel to
    Westlands
    Kilimani
    Lavington
    Karen
    CBD
    Kileleshwa
    Parklands
    Gigiri
    South B/C
    Anywhere is fine
    Your limit and areas count in every plan. Change them any time in Me, Spending and travel.
    Done

### 2. one person who changes their answer > what a no cleared does not come back with a later yes

Line 177: `fireEvent.click(screen.getByText("Halal"));`

Expected: an element with the text `Halal`.

    TestingLibraryElementError: Unable to find an element with the text: Halal. This could be because the text is broken up by multiple elements. In this case, you can provide a function for your text matcher to make your matcher more flexible.

Received: no such element. All the text on the page:

    Skip
    Three quick taps
    So we can filter places for you. Always tell the venue about an allergy.
    Checking your food needs…
    Food needs
    Allergies are health facts: kept private, used only to filter. Other people see a count, never who set what.
    Most I'll spend each (KSh)
    1,000
    2,000
    4,000
    No limit
    Can't travel to
    Westlands
    Kilimani
    Lavington
    Karen
    CBD
    Kileleshwa
    Parklands
    Gigiri
    South B/C
    Anywhere is fine
    Your limit and areas count in every plan. Change them any time in Me, Spending and travel.
    Done

### What this shows

In both, the page says "Checking your food needs…" and has no food chips at the moment the test taps one.
The branch shows chips only after the account is read. The tests tap before that.
Both stop at that tap, so their later checks did not run. Whether the behaviour they guard still holds is not tested.

### 3. Lint errors (web)

- `apps/web/app/(consumer)/me/privacy/_parts/privacy-food.test.tsx` 34:51 `'_was' is assigned a value but never used` (@typescript-eslint/no-unused-vars)
- `apps/web/src/consumer/test/one-account.test.tsx` 51:20 `'_was' is assigned a value but never used` (@typescript-eslint/no-unused-vars)

## Step 6

Test: "a tap in the moment the page changes starts from what it shows now", with the page code of origin/main and the branch's test file and stand-in API.

    src/features/onboarding/__tests__/needsKept.test.tsx(89,64): error TS2353: Object literal may only specify known properties, and 'held' does not exist in type 'Partial<Draft> | ((d: Draft) => Partial<Draft>)'.

It was not run.

The brief speaks of 4 new tests in needsKept.test.tsx; the file holds 7.

## How it was run

- Shared packages built with `pnpm --filter './packages/*' run build`. The turbo build did not start here ("Exec format error").
- Load for step 2: 4 busy processes on 4 processors, stopped by their process ids. Load average at the end: 8.20.
- Database: local Supabase stack on 127.0.0.1, stopped afterwards. `scripts/db-start.sh` failed on its first try because its network check did not handle a network that did not exist yet; the network was created by hand with the same setting, then the script passed.
- Web: unit tests only. The first-screen check, which needs a build, was not run.
