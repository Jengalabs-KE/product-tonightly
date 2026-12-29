# pxsize: room on the plan page of the website

Status: finished

Model and effort I ran as: sonnet. The brief asked for high effort; the session does not show me its setting by name.

Founder said: nothing was typed in this session beyond the brief.

## For the lander

- The name of the assigned branch breaks the repo's branch naming rule (decision 146). I pushed only there, as told. Do not let the name reach main: fast-forward, or take the commits over to a branch with a right name.
- No database step. No words on any screen changed.

## What changed

- The plan page's first load: **299.8 KB to 258.3 KB of 300** (the size check as it runs at landing). The limit is still 300, no check was loosened, no new dependency.
- Why it was so big: `Pitches.tsx` and `PlanHeader.tsx` took a few small helpers from files of `@tonightly/contracts` that also build the schemas. That brought every plan schema and the checking library (about 41 KB) into the first load. The API client already brings them later, with its first call.
- Now: the helpers have light copies in `apps/web/src/consumer/plan/lightContract.ts`. `Pitches`, `PlanHeader`, `Decided` and `SwipeView` use them.
- No part of the page was newly moved to load later. So there is no new jump, no new sheet that waits, and the keyboard goes where it went.
- `lightContract.test.ts` holds each copy to its original. `plan-first-load.test.ts` fails, naming the file and the helper, if the schemas come back.
- `docs/OPEN-ITEMS.md`: the row "pxagreed check, #6" is gone; two true rows stand in its place.

## Total download, not only the first load

A real browser drew the plan page signed in, against a stand-in API with a made-up plan, old build and new. Both drew the same text (143 lines), with no page errors. HTML, scripts and styles until the page was quiet:

| old | new, first try | new, as pushed |
|---|---|---|
| 398.4 KB | 410.5 KB | 401.1 KB |

The first try copied only for the first load; the parts fetched beside the plan then each downloaded the schemas again. `Decided` and `SwipeView` use the light copies too now. The 2.7 KB still over is the "I decide" part, which needs helpers that live beside their schemas.

So: the page is up with 41 KB less to fetch. The schemas still come before the plan's data shows, so do not expect the plan itself to show sooner.

## Measure, before and after

The size check's own numbers, before and after:

| page | before | after |
|---|---|---|
| /plans/… (the plan page) | 299.8 | 258.3 |
| /activity | 297.6 | 297.6 |
| /plans | 297.5 | 297.5 |
| /me/privacy | 294.9 | 294.9 |
| /takes | 294.8 | 294.4 |
| /me | 294.0 | 294.0 |

67 pages measured before and after; none grew.

The split below comes from builds with source maps, which add about 0.6 KB to a total. Each file's share of its chunk's compressed size is by its share of the chunk's text, so single lines are close, not exact.

### Before, by package (KB as sent)

| | plan | /activity | /plans | /me/privacy | /takes | /me |
|---|---|---|---|---|---|---|
| react, react-dom (inside next) | 73.8 | 73.8 | 73.8 | 73.8 | 73.8 | 73.8 |
| next | 60.1 | 60.1 | 60.1 | 60.1 | 60.1 | 60.1 |
| packages/ui-web | 45.5 | 50.4 | 50.4 | 51.8 | 52.2 | 50.3 |
| zod | 32.0 | 32.0 | 32.0 | 32.0 | 32.0 | 32.0 |
| stylesheets | 31.3 | 30.6 | 31.3 | 30.6 | 30.6 | 30.6 |
| our website | 29.7 | 24.3 | 23.9 | 29.6 | 28.4 | 21.6 |
| packages/contracts | 10.1 | 10.8 | 10.4 | 0.6 | 3.0 | 9.9 |
| the HTML | 9.2 | 8.1 | 8.2 | 9.0 | 7.2 | 8.2 |
| bundler runtime | 8.5 | 7.9 | 7.9 | 7.7 | 7.8 | 7.9 |
| @swc | 0.2 | 0.2 | 0.2 | 0.2 | 0.2 | 0.2 |
| **total** | 300.4 | 298.2 | 298.1 | 295.5 | 295.3 | 294.6 |

### After, by package

| | plan | /activity | /plans | /me/privacy | /takes | /me |
|---|---|---|---|---|---|---|
| react, react-dom (inside next) | 73.8 | 73.8 | 73.8 | 73.8 | 73.8 | 73.8 |
| next | 60.1 | 60.1 | 60.1 | 60.1 | 60.1 | 60.1 |
| packages/ui-web | 45.5 | 50.4 | 50.4 | 51.8 | 51.6 | 50.3 |
| zod | - | 32.0 | 32.0 | 32.0 | 32.0 | 32.0 |
| stylesheets | 31.3 | 30.6 | 31.3 | 30.6 | 30.6 | 30.6 |
| our website | 29.8 | 24.3 | 23.9 | 29.6 | 28.5 | 21.6 |
| packages/contracts | 0.9 | 10.8 | 10.4 | 0.6 | 3.2 | 9.9 |
| the HTML | 9.1 | 8.1 | 8.2 | 9.0 | 7.2 | 8.2 |
| bundler runtime | 8.1 | 7.9 | 7.9 | 7.7 | 7.8 | 7.9 |
| @swc | 0.2 | 0.2 | 0.2 | 0.2 | 0.2 | 0.2 |
| **total** | 258.9 | 298.2 | 298.1 | 295.5 | 295.0 | 294.6 |

### Before, by our own file (every file of 1 KB or more on any of the six)

