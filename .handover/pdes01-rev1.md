# Hand-over: pdes01 rev1 (review round 1)

Status: finished
Model: opus, effort: high

## What I did
- Reviewed `git diff ad6fffae...c60ad06b` (oracle/pdes01 against main) against FIX-SPEC-2026-12-04 `## pdes01` and the System rules, on oracle/plansy-design-audit-mac. Read `.handover/pdes01-fix1.md` and looked at the round2-after shots.
- Report: `.review/pdes01-r1.md`. 12 findings: 1 blocker, 2 majors, 7 minors, 2 lows. Verdict: fix needed.
- Blocker: both web kit Buttons now call React hooks (`useDelayed`). Next renders them as Server Components on `/`, `/ask`, `/explore`, `/search` and `/map`. Next's server React has no `useState`, so those pages will throw once this merges.
- Majors: `Tag` still takes icons, and kit parts still draw icon tags. The reward motions don't follow rule 10: native Pop grows from 0.6, the native Stamp doesn't move on first show, and the web reaction icon blinks.
- No `.shots/pdes01` folder exists. The shots are in `docs/design/fix-2026-12-04/pdes01/round2-after/`; 11 are over 150 KB.

## What ran
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: ok.
- tokens: 11 passed. ui-native play + systemRules: 69 passed. ui-web play + systemRules + tokens: 67 passed. check-taste unit: 4 passed. contrast (both kits): 166 passed each.
- Typecheck tokens, ui-native, ui-web, tests: all pass.
- check-taste over apps + packages: 233 hits in 110 files (same as the builder's baseline).
- Not run: a Next build or server render of apps/web. Instead I showed the blocker with Next's compiled server React (it has no `useState`) and a server-condition import of the Buttons.
- Temporary repro files were deleted. No files outside my list were changed.

## Founder said
(nothing said in this session)
