# Hand-over: pbp17, part rev2 (review round 1)

Status: finished
Model: opus, effort: high
Branch: claude/pbp17-rev2-a1-guzkho
Base: oracle/pbp17 at 516a0249, against main 5f50a40d
Report: `.review/pbp17-r1.md` (written anew, `Round: 1`, as the brief asks; the earlier rev1 report was read from git history first)

## Result

8 findings: 0 blockers, 0 majors, 5 minors, 3 lows. Tests pass. Verdict: minors only.

Old majors from rev1, checked against fix1:
- Major 1 (almost-yes marks): fixed for r217, r239, r255 (and r177). No yes for the wrong time, size or day is left unmarked in the new 150. Near-twins are still split, because the marks follow a word list (r159, r157, r222, r224, r34, r125): finding 1, minor, since the mark feeds no gate.
- Major 2 (amounts not in digits): fixed in the labels and the recorded careful answer. The harness still never scores the amount, and the pbp91 outcome for `amountInWords` cases is described but not asserted: finding 2, minor.

Other findings: Swahili word times (ten counters) need a pbp91 decision (minor); old minors 3 (JSON gate per suite) and 4 (personal-number traps unmarked) are still open follow-ups; "on our list" yeses are ambiguous (low); the header says the first 150 were kept as they were (low); merge commits name vendor-named branches against `CLAUDE.md` rule 8, from the kit (low).

Round 1 was earned: the build hand-over has a self-check with a test per Done when item, the full lint, typecheck and test output (1667 tests), and known limits.

Decision for Nilay (finding 3): under the digit-for-digit rule, does "saa tatu usiku" count as 9pm? If read literally, every Swahili counter-offer becomes "unclear".

## What ran

In `services/agents`, each wrapped in `timeout 900`:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done
- `pnpm exec vitest run eval/bakeoff/bakeoff.test.ts eval/bakeoff/venue-replies-300.test.ts`: Test Files 2 passed (2); Tests 33 passed (33)
- `pnpm exec vitest run test/venue-replies.test.ts`: Test Files 1 passed (1); Tests 10 passed (10)
- `pnpm --filter @tonightly/agents typecheck`: pass
- `pnpm --filter @tonightly/agents lint`: pass
- A read-only probe in the session scratchpad, not committed
- Not run: the full suite (the brief says not to). No GitHub Actions.

Files written: `.review/pbp17-r1.md`, `.handover/pbp17-rev2.md`. No code changed.

## Founder said

Nothing. Nilay typed no message in this session.
