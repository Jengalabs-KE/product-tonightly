Status: finished
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), medium
What I did: Fixed review finding 1 with option (b): `startedLookBackMinutes: 180` and an off-by-default `includeStarted` option on `windowRange`, passed by the three event reads.
Option (a), making `GET /events` match events that overlap the range, is still open.

Files changed:
- apps/web/src/consumer/lib/windows.ts
- apps/web/app/(consumer)/events/page.tsx
- apps/web/app/(consumer)/events/events.test.tsx
- apps/web/app/(consumer)/page.tsx
- apps/web/app/(consumer)/ask/page.tsx
- apps/web/src/consumer/test/lookback.test.ts (new)
- .handover/pex42-fix1.md (new)

Wiring files touched: none

Tests run and result (all through the heavy gate, each with `timeout 900`):
- Before the fix: events config "Tests  5 failed | 5 passed (10)"; lookback.test.ts "Tests  4 failed | 2 passed (6)".
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/events/vitest.config.ts"`: pass, "Test Files  1 passed (1)", "Tests  10 passed (10)"
- `pnpm --filter @tonightly/web test`: pass, "Test Files  22 passed (22)", "Tests  228 passed (228)"
- `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/explore/vitest.config.ts"`: pass, "Test Files  3 passed (3)", "Tests  114 passed (114)"
- `pnpm --filter @tonightly/web typecheck` (`tsc --noEmit`): pass, no output
- `pnpm --filter @tonightly/web lint` (`eslint .`): pass, no output
- Set-up: `pnpm install --frozen-lockfile` added the packages, then exited 1 with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts not run). I approved nothing. Then `pnpm turbo run build --filter=@tonightly/web^...`: "Tasks:    4 successful, 4 total".

Existing expectations changed (events.test.tsx):
- "Tonight during the night asks from now to 05:00, after midnight too", renamed "... looks back 3 hours and ends at 05:00 ...": from 23:30 becomes 20:30; from 02:00 becomes 23:00 the evening before.
- "This weekend asks for ... or from now once it has started", renamed "... looking back 3 hours once it has started": from Saturday 23:30 becomes 20:30. Added a Friday 16:00 case.
- The fake API now keeps only events with start >= from and start < to, as the route does.

Self-check against the brief:
- 21:00 Tonight includes a 20:00 event: events.test.tsx "at 21:00 Tonight still shows an event that started at 20:00".
- Saturday 15:00 weekend includes a 14:00 event: events.test.tsx "on Saturday at 15:00 This weekend still shows ...".
- 12:00 Tonight from 17:00; before Friday 17:00 the weekend from Friday 17:00: lookback.test.ts "Tonight never starts before 17:00" and "the weekend never starts before Friday 17:00", plus events.test.tsx.
- 17:30 asks from 17:00, and after midnight works: lookback.test.ts (17:30, 00:30) and events.test.tsx (17:30, 02:00).
- Ask and home pass the same option; tomorrow and week unchanged (quoted; those two pages have no render test):
  - ask/page.tsx:61 `ask.when === "weekend" ? windowRange("weekend", now, { includeStarted: true }) : ask.when === "tonight" ? windowRange("tonight", now, { includeStarted: true }) : ask.when === "tomorrow" ? windowRange("day", now, { date: cityDay(now, 1) }) : weekRange(now);`
  - page.tsx:42 `api.call("listEvents", { query: { ...windowRange("tonight", now, { includeStarted: true }), limit: 8 } })`
  - page.tsx:43 (unchanged) `api.call("listEvents", { query: { ...weekRange(now), limit: 8 } })`
- Without the option every window is as before: windows.test.ts is unchanged and passes in the web test run; lookback.test.ts "is off by default".
- No file outside the list changed: `git diff --stat origin/oracle/pex42...HEAD` shows only the seven files above.
- Hand-over says finished and is committed. Not pushed: this session's rule is to commit only.

Known limits:
- An event that started more than 3 hours ago and is still on is still missed until the route matches overlaps.
- Tonight and the weekend never reach back before 17:00 (as the brief asks). So an event that started before 17:00 and is still on is not listed under Tonight, even just after 17:00. "Next 7 days" can still show it.
- An event that started within the 3 hours and has already ended is still listed (the read looks at start times only).

What is left or risky: Nilay to say whether to do option (a) as well. Review findings 2 to 9 are not touched. Round 2 review follows.

## Founder said
nothing
