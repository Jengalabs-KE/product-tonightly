Round: 1
Findings: 4
Blockers: 0
Majors: 0
Minors: 4
Tests: fail (one test, and it fails the same way on main without this change; every test of this change passes)

Reviewed: `origin/claude/api-console-actions-n97k8w` at `dac814c17`, merged locally with `origin/main` at `dfcf13d558949c4a5bbc53c42624fea6856f4dc2` (clean merge, not pushed). Main had not moved when the review ended.
Reviewer: a fresh session that did not build this.

Both blockers of the staff walk (B1 and B2) are fixed. No security fault was found, so nothing is held back.

## The musts

| Must | Result |
|---|---|
| Every console action works on the API | **Met.** The API knows all 53: 41 console, 8 collection, 3 tester, and Trending's "Run now". Each of the 41 and "Run now" was run through the API route on a real database and did its work. The 41 match the console's own list in name, roles, database function and order of inputs. |
| A wrong role is refused, for each action | **Met.** All 53, on a real database. For the 41, the database also refuses on its own. |
| A person who is not staff is refused, for each | **Met.** All 53. |
| A suspended staff member is refused, for each | **Met.** All 53, tried with a suspended person who holds all four roles. The database refuses the 49 it runs on its own too. The same holds at the route for staff waiting to be deleted. |
| No sign-in, a false sign-in, or no second factor is refused | **Met.** All 53. The second factor was tried with the staging setting. |
| Each keeps its audit record | **Met, one gap from before.** Each of the 41 that changes something writes one record with the right person and role. The collection and tester actions keep theirs: their code is not changed and their tests pass. A refused try writes none. Reading the Trending list writes none, which is right. "Run now" writes none, as before (finding 1). |
| No other route became looser | **Met.** In the API only the staff actions module changed, plus one line in Trending that moves the job call into a shared function. The route table, the shared sign-in checks and the older `/staff/trending` routes and their roles are unchanged. There is no database step. Signed-out and app users can call none of the staff database functions (checked). |

"Tried" above means a check I wrote for this review: 156 checks, all passed. It is not in the branch.

## Findings

1. [minor] `apps/api/src/modules/admin/index.ts`, `runAction`, the `trending.refresh` line. **"Run now" leaves no audit record.** It is the only action that changes something and does not say who did it. It was so before this branch, and the hand-over says so. Fix: write one record with the person, the role and the job's counts.
2. [minor] `apps/api/test/admin/console-actions.test.ts`, `apps/api/test/admin/route.test.ts`. **No API test in the branch covers a suspended staff member.** The rule works today, and the console's database tests cover it for the 41. But nothing fails if the API's own account check is lost. Fix: add a suspended and a waiting-to-be-deleted person to the loop over all actions.
3. [minor] `apps/api/test/admin/parity.test.ts`. **The "they cannot drift" test misses small differences in how the two sides read a value.** The console accepts a time without seconds, and an offset without a colon; the API refuses both. Very large version numbers differ too. No screen sends these: the console's form always writes a full time. Fix: add these values to the test's list and make the two sides agree.
4. [minor] `apps/api/src/modules/admin/index.ts`, `staffCaller`. **All staff may share one hourly allowance.** The limit is 2,000 calls an hour for each address, and the API may see the console's server as one address. Until now only collections, testers and the weekly summary counted here. Now every action and every opening of Trending counts. It is enough for a small team. Fix, before the team grows: count for each staff member once the sign-in is known, and keep the address limit for failed tries.

## Tests run on the merge

| What | Result |
|---|---|
| API, main suite, part 1 of 3 | `Test Files  51 passed (51)`, `Tests  703 passed \| 1 expected fail (704)` |
| API, main suite, part 2 of 3 | `Test Files  1 failed \| 49 passed (50)`, `Tests  1 failed \| 649 passed \| 9 expected fail (659)` |
| API, main suite, part 3 of 3 | `Test Files  50 passed (50)`, `Tests  692 passed (692)` |
| API, `test/admin` alone | `Test Files  4 passed (4)`, `Tests  121 passed (121)` |
| API module: advisory | `Tests  39 passed (39)` |
| API module: ask | `Tests  124 passed (124)` |
| API module: consents | `Tests  31 passed (31)` |
| API module: editorial | `Tests  6 passed (6)` |
| API module: freshness | `Tests  20 passed (20)` |
| API module: seen | `Tests  20 passed (20)` |
| API module: takes | `Tests  143 passed (143)` |
| API module: whatsapp | `Tests  82 passed (82)` |
| API module: whatsapp, offline | `Test Files  4 passed (4)`, `Tests  29 passed (29)` (with its throwaway database set, so none skipped) |
| Console, unit | `Test Files  17 passed (17)`, `Tests  159 passed (159)` |
| Console, database | `Test Files  9 passed (9)`, `Tests  242 passed (242)` |
| Console, claims (unit and database) | `Test Files  2 passed (2)`, `Tests  42 passed (42)` |
| Console, collections (unit and database) | `Test Files  6 passed (6)`, `Tests  95 passed (95)` |
| Database SQL tests, `supabase/tests` | 72 files, 5,718 checks, 0 failed |
| Type checks, API and console | clean |
| Lint, console, and the API folders changed | clean |
| Build, API and console | both build |

**The one failure.** `test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". It fails the same way on `origin/main` at `dfcf13d55` without this branch (`Tests  1 failed | 32 passed (33)`). It is about group plans, not staff. It failed on all three tries, around 00:20 in Nairobi; I did not look for the cause.

**The new tests do catch the old fault.** Against main's code: API `Tests  96 failed | 25 passed (121)`, console `Tests  3 failed | 3 passed (6)`. These match the hand-over.

## Not checked

- No page was walked in a browser with the API on. The link from the console's code to the API route is covered by a test with a stand-in database.
- The main API suite ran in three parts, each on its own copy of the database, not in one run. The staff, Trending and weekly tests were also run together on one database and passed.

## For landing

- Put the API and the console live together. A new console with an old API cannot use Trending.
