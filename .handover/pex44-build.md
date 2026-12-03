Status: started

In progress (not finished, not blocked). This is a progress push asked for by the kit check below.

Model and effort I ran as: fable, high

Done so far (typecheck of `@tonightly/agents` passes; tests not yet re-run):
- `util/clock.ts`: city time from an IANA time zone; older names and call shapes kept.
- `finder/explore.ts` (new): the Explore request and reply (strict), the day parts and windows, one bounds constant.
- `finder/query.ts`: `resolveWindow` now takes its hours from the Explore windows; `toExploreRequest`.
- `finder/rules.ts`: day parts, with kids, outdoors and indoors, free, date idea, things to do, in three languages.
- `tools/interfaces.ts`, `types.ts`, `tools/mocks/index.ts`: `find_things` and its fixture mock (25 things to do, 2 with no source).

Still to do: the finder (`router.ts`), the API seam (`catalog.ts`, `runtime.ts`), the 80-Ask eval suite, the new tests, older expectations, full test run.

## Founder said
- 2026-12-03 14:41 UTC (typed in this session; it reads as the orchestrator's kit check, written here word for word): "Kit check: no new commit on your branch for 10 minutes. Push your work and your hand-over now (Status: finished or blocked), then, if your brief has a Next: list, go on with its next item."
  What I changed because of it: I committed and pushed the work so far at once, with this hand-over. The work is neither finished nor blocked, so the status line stays `started` and says so; I carry on and will push after each step from here.