| | plan | /activity | /plans | /me/privacy | /takes | /me |
|---|---|---|---|---|---|---|
| pkg:ui-web/dist/icons/phosphor-lite.js | 26.7 | 26.7 | 26.7 | 26.7 | 26.7 | 26.7 |
| pkg:contracts/src/plans.ts | 6.3 | 6.3 | 6.3 | - | - | 6.3 |
| src/consumer/plan/PlanSections.tsx | 5.1 | - | - | 4.7 | - | - |
| src/consumer/plan/kit.tsx | 2.7 | 2.7 | 2.7 | 2.7 | 2.4 | 2.7 |
| pkg:ui-web/dist/art/svg.js | 2.3 | 2.3 | 2.3 | 2.3 | 2.3 | 2.3 |
| pkg:ui-web/dist/v2/tokens.js | 2.3 | 2.3 | 2.3 | 2.3 | 2.1 | 2.3 |
| src/consumer/plan/Pitches.tsx | 2.1 | - | - | - | - | - |
| src/consumer/plan/PlanHome.tsx | 2.1 | - | - | - | - | - |
| pkg:ui-web/dist/components/Huddle.js | 2.1 | - | - | - | - | - |
| pkg:contracts/src/i-decide.ts | 2.0 | 2.0 | 2.0 | - | - | 2.0 |
| pkg:ui-web/dist/components/States.js | 1.9 | 1.9 | 1.9 | 1.8 | 1.8 | 1.7 |
| src/consumer/session/SessionProvider.tsx | 1.7 | 1.7 | 1.7 | 1.7 | 1.7 | 1.7 |
| pkg:ui-web/dist/v2/structure.js | 1.4 | 1.4 | 1.4 | 1.4 | 1.4 | 1.4 |
| pkg:ui-web/dist/v2/base.js | 1.2 | 1.2 | 1.2 | 1.2 | 1.2 | 1.2 |
| src/consumer/lib/format.ts | 1.1 | 1.0 | 1.0 | 1.0 | 1.0 | 1.4 |
| src/consumer/components/Nav.tsx | 1.1 | 1.1 | 1.1 | 1.1 | 1.1 | 1.1 |
| app/(guest)/_lib/guest/contract.ts | 1.1 | 1.1 | 1.1 | 1.1 | 1.1 | 1.1 |
| src/consumer/plan/PlanHeader.tsx | 1.1 | - | - | - | - | - |
| pkg:ui-web/dist/v2/art.js | - | 6.7 | 6.7 | 6.8 | 6.7 | 6.5 |
| app/(consumer)/takes/_components/TakesFeed.tsx | - | - | - | - | 3.7 | - |
| app/(consumer)/seen/_components/SeenPages.tsx | - | - | - | - | 3.6 | - |
| src/consumer/me/Me.tsx | - | - | - | - | - | 3.0 |
| pkg:contracts/src/discovery.ts | - | - | - | - | 2.2 | - |
| src/consumer/plan/KeptPlans.tsx | - | 2.1 | 2.0 | - | - | - |
| app/(consumer)/takes/_lib/compose.ts | - | - | - | - | 2.0 | - |
| src/consumer/plan/PlansList.tsx | - | - | 1.9 | - | - | - |
| src/consumer/activity/Activity.tsx | - | 1.9 | - | - | - | - |
| app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx | - | - | - | 1.9 | - | - |
| app/(consumer)/me/privacy/_parts/PrivacyConsents.tsx | - | - | - | 1.9 | - | - |
| app/(consumer)/me/privacy/_parts/DataRights.tsx | - | - | - | 1.9 | - | - |
| pkg:ui-web/dist/v2/kit3.js | - | 1.4 | 1.4 | 1.4 | 1.4 | 1.3 |
| src/consumer/session/onboarding.ts | - | - | - | 1.4 | - | - |
| src/consumer/activity/model.ts | - | 1.2 | - | - | - | - |
| app/(consumer)/takes/_lib/takes.ts | - | - | - | - | 1.1 | - |
| pkg:ui-web/dist/v2/controls.js | - | - | - | - | 1.0 | - |

Plan page, files gone from the first load: pkg:contracts/src/common.ts 0.6, pkg:contracts/src/coming.ts 0.2, pkg:contracts/src/i-decide.ts 2.0, pkg:contracts/src/plans.ts 6.3.
New: src/consumer/plan/lightContract.ts 0.4.

## Tests run

Whole web app and the size check (`pnpm --filter @tonightly/web test`), on the pushed code:

```
 Test Files  234 passed (234)
      Tests  3122 passed (3122)
First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 297.6 KB.
```

Types (`pnpm typecheck` in apps/web): exit 0. Lint (`pnpm lint` in apps/web): exit 0.

New tests without their change:

```
four changed files back to the old ones:  plan-first-load.test.ts   Tests  2 failed (2)
lightContract.ts taken away:              lightContract.test.ts     Error: Cannot find module './lightContract'
```

No older test was changed. No test still runs.

## Done when

| line | result |
|---|---|
| Measured before any change, by package and by our own file, plan page and next five | done, tables above |
| Plan page at 285 KB or less | 258.3 KB |
| Limit stays 300, no check loosened, no new dependency | yes |
| Nothing a person sees gets worse | nothing newly loads later; same text drawn before and after |
| No to Tilly, terms step, block hold from the first moment | their files are untouched and load as before |
| Each new test red without its change | yes, above |
| Rows closed and written | done |
| Counts in this file, pushed, no test running | done |

## Known limits

- The browser check used one state (the organiser of an open plan), a stand-in API and no slow network or real phone. Other states rest on the view tests.
- The guard test reads the website's own imports from the plan page's files and a named list of later parts. A new later part must be added to that list by hand.
- The copies are a second home for those helpers. The test catches a change to the original, but one home would be better (row in open items); it means editing packages/contracts, which was outside this task's files.

## What is left

- /activity (297.6) and /plans (297.5) have about 2.4 KB left. They carry the schemas for another reason (kept plans); a row in open items names the files.
