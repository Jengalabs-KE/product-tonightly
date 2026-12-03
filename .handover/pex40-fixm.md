Status: blocked (kit part done; one web test fails because of a file outside my list)
Model and effort I ran as: sonnet, medium
What I did: Resolved all 10 blocks (ExploreParts.tsx 7, exploreStories.tsx 2, index.ts 1). Every block kept the HEAD (pex40) side: main had no export, prop or name that HEAD lacks.
Dropped from main: only `personal: true` on the sample taste reason (the code already makes it personal).
Files changed: packages/ui-web/src/explore/ExploreParts.tsx, packages/ui-web/src/explore/exploreStories.tsx, packages/ui-web/src/index.ts
Wiring files touched: packages/ui-web/src/index.ts (keeps PUBLIC_REASON_CODES, isPersonalReason, safeHref, shownReasons, sourceText and everything main exported)
Tests run and result:
- ui-web typecheck: pass
- ui-web lint: pass
- ui-web test: pass. Test Files 12 passed (12), Tests 1075 passed (1075)
- ui-web build: pass
- ui-native explore.test.tsx + exploreCard.test.tsx: pass. Test Files 2 passed (2), Tests 239 passed (239)
- web typecheck: pass (after `pnpm --filter @tonightly/fixtures --filter @tonightly/geo --filter @tonightly/payments run build`; their dist was missing)
- web explore vitest: FAIL. Test Files 1 failed | 2 passed (3), Tests 1 failed | 113 passed (114)
  Failing: app/(consumer)/explore/explore.test.tsx > "the personalisation switch stays off" (line 467).

Self-check against the brief:
- No conflict markers: yes (git grep prints nothing).
- pex40 behaviours: yes (ui-web explore.test.tsx and exploreCard.test.tsx pass; no snapshot changed).
- main's index.ts exports kept: yes (the HEAD line is a superset).
- Web Explore page works with the merged kit: typecheck passes, 113 of 114 explore tests pass; one fails, see below.
- No test deleted or weakened: yes, no test file touched.

Known limits: none in the kit.
What is left or risky: The one web failure is outside my file list, so I did not fix it.
  Cause: apps/web/app/(consumer)/explore/ExploreCard.tsx:60 renders `<WhySheet ... personalised={PERSONALISED} shared={SHARED} />` with no `onPersonalisedChange`. pex40's rule shows the switch only with a listener and `shared === false`, so the switch is now hidden. main's old copy always drew it.
  Exact change needed: in ExploreCard.tsx pass an `onPersonalisedChange` handler to WhySheet (a no-op such as `onPersonalisedChange={() => undefined}` keeps the switch off and read-only, as the test expects), and make sure SHARED is `false` there. Or, if the product wants the switch hidden on the web for now, change the test at explore.test.tsx:465 instead. That is Nilay's call.
Blocked on: the web fix above (apps/web is not in this part's file list).

## Founder said
nothing
