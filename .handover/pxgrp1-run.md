# pxgrp1-run: test run of commit 7b08572ae

Status: finished
Model and effort: sonnet, low
Commit tested: 7b08572ae3355ed3e683bbfc37e151be21d3e172 (detached checkout)
Compared with main: 14a90f3abb1082d7dfda3855242115daf2cd1d0b
What changed: this file only. No code was changed.

## Result in short

- Red on both commits: 2 tests in tests/unit (their contents differ, see below) and the build of services/whatsapp.
- Red once, then green when the file was run alone: 2 tests in apps/api.
- Everything else that ran was green.

## 1. Build and databases

- `pnpm install --frozen-lockfile`: done.
- `pnpm turbo run build` could not start its child processes on this machine ("Exec format error"). Built with `pnpm -r --no-bail run build` instead, without apps/web and the phone app: 13 Done, 1 Failed (services/whatsapp).
- Red on both commits, services/whatsapp build:
  - evals/people-run.ts(4,91): error TS6059: File '<checkout>/services/whatsapp/evals/people-cases.ts' is not under 'rootDir' '<checkout>/services/whatsapp/src'. 'rootDir' is expected to contain all source files.
  - src/people/cli.ts(2,32): error TS6059: File '<checkout>/services/whatsapp/evals/people-run.ts' is not under 'rootDir' '<checkout>/services/whatsapp/src'. 'rootDir' is expected to contain all source files.
- Local stack from nothing (`pnpm db:start`, later `supabase db reset`): 175 steps applied, last 20261224091000. The script's network check failed here, so its local network was created by hand first.
- A database built by apps/api/scripts/test-db.sh: "Built fresh_all from 175 migrations."
- The other way round: `supabase db reset --version 20261224090700` (172 steps), then `supabase migration up`: 20261224090800, 090900, 091000 applied, 175 in all. The same order through test-db.sh also applied cleanly.

## 2. SQL, concurrency, role rights

SQL tests, four copies side by side, normal order:
    Files=21, Tests=1141  Result: PASS
    Files=22, Tests=2678  Result: PASS
    Files=22, Tests=1160  Result: PASS
    Files=22, Tests=1295  Result: PASS
SQL tests on a copy of the database built the other way round:
    Files=87, Tests=6274  Result: PASS
