# pxsize2: room on /activity and /plans

Status: finished

Model and effort: the ones the brief names (effort medium). The model is not written here, because this repository names no AI tool.

Founder said: nothing was typed in this session beyond the brief.

## For the lander

- The assigned branch's name breaks the repo's branch naming rule (decision 146). I pushed only there, as told. Do not let the name reach main.
- It stands on `73f414ba8`. No server file, no database step, no new package.
- None of the files of the pieces running beside this one were touched (present.ts, plan page, top bar, AskForm, layout.tsx, front page). `PlansList.tsx` is untouched too.
- `KeptPlans.tsx` was changed: its imports, and what happens when "Add to my account" fails. Its look is the same. pxU1 may meet it there.
- One line has to follow in `present.ts` once pxU1 has landed: see the row "pxsize2 ... present.ts" in `docs/OPEN-ITEMS.md`.

## Sizes, before and after

The size check's own numbers (KB as sent, limit 300, target 275):

| page | before | after |
|---|---|---|
| /activity | 297.6 | 255.4 |
| /plans | 297.6 | 255.5 |
| /me | 294.0 | 252.1 |
| /plans/new | 292.6 | 250.7 |
| /me/want-to-go | 292.2 | 250.4 |
| /sign-in | 266.1 | 224.3 |

67 pages measured before and after. None grew by more than 0.1 KB.

A real browser at phone size, old build and new, on a slowed line (150 ms, 200 KB a second), with a stand-in API and made-up data. All files until the page was quiet:

| page | who | old KB | new KB | layout shift old / new |
|---|---|---|---|---|
| /activity | no account, nothing kept | 448.5 | 400.6 | 0.0004 / 0.0004 |
| /activity | no account, a link kept | 471.2 | 423.2 | 0.0007 / 0.0007 |
| /activity | signed in | 506.0 | 501.4 | 0.0001 / 0.0001 |
| /plans | no account, nothing kept | 449.9 | 401.9 | 0.0004 / 0.0004 |
| /plans | no account, a plan and a link kept | 475.8 | 427.9 | 0.0007 / 0.0007 |
| /plans | signed in, a plan and a link kept | 535.2 | 530.6 | 0.0001 / 0.0001 |

The text was the same in all six, with no page errors.

## What changed

- `src/consumer/kept/lightKept.ts` (new): the rules of a kept plan without the checking library. The pages read the kept plans with it at once, as before, so no row comes later than it did.
- `app/(guest)/_lib/guest/cardLines.ts` (new, beside present.ts): the title and the "Picks close" line of an opened plan link.
- `src/consumer/kept/moverCode.ts` (new): the code that adds a kept plan to an account comes with the API client, not with the page. In the browser check the tap fetched nothing extra.
- `KeptPlans`, `browserPlans`, `useLinkLines`, `linkState`, `NoAccountMe` and `SignIn` use these. The last two were one import each: without it their pages would have grown by up to 0.8 KB; with it they lost 42 KB.

**A slow line, a line that breaks** ("Add to my account", if its code is not here yet): the button is busy. If the download fails, or takes over 20 seconds, the page says "That plan couldn't be added. It's still in this browser. Try again in a moment." and the button works again. Nothing was sent and the plan is not marked as sent. If Plansy was updated meanwhile, the page reloads or asks for a reload, as other calls do.

**No check got weaker.** The API's answers go through the same client and the same guest-card check, both untouched. For plans kept in the browser, `lightKept.test.ts` puts over 3,000 good and bad plans through the schema and the copy and wants the same answer each time. It caught two slips of mine while I built it: the length of a title with emoji, and an id of all capital F.

## Tests run

Whole web app with the size check, once, alone, on the pushed code (`pnpm test` in apps/web):

```
 Test Files  255 passed (255)
      Tests  3349 passed (3349)
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 294.9 KB.
```

Types (`pnpm typecheck`): exit 0. Lint (`pnpm lint`): exit 0.

New tests without their change:

```
callers back to the old ones:   plan-first-load.test.ts (2 new) and keptAdd.test.tsx (3)   Tests  5 failed | 2 passed (7)
lightKept.ts taken away:        lightKept.test.ts          Error: Cannot find module './lightKept'
cardLines.ts taken away:        guest-card-lines.test.ts   Error: Cannot find module '../_lib/guest/cardLines'
```

The 2 that passed are the older plan-page tests. No older test was changed; two were added at the end of `plan-first-load.test.ts`.

## Done when

| line | result |
|---|---|
| /activity and /plans at 275 KB or less | 255.4 and 255.5 |
| Nothing taken from the first screen, no later jump | same text, same layout shift |
| No check of answers weaker, shown by a test | yes, above |
| A test holds each page's first load | yes, one for each page |
| Slow line, broken line: the page says so | yes, 3 tests |
| No new package, no server file, others' files untouched | yes |
| New tests red without their change, older ones none weaker | yes |
| Rows true | two rewritten, one added |
| Sizes and counts here, pushed, no test running | yes |

## Known limits

- The light rules and the two lines are copies. The tests catch a change to an original, but one home would be better (rows in open items).
- The first-load tests read the imports. The size itself is held only by the 300 KB check, not at 275.
- In the browser check the opened link's own look-up gave "Couldn't check just now" in both builds, because the stand-in answer did not fit. Its good answers rest on the older tests.
- No real phone was used.

## What is left

- The biggest pages are now /me/privacy (294.9), /takes (294.6) and /explore (292.5). A row says so.
- The one line in present.ts, above.
