Round: 1
Findings: 1
Blockers: 0
Majors: 0
Minors: 1
Tests: pass

Reviewed: `origin/claude/device-number-signin-limit-55atf3` at `eee4fc7bb`, merged locally with `origin/main` at `2331776c4`. Main has not moved since the branch began, so the merge is the branch itself. Not pushed.
Reviewer: a fresh session that did not build this.
"Shown" means I made it happen with made-up data. "Read" means code only.

## The musts

| Must | Result |
|---|---|
| People whose browser blocks storage no longer share one sign-in limit | **Met.** Shown in a real browser and on the API. |
| The limit still holds against one person trying many times | **Met.** Shown on the API with a real database. |
| Nothing that identifies a device is kept that was not kept before | **Met.** Shown: one thing fewer is kept, and nothing new. |

### 1. No shared limit

The built site, in a real browser with site storage blocked in its own settings:

| Page | Storage blocked: number sent at both steps | Storage open: number sent at both steps |
|---|---|---|
| Consumer sign-in | none, in body and header | the browser's own |
| Venue sign-in | none, in body and header | the browser's own |

The API, with 14 people at 14 addresses, each asking for one code:

| What they send | Codes sent |
|---|---|
| The old fixed text, as on main | 10, then the rest are refused |
| No number, as on this branch | 14 |

Both fixed texts are gone from the web app. The one left is the staging demo page, where our own server signs in one demo account. That is right.

### 2. The limit holds

No API file changed. Each limit was tried with no device number:

| Try | Result |
|---|---|
| 40 code requests from one address | 30 sent, 10 refused |
| 40 from one address, half with a changing number and half with none | 30 sent, 10 refused |
| 8 requests for one phone number, each from a new address (30-second wait cleared) | 5 sent, 3 refused |
| 70 wrong codes from one address | 60 checked, 10 refused |

One person in a browser that blocks storage can now ask for up to 30 codes an hour, not 10. This opens nothing new: the number was always optional, and the address limit always applied beside it. Nobody is refused who was not refused before.

### 3. Nothing more is kept

I signed in twice, once with the old text and once with no number, and compared what the database held.

- The session row has the same fields, except that the device field is now empty.
- One counter fewer is written.
- The address is counted as before, as a keyed hash. Nothing takes the place of the missing number.
- Takes: the device mark is now empty for these browsers (read). On main they all had the same mark, so two strangers could be flagged as "accounts on one device". That false flag goes. The network check stays.

## Findings

1. [minor] `apps/api/test/auth/sign-in.test.ts:122-140`. **No API test says that people with no device number do not share a limit.** The web tests prove that no number is sent. The API tests prove that one address stops at 30. Nothing joins the two, so a later API change that puts a stand-in in place of a missing number would pass every test and bring the fault back. Fix: one test, 11 or more numbers from as many addresses with no device number, all sent. I tried this as a scratch test and it passes today.

## Older faults, not from this branch and not counted

- **Guest pages.** `apps/web/app/(guest)/_lib/store.ts:93`. With storage blocked they make a new random number for every request (read). Nobody shares a limit, so the must holds. The number then counts nothing and leaves a meaningless device mark on the session. Sending none, as here, would be tidier. The builder listed this.
- **A test that can fail on a busy machine.** `apps/web/src/consumer/test/pf27fix.test.tsx:73` waits five short turns, not until the work is done. "A refused refresh clears kept plans" failed once, while five jobs ran together. It then passed on every later run: 12 on this branch and 11 on main's code. The branch does not touch this file or the code it tests, apart from the device header. I did not see it fail on main.
- **Branch names.** The reviewed branch and this one name the AI vendor (decision 146). Rename at merge.

## What was right

- The function now gives a number or nothing, so the type check catches a caller that forgets. Shown: I put four files back to the old code, and the type check failed on each.
- The new tests fail on the old code: 7 of 9, as the builder said.
- The second case is covered too: a browser that lets the page read storage but refuses to keep anything.
- The old special check in Ask is gone, and Ask still sends no number.

## Tests run

| What | Result |
|---|---|
| Web tests, all, in two parts | `Tests 1097 passed (1097)` and `Tests 1061 passed (1061)` |
| Of those, on the first run | the second part was `1 failed \| 1060 passed (1061)`; see "Older faults" |
| API sign-in tests on a real database | `Tests 90 passed (90)`, 7 of them my scratch checks |
| New test file on main's code | `Tests 7 failed \| 2 passed (9)`, as it should |
| Type check, web and API | exit 0 for both |
| Lint of the changed files | exit 0 |
| First screens, on a fresh build | `62 measured, 0 over 300.0 KB; biggest /plans/... at 299.9 KB.` |

How they were run:

- `turbo` could not start its tasks in this container, so I ran the same package scripts with `pnpm`.
- The database was the Supabase Postgres image alone, with all 133 migrations. I added small stand-ins for the realtime parts and the `phone` column on `auth.users`, which the full stack adds. Before I added that column, one older sign-in test failed for want of it. The sign-in limits use none of these.
- The browser check used a stand-in API. The API checks used the real API code.
- Not run: the rest of the API database tests, because no API file changed. Safari and Firefox were not tried.