(A first try on copies built by test-db.sh, which has no migration-history table, ended red in five files. That setup was mine, not the repository's, and was replaced by the copies above.)

concurrency-check.sh on a copy (a scratch copy of the script pointed at the copy): 18 ok, 0 FAIL, "All concurrency checks passed."
role-rights.test.mjs: # tests 4, # pass 4, # fail 0, # skipped 0

## 3. apps/api

test/ in four parts, each on its own fresh database, side by side (190 files):
    part 1: Test Files 1 failed | 47 passed (48); Tests 1 failed | 724 passed | 1 expected fail (726)
    part 2: Test Files 48 passed (48); Tests 650 passed | 4 expected fail (654)
    part 3: Test Files 47 passed (47); Tests 804 passed | 2 expected fail (806)
    part 4: Test Files 1 failed | 46 passed (47); Tests 1 failed | 622 passed | 2 expected fail (625)

Module runs:
    ask: 21 passed (21) files, 212 passed (212)
    takes: 11 passed (11), 155 passed (155)
    seen: 2 passed (2), 20 passed (20)
    whatsapp: 12 passed (12), 142 passed (142)
    whatsapp test-offline (with a scratch database for its SQL): 6 passed (6), 53 passed (53)
    freshness: 2 passed (2), 20 passed (20)
    editorial: 1 passed (1), 6 passed (6)
    advisory: 3 passed (3), 39 passed (39)
    consents: 1 passed (1), 31 passed (31)
Types: exit 0. Lint: exit 0.

### Red in apps/api

A. test/submissions/submissions.test.ts > events > from a poster: upload link, ownership, size and type; the poster is read and kept private
    AssertionError: expected [] to include '19a30375-3e87-4463-a2fc-63b5964fbcdf/…'
    at test/submissions/submissions.test.ts:194:52
    expect(env.storage.removed.map((r) => r.path)).toContain(big.poste…

B. test/parties/held-news.test.ts > in any order > 300 random orders with news held on the way: what a guest last heard is what is so, and never more in than places
    AssertionError: [random seed, order of actions and guest record left out: public repository]: expected false to be true // Object.is equality
    - Expected true / + Received false
    at test/parties/held-news.test.ts:452:48
    if (off) { expect(b.off || !b.in, who).toBe(true); continue; }
    The orders are random, so a green run does not show the same order was tried.

Each file once more by itself:
    this commit: submissions 15 passed (15); held-news 17 passed (17)
    main:        submissions 15 passed (15); held-news 17 passed (17)
So neither is red every time. Main was run only this once for these two files, not as part of the whole suite.

## 4. Admin, packages, services

    apps/admin unit: 32 passed (32) files, 374 passed (374)
    apps/admin database: 14 passed (14), 348 passed (348)
    apps/admin claims config: 2 passed (2), 58 passed (58)
    apps/admin collections config: 7 passed (7), 100 passed (100)
    apps/admin browser: 22 passed, claims 4 passed, collections 5 passed
    apps/admin types, lint, build: exit 0
    packages/contracts: 30 passed (30), 379 passed (379); types, lint exit 0
    packages/ranking unit: 21 passed (21), 386 passed (386)
    packages/ranking database: 11 passed (11), 143 passed (143)
    packages/ranking SQL: total 299 checks, 0 failed, 0 files with problems; types, lint exit 0
    services/notify unit: 19 passed (19), 325 passed (325)
    services/notify database: 11 passed (11), 173 passed (173)
    services/notify SQL: total 27 checks, 0 failed, 0 files with problems; types, lint exit 0
    apps/site tests: # tests 63, # pass 63, # fail 0, # skipped 0; build exit 0
    services/agents: 63 passed (63), 3003 passed (3003) (cost-map tests among them); types, lint exit 0

The browser tests needed a scratch config (removed afterwards) that points at the browser installed here.

## 5. Python services

    services/discovery (with database): 2881 passed, 1 skipped (tests/test_trends.py:877: "Postgres only")
    services/venue-crawl (with database): 197 passed
    services/scrapers/allevents: 37 passed
    services/scrapers/meetup: 82 passed
    services/scrapers/nairobi_listings: 74 passed
    services/scrapers/venue-events: 50 passed
    services/warehouse (bin/test.sh): 64 passed; its SQL pass: 87 files, 6586 ok lines, 0 not ok, 0 errors

The warehouse image was built from a scratch copy of its Dockerfile so that it could download through this machine's proxy.
`uv sync` rewrote uv.lock in scrapers/allevents, scrapers/meetup and venue-crawl; the three files were put back.

## 6. tests/unit (root)

    this commit: Test Files 2 failed | 17 passed (19); Tests 2 failed | 170 passed (172)
    main:        Test Files 2 failed | 17 passed (19); Tests 2 failed | 170 passed (172)
    the two files once more, this commit: 2 failed | 11 passed (13), red again
The same two names are red on both. The lists inside differ. Whole messages:

### This commit

```
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  unit/store-age-rating.test.ts > store age rating > lists every screen and notification file that mentions nightlife or drinks
AssertionError: Check the answers in docs/product/27-store-age-rating.md are still true, then update its list: expected [ …(56) ] to deeply equal [ …(55) ]

- Expected
+ Received

@@ -25,11 +25,11 @@
    "apps/web/app/(consumer)/_lib/TakesPanel.tsx",
    "apps/web/app/(consumer)/events/page.tsx",
    "apps/web/app/(consumer)/explore/places-explore.tsx",
    "apps/web/app/(consumer)/explore/v3/ExploreScreens.tsx",
    "apps/web/app/(consumer)/night/_night/card.ts",
-   "apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx",
+   "apps/web/app/(consumer)/search/SearchView.tsx",
    "apps/web/app/(consumer)/search/model.ts",
    "apps/web/app/(consumer)/sitemap.ts",
    "apps/web/app/(consumer)/takes/_lib/compose.ts",
    "apps/web/app/(consumer)/terms/page.tsx",
    "apps/web/app/(guest)/_components/plan/NeedsCard.tsx",
@@ -39,10 +39,11 @@
    "apps/web/app/(venue)/_components/listing/PhotosCard.tsx",
    "apps/web/app/(venue)/_components/takes/TakesPage.tsx",
    "apps/web/app/(venue)/_lib/format.ts",
    "apps/web/app/(venue)/_lib/terms-full.ts",
    "apps/web/lib/categories.ts",
+   "apps/web/src/consumer/kept/lightKept.ts",
    "apps/web/src/consumer/lib/ask.ts",
    "apps/web/src/consumer/lib/collections.ts",
    "apps/web/src/consumer/lib/format.ts",
    "apps/web/src/consumer/lib/structured.ts",
    "apps/web/src/consumer/lib/things.ts",

 ❯ unit/store-age-rating.test.ts:23:114
     21|     expect(files.length).toBeGreaterThan(500);
     22|     const now = files.filter((f) => NIGHT.test(read(f))).sort();
     23|     expect(now, "Check the answers in docs/product/27-store-age-rating…
       |                                                                                                                  ^
     24|   });
     25|

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/2]⎯

 FAIL  unit/visible-name.test.ts > the old name is not shown to anyone > no line of screen text, message, template or store copy says it
AssertionError: expected [ …(4) ] to deeply equal []

- Expected
+ Received

- []
+ [
+   "apps/mobile/src/features/tonight/planHeld.ts:2: export const todayPlanKey = (userId: string) => `tonightly.today.plan.${userId}`;",
+   "apps/web/app/(guest)/_lib/store.ts:89: if (userId && !localStorage.getItem(\"tn.session.v1\")?.includes(userId)) localStorage.removeItem(`tonightly.terms.${userId}`);",
+   "apps/web/src/consumer/me/tillyAnswer.ts:32: const KNOWN = \"tonightly.tilly-known\"; // by the API's clock: \"salt.code@when@+\" for the yes that is sure, \"@-\" for the last no or late yes, \"@=\" for the last a",
+   "apps/web/src/consumer/session/browserKeys.ts:17: const theirs = (k: string) => /^tonightly\\.terms\\./.test(k) && !k.endsWith(`${userId}`) && onLink.includes(`\"${k.slice(16)}\"`);",
+ ]

 ❯ unit/visible-name.test.ts:102:18
    100|       });
    101|     }
    102|     expect(hits).toEqual([]);
       |                  ^
    103|   });
    104|

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/2]⎯


