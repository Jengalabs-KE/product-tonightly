# pbp17 rev1 hand-over

Status: finished
Model: opus, effort: high
Started: 2026-12-03T23:15Z
Base: oracle/pbp17 at b8bf880c
Report: `.review/pbp17-r1.md`

## Result

Round 1 review of pbp17 (venue-reply set, part 2, to 300 with money and trap cases).
7 findings: 0 blockers, 2 majors, 4 minors, 1 low. Tests pass. Verdict: fix needed.

- Major 1: two wrong-time or wrong-day yeses (r239, r255) are not marked almost-yes, so the Done when "every almost yes is marked" is not met. The test that should catch it checks too few words.
- Major 2: five deposit cases expect an amount written in words or as "2k" or "3k". That goes against the plan's money rule (section 6c and pbp91: an amount must appear digit for digit in the venue's words).
- Minors: pooling 300 reply answers with the Takes weakens the JSON gate; personal-number traps have no expected "goes to a person" outcome; old deposits r23, r24 and r33 lack the new fields; the "Stop by" misread is called safe but ends the booking in `venue_stopped`.
- Low: one data-asking reply is not marked as a planted instruction.

Round 1 was earned: the build hand-over has the self-check, a test per Done when item, and the lint, typecheck and test lines.

## What ran

All in `services/agents`, each wrapped in `timeout 900`:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done (esbuild and sharp left awaiting approval, as before)
- `vitest run eval/bakeoff/bakeoff.test.ts eval/bakeoff/venue-replies-300.test.ts`: Test Files 2 passed (2); Tests 30 passed (30)
- `pnpm --filter @tonightly/agents typecheck`: pass
- `pnpm --filter @tonightly/agents lint`: pass
- `vitest run test/venue-replies.test.ts`: Test Files 1 passed (1); Tests 10 passed (10)
- A read-only probe over all 300 replies, kept in the session scratchpad and not committed
- Not run: the full suite (the brief says not to). No database or browser was needed.

Files written: `.review/pbp17-r1.md`, `.handover/pbp17-rev1.md`. No code changed.

## Founder said

Nothing. Nilay typed no message in this session.
