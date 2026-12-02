Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed both majors from .review/plsearch-r1.md. Finding 2 (travel wording, web and mobile) is copied in from fix1 (claude/plsearch-fix1-a1-23vf8f) and committed fresh. Finding 1: added the phone route `apps/mobile/app/search.tsx` and a "Search with filters" button on the Explore tab.
Files changed: apps/mobile/app/search.tsx (new); apps/mobile/app/(tabs)/explore.tsx; apps/mobile/src/features/search/SearchEntry.tsx (new), index.ts, __tests__/route.test.tsx (new), SearchScreen.tsx and __tests__/screen.test.tsx (from fix1); apps/web/app/(consumer)/search/{SearchView.tsx,load.ts,model.ts,search.test.tsx} (from fix1); .handover/plsearch-fix2.md

| Finding | Change | Test |
|---|---|---|
| 1 major: no way into phone search | `app/search.tsx` exports `SearchScreen`; Explore tab shows `SearchEntry`, which pushes `/search` | mobile `route.test.tsx`: route default export is the screen and renders; the button calls `router.push("/search")` |
| 2 major: "N min away" measured from city centre | From fix1: web and mobile word travel by where it is measured ("from the city centre", area name); Right Now note says "of the city centre" or "of you" | web `search.test.tsx` (new `from: "city"` case, 20 tests); mobile `screen.test.tsx` updated |

Tests run and result:
- `pnpm --filter @tonightly/mobile test`: pass. `Test Files 25 passed (25)`, `Tests 410 passed (410)`
- `pnpm --filter @tonightly/mobile typecheck`: pass (0 errors)
- `pnpm --filter @tonightly/mobile lint`: pass (no output)
- web search tests (`vitest run -c "app/(consumer)/search/vitest.config.ts"`): `Test Files 1 passed (1)`, `Tests 20 passed (20)`
- Web typecheck and lint not re-run: the web files are fix1's unchanged copies, and I added nothing to web.
- Note: in this container the workspace packages had to be built first (`pnpm run build` in analytics, geo, fixtures, huddle-engine, tokens, ui-web); turbo's build failed with "Exec format error". No repo files changed because of this.

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: no blockers; major 1 and 2 are in the table with tests.
- No file outside the list changed: `git diff --stat 0300fc3..HEAD` shows only the files listed above, all inside the allowed paths.
- Hand-over says `Status: finished` and is pushed: this file.
Known limits: The Explore button floats bottom-right and was not looked at on a device. The route test mocks the screen; the screen itself is covered by the existing 17+ screen tests. Minors (3 to 12) were not fixed, as the brief says.
What is left or risky: Minors 3 to 12 remain. Explore still runs its older search inside the tab; the new one opens from the button.

## Founder said
nothing
