# Hand-over: pui01 rev1 (review round 1, attempt 1)

Status: finished

Model: fable, effort: high.

## Result

Report: `.review/pui01-r1.md`. Reviewed `oracle/pui01` at c340162 against main at 2de7710a.

```
Round: 1
Findings: 7
Blockers: 0
Majors: 1
Tests: pass
Verdict: fix needed
```

The shell does what the row asks. The five tabs read Today, Explore, Plans, Activity, Me from the kit. Every `/tonight` link still works. Every old screen draws under the new bar in light and dark.

One major: the Tilly bar on Today is under the 44 by 44 tap rule (field 40 high, mic 18 by 18 on web and 34 by 34 on a phone). Main had 44 and 42. The cause is the kit's `SearchField`, which the build was told not to touch.

Six smaller ones: the Tilly line wraps to two lines on a 360 wide phone; its grey text is 4.49 to 1 in light (rule 4.5); "Go to Tonight" on two buttons; old tab names in hand-run scripts and the README; one rule checked by hand, not by a test; no sparkle (not a defect).

## Decision needed

Findings 1, 2 and 3 can only be fixed in `packages/ui-native/src/v2/structure.tsx` (`SearchField`). The fix round needs that file on its list, or a kit row has to go first.

## What I ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `node_modules/.bin/turbo run typecheck --filter=@tonightly/mobile`: pass, 5 of 5 tasks.
- `pnpm --filter @tonightly/mobile exec vitest run` on the five named test files: 5 files, 42 tests, all pass.
- One browser check on the web build with the test fakes (port 5188, script kept outside the repo): direct links to each tab, the Tilly bar's two routes, and sizes at 390, 360 and 320 wide.
- Not run: lint, the full suite, database tests, the phone flows. Nothing ran on a real phone.

## Files I changed

- `.review/pui01-r1.md` (new)
- `.handover/pui01-rev1.md` (new)

Nothing else. No fix was made.

## Founder said

Nothing was typed in this session.
