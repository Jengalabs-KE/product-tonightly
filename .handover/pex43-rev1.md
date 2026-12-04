# pex43-rev1 hand-over

Status: finished

Model: opus (Opus 5.5), effort high
Reviewer session: pex43-rev1-a1, branch oracle/pex43-rev1-a1 (commit only; the orchestrator reads this folder)

## What I did

Reviewed round 1 of pex43 ("Plansy: Ask on the web calls Tilly"), `git diff c22d8920...f4b30a1c`, against the
API's real `/ask` contract, stream, catalog and the finder's answer types. Report only, no fixes.

Report: `.review/pex43-r1.md`. 8 findings: 0 blockers, 1 major, 4 minors, 3 lows. Verdict: fix needed.

- Major: the F-2 browser spec for the Ask page (`f02-home-and-ask.spec.ts`) will fail for certain. The pick
  heading changed from "Tilly's pick" to a curly apostrophe, and the spec checks the old page's own words.
  No part is set to fix it.
- Minors: a 429 (the per-minute burst limit) is told to the person as "asked a lot today"; our own listings'
  sources (`/places/<id>`) lose their link; the visitor's forwarded address is trusted as sent (safe behind
  staging's Caddy, not without such a proxy); no time limit on the server-side call.
- Round 1 was earned: definition of done with tests, count lines and self-check are in the build hand-over.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm --filter "@tonightly/web^..." build` (fixtures, geo, payments, ui-web): done, through the heavy gate.
- `pnpm --filter @tonightly/web exec vitest run test/ask-page.test.ts test/ask-tilly.test.ts`:
  Test Files 2 passed (2), Tests 56 passed (56). Through the heavy gate.
- `pnpm --filter @tonightly/web typecheck`: clean. Through the heavy gate.
- `pnpm --filter @tonightly/web lint`: clean.
- Not run: the browser e2e specs that open `/ask` (need a browser, seeded database and the API).
- No CI and no GitHub Actions.

## Founder said

(nothing typed in this session)
