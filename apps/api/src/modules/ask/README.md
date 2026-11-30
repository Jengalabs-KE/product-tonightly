# ask (owned by B28)

Empty on purpose. B28 (Tilly go-live) puts `POST /ask` and Tilly chat here, on top of `services/agents`.

- Caps and the budget breaker: plan/03 section 7. Per-user counters go in `usage_counters`; use `deps.limiter` for request limits.
- Tilly picks for a Plan: add pitches with `by_tilly = true`, `source = 'tilly'`, a reason from templates, and hard-limit flags from `flagsOf` in `modules/plans/engine.ts` (never per-member data).
