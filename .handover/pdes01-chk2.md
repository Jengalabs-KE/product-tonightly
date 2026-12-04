# Hand-over: pdes01, check 2 (targeted check after review round 2)

Status: finished
Model: opus (Opus 5.5), effort: high
Branch: claude/pdes01-chk2-a1-6d515c (holds oracle/pdes01 at merge commit b0ced295)

## Result

Report: `.review/pdes01-c2.md`. Check 2, Fixed 1, Still open 0, Tests pass.
The fix2b rule makes the v1 button spinner appear after 300 ms as a still ring under Reduce Motion.
Chromium confirms this with the real CSS, and confirms nothing changes without Reduce Motion.
One note that does not count: a v2 spinner inside `.tn-root` would stay hidden under Reduce Motion. This was there
before the fix, and no web page loads v2.css today.

## Test output

Run in packages/ui-web, after `pnpm install --frozen-lockfile --config.strict-dep-builds=false`. No package had to
be built first. (A first try from the repo root picked up the wrong config and failed with "document is not
defined"; the run below is from packages/ui-web, as the brief says.)

```
$ timeout 900 npx vitest run test/systemRules.test.tsx test/play.test.tsx test/snapshots.test.tsx
 RUN  v5.1.2 /home/user/product-tonightly/packages/ui-web

 Test Files  3 passed (3)
      Tests  136 passed (136)
   Start at  10:53:27
   Duration  2.42s
```

## Founder said

(nothing in this session)
