# Hand-over: pui10b rev2 (review round 2)

Status: finished
Model and effort I ran as: Opus 5.5, effort high
Branch: claude/pui10b-rev2-a1-qe1g5m
Report: `.review/pui10b-r2.md`

## Result

- Findings 5, blockers 0, majors 0. Tests: pass. Verdict: minors only.
- Round-1 major 1: fixed and tested (the switch `SUBJECT_REACHES_TILLY` is off, so no chip and only the general
  prompts on all 8 screens; the wire-body test runs through `liveTilly` and sees exactly
  `channel, conversationId, mode, text`). The contract follow-up is stated honestly in the README and the fix1
  hand-over, but nothing in `STATUS.md` tracks it (finding 5).
- Round-1 major 2: fixed and tested (`useRecorder().available` drives the mic; the kit draws none for "unavailable").
- Open minors: round-1 minor 6 (Save and feedback still call out while offline) and minor 4 (extra header row on the
  4 `Screen` pages). Lows: stale chip comments, unused `chip` fields and a narrower word check in the shots script
  (not run, shots out of date), and the untracked follow-up. Round-1 minors 3, 5 and 7 are dormant while the switch
  is off and come back when it is turned on.

## Tests run

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `pnpm build` in packages/analytics, geo, huddle-engine, fixtures: exit 0.
- `apps/mobile` `vitest run src/features/ask/anywhere`: 3 files, 60 tests passed.
- `apps/mobile` `pnpm lint` and `pnpm typecheck`: exit 0.
- Not run: full suite, turbo, API or database tests, the shots script, any device.

## Files

- `.review/pui10b-r2.md` (new)
- `.handover/pui10b-rev2.md` (new)

No code changed; report only. No GitHub Actions.

## Founder said

nothing
