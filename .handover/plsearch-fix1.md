Status: blocked
Model and effort I ran as: sonnet, medium
What I did: Fixed major 2 (travel wording on web cards and Right Now notes on web and mobile). Major 1 not fixed: it needs files outside this part's list.
Files changed: apps/web/app/(consumer)/search/{model.ts,load.ts,SearchView.tsx,search.test.tsx}, apps/mobile/src/features/search/{SearchScreen.tsx,__tests__/screen.test.tsx}, .handover/plsearch-fix1.md

| Finding | Change | Test |
|---|---|---|
| 2 major | `travelText` in web model.ts: "8 min from the city centre" or "8 min from Westlands" (area chip); `toCard` takes the area. Right Now note says "within about 30 minutes of the city centre / <area>" on web, and "of you / the city centre" on mobile (mobile never shows card travel). | web `travel wording` (from: "city" and area case); mobile screen test checks the note says "of the city centre" |
| 1 major | NOT done (see Blocked on) | none |

Tests run and result:
- web search tests (`vitest run -c "app/(consumer)/search/vitest.config.ts"`): pass, `Tests 20 passed (20)`
- mobile `pnpm --filter @tonightly/mobile test`: pass, `Test Files 24 passed (24)`, `Tests 408 passed (408)`; mobile typecheck clean
- web typecheck: fails only in src/consumer/plan/squareup-action.ts (`@tonightly/payments` not built here; turbo binary will not run on this container, same errors without my change). Lint (eslint .) ran clean for both.
- Not run: `pnpm --filter @tonightly/web test` full (not needed for the touched files).

Self-check against the brief:
- Each blocker/major has a fix and test: major 2 yes; major 1 no.
- No file outside the list changed: true (git diff --stat shows only the files above).
- Hand-over pushed: yes, but status is blocked.

Known limits: only blocker/major fixed, minors 3-12 left untouched on purpose. Mobile card travel text is not shown, so only its note changed.
What is left or risky: finding 1.
Blocked on: finding 1 needs `apps/mobile/app/search.tsx` (`export { SearchScreen as default } from "@/src/features/search";`) and a link from Explore or Tonight, plus a render test. Those are outside "Files this part may touch" and the brief forbids it. Needs the part's file list widened (the review itself says so). Looked in: the brief's file list, apps/mobile/app/ (no search route).

## Founder said
nothing
