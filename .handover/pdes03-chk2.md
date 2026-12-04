# Hand-over: pdes03 chk2 (targeted check after review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/pdes03-chk2-a1-gjqoil (holds oracle/pdes03 at 914ab02, plus the report and this hand-over)

## Result

Round 2's one major (no `key` means two writes to the same value look unrelated) is fixed by part fix2b on both
twins. `key` is required in the types, the options argument is required in `createOptimistic` and `useOptimistic`,
and the `#n` counter is gone. The RSVP order now ends with screen and server on "yes" and no toast. Round 1's orders
still give the right results. Report: `.review/pdes03-c2.md` (Check: 2, Fixed: 1, Still open: 0, Tests: pass).

## Test output

apps/mobile `timeout 900 npx vitest run src/shell/__tests__/optimistic.test.tsx`:

```
 Test Files  1 passed (1)
      Tests  20 passed (20)
```

apps/web `timeout 900 npx vitest run src/consumer/test/optimistic.test.ts`:

```
 Test Files  1 passed (1)
      Tests  17 passed (17)
```

`pnpm --filter @tonightly/mobile typecheck` and `pnpm --filter @tonightly/web typecheck`: both exit 0, after building
the workspace packages (analytics, fixtures, huddle-engine, geo, ui-web, services/payments). Nothing from the build is
committed.

A scratch script outside the repo ran both real cores through the RSVP order and round 1's orders; results are in the
report.

Note: the first vitest run was started from the repo root by mistake and failed to parse `react-native`; that was the
wrong folder, not the code. The rerun from `apps/mobile` passed.

## Founder said

(nothing)
