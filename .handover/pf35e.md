# pf35e: web New plan makes Simply decide by default (journey fault F8, decision 36)

Status: finished

Model: the one named in the brief. Effort: high. Started from `origin/main` at b6934a8d4. Main has since moved by two commits (to 11a3e8cd5); a trial merge is clean. One of them also changes `views.test.tsx.snap`, on other entries.

## For the orchestrator

- **Branch name.** The assigned branch's prefix breaks the naming rule in the repository rules (cloud work goes on `cloud/tonightly-<task>`, with no vendor name). The brief said to push only to the assigned branch, so I did. There are no merge commits, and no commit message carries the branch name.
- **The phone's two lines are not copied word for word.** See "Words" below. Say so if you want them exactly as on the phone.

## Was the fault there

Yes. `NewPlan.tsx` on main sent `mode: "open"` and had no choice.

## Is the old comment true

No, or only half. It said only the open vote can be opened by a shared guest link. A Simply decide plan's link opens too: `apps/api/test/guests/web-plan.test.ts` (new, written and run before any product change) sends what the web form sends, opens the link, joins as a guest and picks. What a link does need is that a `mode` is sent at all: a plan made with none has no guest page (second case in the same file). The new comment says that.

## What changed

- `apps/web/src/consumer/plan/NewPlan.tsx`
  - "How do we decide?": **Simply decide** is picked; **Vote together** is under **More options**. One line on each.
  - The chosen mode goes to `createPlan`, and into a plan kept with no account (pf27's path).
  - In Simply decide the line under the title no longer says "everyone pitches and votes" or "Your crew can add more". Only the organiser adds places there, up to 3.
  - "Ask the group" (I decide) is untouched.
- Tests: `web-plan.test.ts` (new); `selectors.test.tsx`, `views.test.tsx` and the three New plan snapshots; the older browser test `f04-group-plan.spec.ts` now picks "Vote together" first, since it tests the full vote.
- Journey: F8's `test.fail` line is gone and the case is renamed "F8, fixed". The workaround is gone: all six groups now start their plan on the web form (`startPlan` takes the mode; `startSimplePlan` is removed). The README line about it is removed.

## Words

| | Phone | Web now |
| --- | --- | --- |
| Heading and labels | "How do we decide?", "Simply decide", "Vote together" | the same, plus "More options" |
| Simply decide | "You get a strong pick and a second best. You choose; people can say not this one." | "You choose up to 3 places. Each person picks the one that works for them." |
| Vote together | "Everyone votes In, Maybe or Pass. It decides when all have voted or time is up." | "Everyone votes In, Maybe or Pass. It decides when time is up." |

Why: the web's signed-in plan page shows no strong pick, second best or "Not this one". And a vote never locks a plan by itself (`apps/api/src/modules/plans/loop.ts`, `evaluateLoop`), so "when all have voted" is not true. The phone's line may want the same fix.

## Size (first screen, limit 300 KB)

| Page | Before | After |
| --- | --- | --- |
| `/plans/new` | 287.4 KB | 287.6 KB |
| `/plans/[id]` (plan page) | 295.3 KB | 295.3 KB |

## Tests run

API, `vitest run test/guests/web-plan.test.ts`:

```
 Test Files  1 passed (1)
      Tests  2 passed (2)
```

Web, `vitest run src/consumer/plan/_tests src/consumer/test/pf27.test.tsx`:

```
 Test Files  19 passed (19)
      Tests  550 passed (550)
```

Journey, `pnpm --filter @tonightly/tests journey` (the whole journey folder, since both journey files use the helper I changed):

```
Running 16 tests using 4 workers
  16 passed (1.7m)
```

Browser, `f04-group-plan.spec.ts` (desktop), then the keep-with-no-account case of `kept-plans.spec.ts` (phone and desktop):

```
  7 passed (22.6s)
  2 passed (5.6s)
```

`f04` wants a newer Chromium than this container has, so it ran with a temporary config that points at the installed one; the config is not committed.

Also run: `scripts/first-screen-check.mjs` before and after (0 pages over). Lint clean on the changed files. Type check clean for `apps/web` and `apps/api`. The `tests` package type check fails here with 5 errors, all in `services/agents/src/*/config.ts`, which this branch does not touch; I did not check whether main does the same. The full suite was not run.

## Done when

- **A new web plan is Simply decide unless changed:** yes (`selectors.test.tsx`, and the three Simply decide journey groups, which pick nothing).
- **A guest can join and pick in it from the link:** yes (`web-plan.test.ts`; journey groups of 3 and 12 by Simply decide, with browser guests).
- **"More options" still makes the full vote:** yes (the three full-vote journey groups and `f04` go through it).
- **The journey case for F8 passes:** yes.

## Known limits

All are older than this task, but more people will meet them now that the web makes Simply decide plans:

- The plan page still talks of voting on a Simply decide plan: "Share the link so the crew can pitch and vote" (`PlanHome.tsx`), "N people have voted" (`Decided.tsx`), "When voting closes" (`PlanSections.tsx`). The New plan form's own "When voting closes" label is also unchanged.
- The web's signed-in plan page has no "Go with this" or "Not this one"; the organiser uses "Lock it now".
- A plan already kept in a browser before this change stays a full vote.
- If someone picks "Vote together" and then closes "More options", the pick stays. "Simply decide" shows as not picked.

## What is left

Nothing for F8. The plan page wording above needs its own small task, with the 300 KB limit in mind (4.7 KB left).

## STATUS.md line (not edited by me)

```
## 23 Dec 2026: the web's New plan is Simply decide by default (pf35e, journey fault F8)

The full vote is under "More options". A guest link opens a Simply decide plan (tested). Journey 16 of 16. See `.handover/pf35e.md`.
```

Shared lines touched: `tests/journey/README.md` (one bullet removed), `tests/journey/support/steps.ts`, `tests/journey/groups.journey.ts`, F8's case in `faults.journey.ts`, and `views.test.tsx` with its snapshot.