```

### Main 14a90f3ab

```
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  unit/store-age-rating.test.ts > store age rating > lists every screen and notification file that mentions nightlife or drinks
AssertionError: Check the answers in docs/product/27-store-age-rating.md are still true, then update its list: expected [ …(57) ] to deeply equal [ …(55) ]

- Expected
+ Received

@@ -26,10 +26,11 @@
    "apps/web/app/(consumer)/events/page.tsx",
    "apps/web/app/(consumer)/explore/places-explore.tsx",
    "apps/web/app/(consumer)/explore/v3/ExploreScreens.tsx",
    "apps/web/app/(consumer)/night/_night/card.ts",
    "apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx",
+   "apps/web/app/(consumer)/search/SearchView.tsx",
    "apps/web/app/(consumer)/search/model.ts",
    "apps/web/app/(consumer)/sitemap.ts",
    "apps/web/app/(consumer)/takes/_lib/compose.ts",
    "apps/web/app/(consumer)/terms/page.tsx",
    "apps/web/app/(guest)/_components/plan/NeedsCard.tsx",
@@ -39,10 +40,11 @@
    "apps/web/app/(venue)/_components/listing/PhotosCard.tsx",
    "apps/web/app/(venue)/_components/takes/TakesPage.tsx",
    "apps/web/app/(venue)/_lib/format.ts",
    "apps/web/app/(venue)/_lib/terms-full.ts",
    "apps/web/lib/categories.ts",
+   "apps/web/src/consumer/kept/lightKept.ts",
    "apps/web/src/consumer/lib/ask.ts",
    "apps/web/src/consumer/lib/collections.ts",
    "apps/web/src/consumer/lib/format.ts",
    "apps/web/src/consumer/lib/structured.ts",
    "apps/web/src/consumer/lib/things.ts",

 ❯ unit/store-age-rating.test.ts:23:114
     21|     expect(files.length).toBeGreaterThan(500);
     22|     const now = files.filter((f) => NIGHT.test(read(f))).sort();
     23|     expect(now, "Check the answers in docs/product/27-store-age-rating…
       |                                                                                                                  ^
     24|   });
     25|

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/2]⎯

 FAIL  unit/visible-name.test.ts > the old name is not shown to anyone > no line of screen text, message, template or store copy says it
AssertionError: expected [ …(3) ] to deeply equal []

- Expected
+ Received

- []
+ [
+   "apps/mobile/src/features/tonight/planHeld.ts:2: export const todayPlanKey = (userId: string) => `tonightly.today.plan.${userId}`;",
+   "apps/web/app/(guest)/_lib/store.ts:89: if (userId && !localStorage.getItem(\"tn.session.v1\")?.includes(userId)) localStorage.removeItem(`tonightly.terms.${userId}`);",
+   "apps/web/src/consumer/session/browserKeys.ts:16: const theirs = (k: string) => /^tonightly\\.terms\\./.test(k) && !k.endsWith(`${userId}`) && onLink.includes(`\"${k.slice(16)}\"`);",
+ ]

 ❯ unit/visible-name.test.ts:102:18
    100|       });
    101|     }
    102|     expect(hits).toEqual([]);
       |                  ^
    103|   });
    104|

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/2]⎯


```

## 7. Test files

Before: 1428. After: 1428. Same list.

## Done when

- Every count line is in this file: yes.
- Pushed: yes, on the assigned branch.
- No test runs any more: yes; the preview server and test processes started here are stopped.

## Known limits

- apps/web and the phone app were neither built nor tested (another machine).
- packages/ranking's extra run of supabase/tests on its own database, and apps/site's browser and accessibility scripts, were not run.
- Build, browser tests and the warehouse image used the work-rounds named above.
- The assigned branch name does not follow the repository's branch naming rule.

## Left

- Nothing of this task. Nothing was repaired or judged.
