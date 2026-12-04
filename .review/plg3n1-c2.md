# plg3n1 targeted check 2: fixw (home-safe notice never on WhatsApp)

Check: 2
Fixed: 1
Still open: 0
Tests: pending (draft, written before the test run)

Reviewer: fresh session, Opus 5.5, effort high. Scope: `git diff c91b3fb0 oracle/plg3n1` (fixw commit bb288b20) only.

## What fixw changed

- `services/notify/src/catalogue.ts:155`: `night_home_safe` row, `whatsapp: "day_of"` to `whatsapp: "never"`. Nothing else in the row.
- `services/notify/test/config-catalogue.test.ts:128`: expectation `"day_of"` to `"never"`.
- `services/notify/test/policy.test.ts:256-260`: new case. Plan `booked` tonight gives `send`, `push`, `fallback: null`; `devices: 0` gives `no_channel`.
- `.handover/plg3n1-fixw.md`: the builder's hand-over.

## Findings

1. No path routes a home-safe notice to WhatsApp. Confirmed by reading.
   - `services/notify/src/policy.ts:213-219`: `waForType` is true only for `day_of`, `guest` or `ideas_opt_in`; for `never` it falls to `ideasOnWhatsApp`, which needs `def.whatsapp === "ideas_opt_in"`. So `canWhatsApp` is false.
   - `policy.ts:223-226`: channel is WhatsApp only when `canWhatsApp`. `policy.ts:260`: fallback is WhatsApp only when `canWhatsApp`. Both are shut.
   - `services/notify/src/service.ts:254` and `:302`: delivery goes to WhatsApp only on `d.channel === "whatsapp"` or `d.fallback === "whatsapp"`, both from `decide`. A retry re-runs `decide` on the next claim.
   - No override: `services/notify/src/config.ts` (`configFrom`) reads no per-type WhatsApp setting from app_config; `notify.thursday_whatsapp` only feeds `ideas_opt_in`. User prefs (`notification_prefs.whatsapp`) can only switch WhatsApp off, never on, for a type.
   - Other producers: the only producer is `apps/api/src/modules/night/routes.ts:53`, which inserts a `night_home_safe` row into `public.notifications` and sends nothing itself. No WhatsApp template or direct send for home-safe exists in `apps/api/src/modules/whatsapp` or `services/whatsapp` (grep for `home_safe`/`home safe`).
   - `home_safe` (the reminder to the person who went home, `catalogue.ts:151`) was already `never`.
2. No other catalogue row changed. `git diff c91b3fb0 oracle/plg3n1 -- services/notify/src/catalogue.ts` shows one line out, one in, the `night_home_safe` row.
3. The new policy case would fail with `"day_of"`: the neighbouring `plan_reminder` case (also `day_of`, same `tonightPlan("booked")`, same default facts) gives `fallback: "whatsapp"`, so `night_home_safe` on `day_of` would give `fallback: "whatsapp"` and, with no device, `channel: "whatsapp"` instead of `no_channel`. Tried in the working tree: see Tests.
4. No secrets, client data or unrelated changes. The fixture names in tests are made-up first names already in the repo.
5. "api config-catalogue test": confirmed there is no such file under `apps/api`. The config-catalogue test is `services/notify/test/config-catalogue.test.ts`; the apps/api test that walks the catalogue is `apps/api/src/modules/whatsapp/test-offline/notify-templates.test.ts` (it checks every type not on `never` has a WhatsApp template, and every type without one stays on `never`).
6. `services/notify/README.md:95-97` already says `night_home_safe` is "push only for now, because the WhatsApp worker has no template for it yet": the doc now matches the code.

## Tests

(pending)

## Still open

None.
