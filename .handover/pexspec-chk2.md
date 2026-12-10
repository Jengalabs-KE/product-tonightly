# Hand-over: pexspec chk2 (targeted check after review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/pexspec-chk2-a1-rydix6 (holds oracle/pexspec at 370503ce)

## Result

Report: `.review/pexspec-c2.md`. Check 2, Fixed: 1, Still open: 0, Tests: pass.

Round 2 finding 1 (major, bars that are only places drop out of bar searches) is fixed by part fix2b. Spec lines 54 to 57 now return a bar once: as the thing to do when one is live, else as the place. `rooftop_bar` narrows to rooftops, and Ask 7 (line 736) sends `kinds: [activity, place]`. Nothing else in the spec contradicts this.

Two minor gaps sit next to the fix; neither reopens the major (details in the report, answers 3 and 4):
- The fields table has no place-category field, so a bar thing to do with no place row cannot be tagged `drinks-rooftops`.
- The spec does not say whether the kind `Bars and clubs`, sent as a category, also matches bars with no thing to do.

## Tests run (targeted only, no GitHub Actions)

`pnpm install --frozen-lockfile --filter @tonightly/tests... --filter .`: installed 236 packages, then exited 1 with `ERR_PNPM_IGNORED_BUILDS` (esbuild build scripts ignored). The tests below ran fine without them.

`cd tests && timeout 900 pnpm exec vitest run unit/explore-spec-bars.test.ts` on `370503ce`:

```
 RUN  v5.1.2 /home/user/product-tonightly/tests


 Test Files  1 passed (1)
      Tests  7 passed (7)
   Start at  11:03:08
   Duration  114ms (transform 61%, import 22%, tests 10%, worker 6%)
```

The same test with the old spec from `5b0bb6b7` put back for one run (restored afterwards, not committed):

```
 Test Files  1 failed (1)
      Tests  5 failed | 2 passed (7)
```

`pnpm exec tsc --noEmit` in `tests/`: no output, exit 0.
`pnpm exec eslint unit/explore-spec-bars.test.ts` in `tests/`: no output, exit 0.

## Founder said

Nothing.
