# p10b29, part main (Mac): merge main, add the three states

Status: finished (waiting for the review check)

Branch: `oracle/p10b29-main-mac`, built on `oracle/p10b29-rev2-mac` (cef00645b).

## What changed

1. Merged `origin/main` (761daea) into the branch. Two conflicts, both settled as a plain union:
   `tests/tsconfig.json` and `tests/vitest.config.ts` now include `fake-venues` and `scenarios`.
2. `plan/03` section 8.2 on main has three states the branch did not: `handed_off`, `held`, `released`.
   They are now in `services/agents/src/booking/state-machine.ts` with their rows (T61 to T80), two timers
   (`self_check` for K12, `hold_confirm_by` for K7) and the hold approvals in `rules.ts`
   (`hold_send`, `hold_confirm`, `hold_release`, and `checkHoldConfirmBy` for 8.1 row 4).
   `DESIGN.md` has a new section, "The hold and the self routes", with the choices made where the plan is silent
   and what is left for G8 and G4.

## Tests run on the Mac (no database needed in this task)

- `pnpm --filter @tonightly/agents exec vitest run src/booking`: 1172 passed (was 899 of 900).
- `pnpm --filter @tonightly/agents test`: 1574 passed (18 files).
- `pnpm --filter @tonightly/agents lint` and `typecheck`: exit 0.
- `pnpm --filter @tonightly/tests test`: 251 passed, 4 expected fail, 48 todo. `typecheck`: exit 0.

## Open for the next owner (G8)

- No hold template is in `services/whatsapp/src/templates/pack.ts`. The machine names `venue_hold_request`; until
  it exists and Meta approves it, no hold can be sent.
- `hold_extend` (K8), the swap, the desk screen of holds and the alarm 15 minutes before K7 are not built.
