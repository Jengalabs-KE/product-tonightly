# pui30 review, round 1: hand-over

Status: finished
Model: opus, effort: high

Reviewed `origin/oracle/pui30` at `6b90fe4d024a2fb14b50eb2353ef847f51fde936` against the build brief (plan row 133.30). Report: `.review/pui30-r1.md`.

Result: 4 findings: 1 blocker, 1 major, 2 minor. Verdict: fix needed.

- Blocker: the live web `/explore` page still uses these parts, but it never loads `v2.css` or mounts the v2 theme root (`.p2`). So the moved pills, chips and why sheet lose their look there: the sheet drops inline into the card, and hidden screen-reader text shows. 5 `apps/web` Explore tests fail.
- Major: the builder did not run the tests of the app that uses the kits, which the lean-test rule includes.
- Minors: hard-coded sizes despite "no size of its own" (the scan checks colours only); `windows` that leaves out `value` gives a radio group with nothing chosen.

What ran:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`
- `packages/ui-web/test/explore.test.tsx`: 88 passed. `packages/ui-native/test/explore.test.tsx`: 88 passed.
- Typecheck of `@tonightly/ui-web` and `@tonightly/ui-native`: pass.
- Extra: built `@tonightly/ui-web` and `@tonightly/geo`, ran the `apps/web` Explore tests: 5 failed, 124 passed.
- Not run: lint, full suites, `apps/web` typecheck, browser look check.

Files written: `.review/pui30-r1.md`, `.handover/pui30-rev1.md` only. No code changed.

## Founder said

Nothing this session.
