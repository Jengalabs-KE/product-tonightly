Check: 3
Fixed: 1
Still open: 1
1. [open] 1 apps/api/src/modules/ask/test/helpers.ts:40 (preliminary, Ask suite run pending) Code read: helpers switch a made-up model host on by default (`TILLY_MODEL_PROVIDER: "http"`, base URL `http://model.invalid/v1`), so `level1Route` picks "model" for the paid-path tests; the fixture model is passed as `o.model` and wins over `live.model` (runtime.ts `model: o.model ?? live.model`). No-key cases pass `noModelKey: true` and get `env: {}`. No assertion changed in ask.test.ts (diff is the `reset` signature and one call at :198). Waiting on my own Ask suite run.
2. [fixed] 2 apps/api typecheck `pnpm --filter @tonightly/api typecheck` exit 0 here (`$ tsc --noEmit`, no errors). Database suite run pending.
Tests: pending
