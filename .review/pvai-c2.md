# pvai check, round 2

Round: 2
Blockers: 0
Majors: 0
Minors: 8 (4 about this fix, 4 carried over or outside it)
Tests: fail (1 API test fails, `level1`, and it fails the same way with `main`'s code. Every other test run passes on a clean database.)

Reviewed: the pvai-fix1 branch (`pvai-fix1-uxdoev`) at ec1f08b0e, against `origin/main` 06399e11c. The branch already holds that `main`, so the local merge changed nothing. Nothing was pushed from it.

**Verdict: the blocker and the major are both closed.** The branch can land. The minors can follow.

| Round 1 finding | Now |
| --- | --- |
| Blocker 1: some opted-out addresses are still read | **Closed.** Every row of the round 1 table is refused, with no request sent. |
| Major 2: a failed Take draft is charged nothing | **Closed.** A call that failed after it was sent keeps its estimate. The cap stops the retries. |
| Minor 3: a failed release hides the first error (`paid.ts`) | Closed |
| Minor 6: README on retries | Closed |
| Minor 7: second request when JSON mode is refused | Closed as a comment. The second request is still not booked. |
| Minor 9: the same spelling gap in discovery | Closed |
| Minors 4, 5 and 8 | Still open, as the builder says (see 5, 6 and 7 below) |

## How I checked the blocker

I wrote 92 pairs of my own: an opt-out as staff might type it, and a page. The opt-outs cover accents, spaces, escapes, letter case, ports, queries, stars, web-coded names and paste mistakes. Each pair ran three ways, with a stand-in for the web and made-up sites:

1. The Ask's real page reader with the new comparison.
2. The same reader through the API and a database, with the opt-out added by the admin console's own function. The old check from `main` ran beside it. Seven pairs do not count here: the console refuses three as too short, and my made-up site names broke four accent or wide-letter pairs. Those four passed in the first way.
3. Discovery's real fetcher. I also compared its old and new opt-out lists.

- Normal ways of typing an address now block the page in both services. "Refused" means no request was sent, not even for robots.txt.
- A redirect from an open page to an opted-out page is refused at the second step, in both services.
- 10,000 opt-outs take about 45 ms per check in the Ask. That is fine at today's size.
- What still gets through is in minors 1 and 2. All but one of those cases got through on `main` too.

## How I checked the major

I sent one Take draft through the real route and model adapter for each kind of failure, with a stand-in host. The table shows the charge as a share of the estimate. The person's month, the daily breaker and the run's record agreed in every row but one (see below).

| What the host did | Charged |
| --- | --- |
| Dropped the call, timed out, or broke off mid-answer | 1.00 |
| Answered 400, 401, 429 or 500 | 1.00 |
| Answered 200 with something that is not JSON | 1.00 |
| Refused JSON mode, then dropped the second request | 1.00 |
| Answered 200 with an empty, broken or wrong-shaped draft | the answer's own cost |
| Answered 200 with a good draft | the answer's own cost |

- The builder's test of 5 tries with a cap of 2.5 drafts passes: 2 requests sent, 2 estimates kept.
- The odd row: if the host's whole answer is the word `null`, the person gets a server error and no run is recorded. The estimate is still kept in the month and the breaker. By reading, `main` fails there too.

## Is anything allowed before now wrongly blocked?

**Yes, in one case, in the Ask only.** See minor 3. In discovery I found none in my pairs. Near misses stay open in both services: a longer name that starts the same, another site whose name ends the same, the site's front page, and a page of the same name in another folder.

## Minors: this fix

1. **An opt-out that cannot be read is ignored, and nobody is told.** `services/agents/src/live/opt-out.ts:41-54`, `services/discovery/src/discovery/optout.py`. If staff paste an address with quotes or brackets round it, a hidden character, a doubled or half-typed `https://`, or two addresses in one box, the opt-out is saved and blocks nothing. `main` did the same. One case got worse: a domain opt-out with an impossible port number worked in the Ask on `main` and now blocks nothing there. Fix: have the console refuse what cannot be read as one web address, strip hidden characters, and log any stored row that cannot be read.
2. **The two services do not follow quite the same rules, though both files say so.** Discovery tidies "up one folder" steps after it reads the escapes. The Ask's reader does not, so it misses some rare spellings that discovery refuses. Also, a `*` straight after a word covers that page and what is under it, not other pages that start with the word. Fix: add the same step to `plainPath`, share one list of test cases between the two, and say what `*` means on the console.
3. **An opt-out for one page can now close a whole site in the Ask.** When the page's address is only a query or a `#` part after the site name (`https://site.example/?event=12`), the opt-out now covers every page of the site. On `main` it blocked nothing in the Ask. Discovery already worked this way. The builder lists it as a limit. It can happen with no staff choice: discovery's takedown of one item saves that item's ticket link as an opt-out (`store.py:653-658`), and the Ask reads that list. Fix: compare the query when the path is empty, or have the console and the takedown command ask before they save one.
4. **A draft can be charged when no request was sent.** `services/agents/src/review/helper.ts:199-204`. With the free-host chain, when every host is resting after a limit, the chain gives the same error as a failed call. Run: 4 drafts, 2 requests in all, both for the first draft, and 4 estimates charged. The hand-over says an unsent call costs nothing. This errs on the safe side, and 10 drafts a day at about US$ 0.0005 is small against the US$ 0.50 month. The finder already did the same. Fix: have the chain say when it sent nothing.

## Minors: carried over or outside this fix

5. `services/agents/src/finder/router.ts:511-536`: the finder's own `paidStep` still has the settle fault. It needs an owner.
6. `supabase/migrations/20261207121100_pex_01_activities.sql:756-761`: the nightly opt-out check still uses `ilike`. It needs a new migration.
7. `apps/api/src/modules/ask/test/level1.test.ts:153`: "with every free host at its limit" still fails, on this branch and with `main`'s code.
8. `services/gmaps/tonightly_gmaps/job.py:421-439`: the maps reader has its own opt-out check, which looks for the typed text inside the place's website. By reading, it has the same spelling gap. The builder lists the other jobs' checks as not looked at. They need one shared rule.

## Checks run

The database was a throwaway local Postgres 16 with PostGIS and pgvector 0.8.0, all 132 migrations, and stand-ins for the hosted roles and schemas. It is not the hosted Postgres.

- Ask, first half (`ask.test`, `going-out`, `settle-error`, `stt-minimum`, `source-label`, `tilly-*`): `Test Files  7 passed (7)` / `Tests  57 passed (57)`
- Ask, second half (`level1*`, `optout-signs`, `retry-budget`, `catalog-search`, `find-things`): `Test Files  1 failed | 5 passed (6)` / `Tests  1 failed | 56 passed (57)`
- Other API tests that use the Ask: `ask-rungs`, `pitches-candidates`, `plans-repick-asks`: `Test Files  2 passed (2)` / `Tests  8 passed (8)`. `plans-lifecycle`, `guest-pitch-ask`, `night-ask-home-safe`: `Test Files  1 failed | 2 passed (3)` / `Tests  3 failed | 52 passed (55)`.
- Those 3 failures are in `guest-pitch-ask`, on a database other tests had used. On a clean one it passes: `Tests  21 passed (21)`. With `main`'s code on a used database it fails too (2 tests). It is not this branch.
- Agents, whole suite: `Test Files  47 passed (47)` / `Tests  2192 passed (2192)`
- Discovery, whole suite: `1551 passed, 140 skipped`. Nine files again with a database: `482 passed, 1 skipped`. A first run had 15 failures because my stand-in left out a permission. `main`'s code failed the same 15.
- Venue crawl, whole suite with a database: `171 passed`
- `tsc --noEmit` is clean in `apps/api` and `services/agents`. ESLint is clean on every changed TypeScript file.
- Do the new tests catch the old faults? Yes. With `main`'s code: 14 of 14 fail in `optout-signs`, 8 of 9 in the three spend files, 2 of 32 in the two agents files, and discovery's spelling tests fail.
- Not run: the rest of the API suite, the `packages` and `supabase/tests` suites, and any real model, speech or web host.

## For the merge

The reviewed branch's full name breaks decision 146. Rename it when it lands, as its hand-over also asks.
