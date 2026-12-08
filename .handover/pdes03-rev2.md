# Hand-over: pdes03 rev2 (review round 2)

Status: finished
Model: opus, effort: high

Report: `.review/pdes03-r2.md`. Verdict: fix needed. Findings: 3 (0 blockers, 1 major, 1 minor, 1 low). Tests: pass.

## Round 1's majors
- 1 (no key, different things share one chain): fixed on both twins.
- 2 (same key, newest fails while an older write is pending): fixed on both twins.
- 3 (web cold open white): fixed. The built web page uses `public/index.html`. Its first paint, with scripts blocked,
  is `#F5F6F8` in light and `#17181C` in dark.

## New
- Major: the fix for major 1 makes each write without a `key` its own chain. Now two writes to the same value without a
  key (a one-value screen, such as an RSVP) can end with the screen on the start value and the server on the newest,
  with a toast whose Try again overwrites the newer choice. Suggested fix: make `key` required on both twins.
- Minor: Undo reverts by snapshot even when a newer write on the same key came after it. This was already true before
  the fix.
- Low: `docs/design/fix-2026-12-04/pdes03/README.md` still describes `+html.tsx`.

## What ran
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false` (it stopped on "Ignored build scripts" after
  linking). Then `pnpm exec tsc -p tsconfig.build.json` in analytics, fixtures, huddle-engine, geo, ui-web and
  services/payments.
- Mobile vitest (optimistic, frame, reskin): 3 files, 89 tests passed. Web vitest (optimistic): 1 file, 15 tests
  passed.
- Mobile and web typechecks: pass.
- A scratch attack script on both optimistic cores, and `expo export --platform web` with a first-paint check in
  Chromium. Both ran outside the repo. Nothing from them is committed.
- Not run: the full suites, lint, the shots. No CI.

## Founder said

(nothing in this session)
