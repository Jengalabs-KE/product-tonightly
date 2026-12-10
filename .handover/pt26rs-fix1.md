Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed review round 1 finding 1 in `packages/ranking/test/db/chips.test.ts`: the no-chip test now expects A, B, D with and without goingOut, and checks that `categories: ["other"]` (no goingOut) contains C. Header and test name now state main's going-out rule.
Also fixed the `find` helper: its `goingOut: boolean | undefined = true` default turned `undefined` into `true`, so the "no goingOut" case was never really tested. It is now `goingOut = true`, and the test passes `false` to leave goingOut out.
Files changed: packages/ranking/test/db/chips.test.ts, .handover/pt26rs-fix1.md
Wiring files touched: none
Tests run and result:
- `pnpm install --frozen-lockfile`: exit 1 only for the ignored esbuild and sharp build scripts; the libraries installed.
- `pnpm --filter "@tonightly/ranking^..." build`: pass.
- `pnpm --filter @tonightly/ranking typecheck`: pass.
- `pnpm --filter @tonightly/ranking lint`: pass, no output (recorded for finding 6).
- `pnpm --filter @tonightly/ranking test`: pass. "Test Files 14 passed (14), Tests 265 passed (265)".
- Database tests (`chips.test.ts`, `going-out.test.ts`): database tests not run (see Known limits).
Self-check against the brief:
- `find({})` and `find({}, false)` (no goingOut) both expect A, B, D, not C: true by reading the diff against `ranking.search` in 20261209120000_pt26_vibe_tags.sql (lines 79, 156, 168, 191, 256: everyday is false unless category other is asked).
- `find({ categories: ["other"] }, false)` is expected to contain C: true by the same read. It sends no goingOut, because goingOut would drop category `other` (`not going_out or d.category <> 'other'`, lines 167, 173, 182 and others).
- Header and test name describe main's rule: true, see the diff. Lint passes.
- Typecheck, lint, unit tests of ranking pass: shown above.
- Database tests: not run, see Known limits.
- Hand-over `Status: finished` and pushed: yes.
- `packages/ranking/test/db/going-out.test.ts` and `apps/api/test/contract/going-out.test.ts` read against `ranking.search`: both already state main's rule (everyday places only when category other is asked). No change needed.
Known limits: database tests not run. This session has no Docker daemon (`docker info`: cannot connect to /var/run/docker.sock), so `pnpm db:start` was not tried. The new expectations come from reading the SQL, not from a run on the database. Run `pnpm test:db test/db/chips.test.ts test/db/going-out.test.ts` on the server.
What is left or risky: Nothing for this part. Findings 2 to 5 (minor) and 6 (low) go to the open-items list. If the database run shows the chips test failing, the likely cause is a case in `town()` I could not execute.

## Founder said
nothing
