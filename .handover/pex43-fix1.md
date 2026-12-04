# pex43 fix1 hand-over

Status: finished
Model: sonnet, effort: medium

## What I did per finding

Finding 1 [major] (Ask heading broke the F-2 spec): the heading said "Tilly’s pick" (curly apostrophe). The F-2 spec
looks for "Tilly's pick" (straight). I changed the heading in `apps/web/app/(consumer)/ask/page.tsx` back to a
straight apostrophe. First I changed `apps/web/test/ask-page.test.ts` (two places) to expect the straight form
(`Tilly&#x27;s pick` in server HTML) and saw it fail. Then I fixed the page and it passed.

## Tests

- `vitest run test/ask-page.test.ts test/ask-tilly.test.ts`: Test Files 2 passed (2), Tests 56 passed (56).
  Before the fix: 1 failed, 22 passed in ask-page.test.ts.
- eslint on `app/(consumer)/ask` and `test/ask-page.test.ts`: no output (clean).
- `tsc --noEmit` in apps/web: no error in any ask file. It still reports errors in other files
  (`areas.ts`, `squareup-action.ts`: `@tonightly/payments` not built here). These are not from this change.
- I built `packages/ui-web` (`pnpm run build`) so the tests could run. The `dist` output is not committed.

## What is left

- The rest of the finding names other F-2 spec lines that still disagree with the new page:
  `apps/web/src/consumer/e2e/specs/f02-home-and-ask.spec.ts` lines 24-52 expect "My pick: ", a link named
  "Directions to ...", and "Nothing in our listings matches all of that yet." That file is outside this part's
  list, so I did not touch it. Change needed: rewrite those lines to Tilly's answer (cards with a source line,
  "Directions" link only when the API sends a directions action, and the no-results message from the API), then run
  f02, weight and lowend-layout against the real API (needs a running API and browser; not run here).
- Findings 2 and later (minor) were not in this brief.

## Founder said

(nothing typed in this session)
