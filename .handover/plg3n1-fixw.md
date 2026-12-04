Status: finished
Model and effort I ran as: sonnet, medium
What I did: Set `night_home_safe` to `whatsapp: "never"` in the catalogue (nothing else in the row).
Updated the config-catalogue expectation to `"never"`.
Added one policy test: home-safe is push only (`channel: "push", fallback: null`), and with `devices: 0` it is suppressed `no_channel`.

Files changed:
- services/notify/src/catalogue.ts
- services/notify/test/config-catalogue.test.ts
- services/notify/test/policy.test.ts
- .handover/plg3n1-fixw.md

Wiring files touched: none

Tests run and result:
- `pnpm --filter @tonightly/notify test`: pass. `Test Files 11 passed (11)`, `Tests 220 passed (220)`.
- `pnpm --filter @tonightly/api exec vitest run --config src/modules/whatsapp/test-offline/vitest.config.ts notify-templates`: pass. `Test Files 1 passed (1)`, `Tests 4 passed (4)`.
- `pnpm --filter @tonightly/notify typecheck`: pass (`tsc --noEmit`, no errors).
- Setup: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then `tsc -p tsconfig.build.json` in `packages/huddle-engine` and `packages/geo`. Before that setup, one notify suite (phone-link) and the api suite failed only because dependencies/builds were missing, not because of this change.

Self-check against the brief:
- `night_home_safe` has `whatsapp: "never"` and the catalogue expectation says so: the row is edited, and the "night route's queued type is known" test now expects `"never"` and passes.
- A home-safe notice on the day of the Plan is not routed to WhatsApp, first or as fallback: the new policy.test.ts case (plan status `"booked"`, tonight) passes, and `devices: 0` gives `no_channel`.
- Every type routable to WhatsApp has a template again: notify-templates, 4 of 4 pass.
- Nothing else changed: `git status` shows only the three files above plus this hand-over.
- Hand-over says `Status: finished` and is pushed.

Known limits: The task line mentions an "apps/api config-catalogue test". No such file exists under apps/api. The config-catalogue test is `services/notify/test/config-catalogue.test.ts`, and the apps/api test that walks the catalogue is `notify-templates.test.ts`. I ran both. Notify database tests not run (not needed for this part).

What is left or risky: nothing. (Whether the type belongs in the plan's type table, from review finding 4, is not part of this fix.)

## Founder said
nothing
