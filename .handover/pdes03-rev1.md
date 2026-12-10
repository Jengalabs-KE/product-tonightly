# Hand-over: pdes03 review, round 1

Status: finished
Model: opus, effort: high

Fresh review of oracle/pdes03 at 94cc8b7e against main (merge base ad6fffae). It checks against the FIX-SPEC
`## pdes03` section and the System rules (`docs/design/FIX-SPEC-2026-12-04.md` on oracle/plansy-design-audit-mac),
and looks at the before and after shots in `docs/design/fix-2026-12-04/pdes03/`. This was a report only: no code was
changed.

Result: `.review/pdes03-r1.md`. 16 findings: 0 blockers, 3 majors, 10 minors, 3 lows. Verdict: fix needed.
- Major 1 and 2: the optimistic helper (phone and web twins) shows the wrong state in two real cases. Two unrelated
  writes without a `key` share one chain. A newer write that fails while an older one is still pending reverts past it.
  Both were checked with a script against the shared core.
- Major 3: the web cold open is still a white page in light and dark (`+html.tsx` is unused while the web output is
  "single"). The after shots are byte-identical to the before shots.

What ran (base 94cc8b7e):
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: ok. Built `@tonightly/mobile^...` and
  `@tonightly/web^...` (frame.test needs `@tonightly/analytics` built; without the build it fails to load).
- Mobile vitest, the 6 test files in the brief: 6 files, 114 tests passed. `kitScan.ts` is a helper that runs inside
  reskin.test.
- Web vitest `src/consumer/test/optimistic.test.ts`: 1 file, 11 tests passed.
- Typecheck of `@tonightly/mobile` and `@tonightly/web`: passed. eslint on the touched mobile files: clean.
- Not run: the full suites (the brief does not allow them). The brief's list has no database or browser tests. Shots
  were judged as committed, not retaken.

Files written: `.review/pdes03-r1.md`, `.handover/pdes03-rev1.md`.

## Founder said

(nothing in this session)
