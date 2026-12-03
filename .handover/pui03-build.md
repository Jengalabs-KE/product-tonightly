Status: started
(In progress, not finished and not blocked. Pushed at 14:32 UTC after the kit check below. A final hand-over with `Status: finished` or `Status: blocked` follows.)

Model and effort I ran as: fable, high

What I did so far:
- `ExploreCard`, `cardTag` and `cardReasons` in both v2 kits, with 20 stories each, the `.xc-` style block and the exports.
- `explore/model.ts` copied unchanged from `oracle/pex40-build-mac` (f31c33a5) into both kits. Both have blob id `6217e3821747e4c5e9b04cd070d031b03ab910fd`.
- Typecheck passes in both kits. Lint passes in both kits.

Files changed so far:
- packages/ui-native/src/v2/exploreCard.tsx (new)
- packages/ui-native/src/v2/exploreCardStories.tsx (new)
- packages/ui-native/src/explore/model.ts (new, copied)
- packages/ui-web/src/v2/exploreCard.tsx (new)
- packages/ui-web/src/v2/exploreCardStories.tsx (new)
- packages/ui-web/src/explore/model.ts (new, copied)

Wiring files touched:
- packages/ui-native/src/v2/index.ts and packages/ui-web/src/v2/index.ts: the export lines for the new parts only.
- packages/ui-native/src/v2/base.tsx and packages/ui-web/src/v2/base.tsx: two new `ICONS` entries (`dots-three` for More, `ticket` for Get tickets) and their import. No component changed.
- packages/ui-web/src/v2/v2.css: one new block at the end, every class starting `.xc-`.

What is left:
- The two test files (`test/exploreCard.test.tsx` in each kit) and their snapshots.
- The screenshot scripts and the shots in `.shots/pui03/`.
- The full test, lint, build and mobile typecheck run, and the self-check against "Done when".

Known limits so far (this cloud session):
- `pnpm install --frozen-lockfile` downloads everything, then exits 1 with `ERR_PNPM_IGNORED_BUILDS` (esbuild and sharp build scripts are not on an allow list; the tracker already lists "pnpm approve-builds allowlist" as open). The packages are installed and the tools run.
- `pnpm turbo run ...` fails to start tasks here with "Exec format error (os error 8)": pnpm 12.23.0 puts its own shell wrapper first on the path and turbo cannot start it. The same turbo run works when started as `node_modules/.bin/turbo run ...`. The base branch passes this way (6 of 6 tasks).

## Founder said
- 3 Dec 2026, 14:31 UTC, typed in this session (it reads like the orchestrator's kit check, I cannot tell who typed it): "Kit check: no new commit on your branch for 10 minutes. Push your work and your hand-over now (Status: finished or blocked), then, if your brief has a Next: list, go on with its next item."

What I changed because of it: I committed and pushed the work at once, with this hand-over. I did not write `finished` or `blocked` because neither is true yet: the card is built and nothing blocks me, but the tests and screenshots are still to do. From here I push after every step. The brief has no `Next:` list.
