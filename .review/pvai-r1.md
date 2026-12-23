# pvai review, round 1

Round: 1
Findings: 9
Blockers: 1
Majors: 1
Minors: 7
Tests: fail (1 of 100 API tests fails; it fails the same way on `main` without this branch. Agents 2164 of 2164 pass. Type checks and lint are clean.)

Reviewed: the pvai branch (`standin-host-billing-cap-f6e8h4`) at 345e0f258, merged locally on `origin/main` f4032ee60. No conflict. The merge was not pushed.

**Verdict: not clean.** All four fixes do what they say in the code they touch, and nothing got worse than `main`. But each of the two musts still has a gap:

| Must | Holds? |
| --- | --- |
| A budget is never passed by a retry | Yes for retries inside the model adapter. No when a person tries a failed Take draft again (finding 2). |
| An opted-out address is never read | Yes for `_` and `%`. No for a backslash, a space, an accent and some other addresses (finding 1). |

Both gaps are on `main` too. Line numbers are on the merged tree. Findings 1, 2, 3 and 7 were run on a throwaway local database or with stand-in hosts, with made-up data.

## Blocker

**1. Some opted-out addresses are still read.** `apps/api/src/modules/ask/runtime.ts:120-146`, `services/agents/src/live/page-reader.ts:385`

The page reader turns an address into its standard web form before it asks "is this opted out?". The opt-out is kept as staff typed it. The two spellings differ, so the check says no and the page is read.

I added each opt-out with the admin console's own database function, then asked the real page reader for the page, with a stand-in for the web:

| Opt-out as typed | Address the reader fetched | Result |
| --- | --- | --- |
| `https://p3.example/a\b` | `https://p3.example/a/b` | read |
| `https://p6.example/café` | `https://p6.example/caf%C3%A9` | read |
| `https://p7.example/my bar` | `https://p7.example/my%20bar` | read |
| `https://p11.example/a\|b[1]{2}` | `https://p11.example/a\|b[1]%7B2%7D` | read |
| `https://p16.example/joe's"bar"` | `https://p16.example/joe's%22bar%22` | read |
| `https://p4.example/bar/?ref=1` | `https://p4.example/bar` | read |
| `https://p5.example/bar/#menu` | `https://p5.example/bar` | read |
| `https://p10.example:443/bar` | `https://p10.example/bar` | read |
| domain `p15.example.` | `https://p15.example/bar` | read |
| domain `café14.example` | `https://xn--caf14-dsa.example/bar` | read |
| domain `*.p9.example` | `https://www.p9.example/bar` | read |
| `https://p8.example/*` | `https://p8.example/bar` | read |
| `https://p1.example/50%off`, `https://p2.example/the_bar` | none | blocked, correct |

- The backslash is the case the hand-over calls closed. `optout-signs.test.ts:23-26` passes because it gives the check the raw text. The reader never sends a raw backslash.
- The finder also checks the search result's own spelling first (`router.ts:798`). That helps only when the result is spelled exactly as staff typed it. Links in search results are normally in the standard form.
- `/bar/?ref=1` fails because the clean-up removes the query or the end slash, not both. `bar/` is left, and it does not match `bar`.
- Two odd spellings of a page also get past a plain opt-out: `//bar` and `/b%61r`, for the opt-out `/bar`.

Smallest fix: put both sides in the same form before comparing. Read the opt-out rows and compare them in code: parse with `new URL()`, drop the query and fragment first, then the end slash, the end dot and a default port. For `*`, either treat a leading `*.` and a trailing `/*` as "everything here", or refuse them in the console. Test through `PoliteReader`, not only through `isOptedOut`.

## Major

**2. A Take draft whose model call fails is charged nothing, so trying again passes the budget.** `services/agents/src/review/helper.ts:192-196`, `apps/api/src/modules/ask/routes.ts:83-86`

The helper swallows the model's error and returns a cost of 0. The route reads 0 as "nothing was spent" and settles the booking to nothing. A time-out may have been billed. `paid.ts` promises to keep the estimate in that case, and the finder does (`billFailed`).

Run: a stand-in host that drops every call, a month cap of 2.5 drafts, and one person who tries 5 times. Result: 5 requests sent, month spend 0, and the cap never stopped them. It should stop after 2. The company's daily breaker for the small model misses the spend too.

