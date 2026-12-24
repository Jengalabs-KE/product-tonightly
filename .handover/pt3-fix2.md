# pt3-fix2

Status: finished

Model and effort: as the brief set them (effort medium).

## What changed

The one major in `.review/pt3-chk2.md`: the "View as" page could not load once the demo plans existed. A plan of the older kind answers 400, "Guests are for group-loop Plans only", to the guests question, and that stopped the whole list.

- `apps/web/src/consumer/viewas/demoPlans.server.ts`: that one 400 (status and message both matched) is read as "no guests". Any other error still stops the page.
- `apps/web/src/consumer/test/demo-plans-server.test.ts`: a plan that answers that 400 is listed. Another 400, a 404 and a 503 each still stop the page.

The branch was cut from `main`, so the tester-data-loss-fixes branch (715a644c4) was merged into it, with no conflict. It therefore also holds `main` as of 232fbb6a3.

## Tests run

Web: demo plans list, invite, browser keys, view-as helpers, view-as page.

```
 Test Files  5 passed (5)
      Tests  67 passed (67)
```

Web type check (`tsc --noEmit`): exit 0. Lint on the two changed files: exit 0.

The workspace packages the web app imports had to be built first (`pnpm --filter <package> run build`), because turbo could not start the build in this container.

The full suite was not run, as the brief says.

## Done when

The brief has no "Done when" list. Line by line from the task:

- Start from the tester-data-loss-fixes branch: done, by merge.
- Fix the one major exactly as the review says: done.
- With the test it names (a plan that answers 400): done.
- Tests of changed files and neighbours: done, 67 passed.
- Web type check: done, exit 0.
- This hand-over: done.

## Known limits

- The fix matches the API's message text. If `apps/api/src/modules/plans/guests-admin.ts` rewords it, the page stops again, and the web test will not notice because it uses a made-up API.
- The page loader was not run against the real API in this session. The reviewer tried the same fix there and all 8 demo plans were listed.

## What is left

The six minors in the review (findings 2 to 7) are not touched.
