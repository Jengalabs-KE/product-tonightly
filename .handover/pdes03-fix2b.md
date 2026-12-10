Status: finished
Model and effort I ran as: sonnet, medium
What I did: Made `key` required in `OptimisticOptions` and the options argument required in `createOptimistic` and `useOptimistic`, on both twins. Removed the `#n` counter and updated the doc block (every caller names which writes are to the same value; a single-value screen passes `() => "rsvp"`).
Added the RSVP case (maybe, then yes; yes saves, maybe fails late: screen shows yes, no toast) and `@ts-expect-error` checks per twin. Saw the mobile typecheck fail before the fix ("Unused '@ts-expect-error'"), pass after.
Files changed: apps/mobile/src/shell/optimistic.ts, apps/web/src/consumer/lib/optimistic.ts, apps/mobile/src/shell/__tests__/optimistic.test.tsx, apps/web/src/consumer/test/optimistic.test.ts, .handover/pdes03-fix2b.md
Wiring files touched: none
Tests run and result:
- apps/mobile `vitest run src/shell/__tests__/optimistic.test.tsx`: pass, 20 of 20
- apps/web `vitest run src/consumer/test/optimistic.test.ts`: pass, 17 of 17
- `pnpm --filter @tonightly/mobile typecheck`: pass; `pnpm --filter @tonightly/web typecheck`: pass (after building the workspace packages, nothing from the build committed)
- lint of both apps: pass
- Install stopped only on "Ignored build scripts" after linking; I went on.
Self-check against the brief:
- `key` required on both twins, leaving it out does not compile: done (the `@ts-expect-error` lines, both typechecks).
- Same value, older fails after newer succeeds: screen and server agree, no toast: done (new RSVP case in each twin).
- Different keys never touch each other: done (the two old no-key cases now use distinct keys, assertions unchanged).
- Doc block on both twins says every caller names which writes are to the same value: done.
- No `#` counter: done. `grep -n "runs"` finds only the word in a comment ("read when a write runs"), no counter.
- Callers: no `useOptimistic` or `createOptimistic` caller exists in `apps/` outside the two helpers and their tests.
Known limits: The failing-first commit holds only the tests; the typecheck failed there, as intended.
What is left or risky: Round 2 findings 2 (Undo against a newer write, minor) and 3 (an old README note, low) are not in this part and are untouched.

## Founder said
nothing