What limits it: 10 drafts a day per person, at about US$ 0.0005 each at planning prices. This branch already cut the requests from 15 to 5.

Smallest fix: have the helper say that a call failed after it was sent, and have the route keep the estimate. Add the 5-tries case as a test.

## Minors

3. `apps/api/src/modules/ask/paid.ts:21-28`: a settle error can still hide the first error before the step runs. If the breaker booking fails and releasing the month fails too, the person's log shows "month release broke", not the booking error. If the breaker is full and the release fails, the caller gets an error in place of the polite "busy" answer. Fix: use the same `note` helper there.
4. `services/agents/src/finder/router.ts:531-535`: the finder's own `paidStep` still has the settle fault that item 4 fixed in `paid.ts`. Every paid Ask goes through it. A failed breaker settle also skips the month settle, which over-counts and never under-counts. The builder was told not to touch this file and listed it. It needs an owner. (Read, not run.)
5. `supabase/migrations/20261207121100_pex_01_activities.sql:756-761`: the nightly opt-out check still uses `ilike`. An address with a backslash does not match itself (checked in SQL: false), so the check stays silent. The builder listed it. It needs a new migration.
6. `services/agents/README.md:256`: still says the adapter retries 429 and 5xx errors. It no longer does unless asked.
7. `services/agents/src/model/openai-compat.ts:138-143`: when a host refuses JSON mode, one booked step still sends two requests. The first is a 400, which hosts do not normally bill, and the host is remembered after that. The new comment "caller books one" is not quite true. Fix the comment, or book the second request.
8. `apps/api/src/modules/ask/test/level1.test.ts:153`: "with every free host at its limit" fails here and on untouched `main`: no host is called. Until it is mended, no passing test shows this route moving from one free host to the next.
9. `services/discovery/src/discovery/optout.py:60-67`: the discovery fetcher has the same spelling gap for accents and backslashes (run: `café` and `a\b` are both read). It handles `/bar/?r=1` correctly. This is outside this branch, but it is the same must.

## The four items

| Item | Result |
| --- | --- |
| Speech-to-text minimum | Correct. The booking and the recorded cost both use the larger of the note's length and the host's minimum. The setting is read the same way in both places. A failed call keeps its booking. |
| Retries in the model adapter | Correct. The default is now one request. The free-host chain already used none. The bake-off asks for 2, on hosts priced at 0. No other code builds this adapter. |
| Opt-outs with pattern signs | `_` and `%` are correct. The rest is finding 1. |
| Settle error | Correct in `paid.ts` once the step has started. The step's error is thrown, both settles run and a failed one is logged. See findings 3 and 4. |

## Checks run

The database was a throwaway local Postgres 16 with PostGIS and pgvector 0.8.0. All 132 migrations applied, with stand-ins for the hosted roles and the auth, storage, realtime and vault schemas. It is not the hosted Postgres.

- The four new API test files: `Test Files  4 passed (4)` / `Tests  9 passed (9)`
- `ask.test`: `Test Files  1 passed (1)` / `Tests  33 passed (33)`
- `level1`: `Test Files  1 failed | 1 passed (2)` / `Tests  1 failed | 16 passed (17)`
- `going-out`, `tilly-picks`: `Test Files  2 passed (2)` / `Tests  9 passed (9)`
- `catalog-search`, `find-things`: `Test Files  2 passed (2)` / `Tests  24 passed (24)`
- `source-label`, `unknown-hours`: `Test Files  2 passed (2)` / `Tests  8 passed (8)`
- `main` alone, `level1` and `source-label`: `Test Files  1 failed | 2 passed (3)` / `Tests  1 failed | 17 passed (18)`. The same test fails.
- Agents, whole suite in two halves: `Tests  1717 passed (1717)` and `Tests  447 passed (447)`
- Do the new tests catch the old faults? Yes. On `main`'s code: `Tests  8 failed | 1 passed (9)` for the API files (the one pass checks behaviour that did not change) and `Tests  1 failed | 19 passed (20)` for the adapter file.
- `tsc --noEmit`: clean in `apps/api` and `services/agents`. ESLint on every changed TypeScript file: clean.
- Not run: the rest of the API suite, the database test packages, and any real model, speech or web host.

## For the merge

The reviewed branch's full name breaks decision 146. Rename it when it lands, as its hand-over also asks.
