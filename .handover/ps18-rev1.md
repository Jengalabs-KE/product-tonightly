# Hand-over: ps18, review round 1

Status: finished
Model: opus, effort: high
Branch: claude/ps18-rev1-a1-9wyeut (based on origin/oracle/ps18 at 3815fbd)
Report: `.review/ps18-r1.md`

## Result

Verdict: minors only. Tests: pass. Findings: 3 (0 blockers, 0 majors, 2 minor, 1 low).
All three findings are in the new guard test `apps/mobile/src/features/ask/__tests__/noDemoReviews.test.ts`:
1. (minor) The migration check matches only `insert into` with an optional `public.`. It misses `copy`, other schemas, function calls, dynamic SQL and `merge`, and it does not cover `place_ratings_external`.
2. (minor) It matches the bare word "take", so a future `takedown_requests` insert or a `takeaway` key fails the test for the wrong reason.
3. (low) The bundle check looks only at key names, not at the text values.

## Build "Done when" lines

All six are true. The report has the details:
1. `/p/<code>` preview carries no organiser name (both paths): true
2. `/party/<code>` preview carries no host name: true
3. Both pictures say "A friend invited you to": true
4. Wrong, expired and unreachable links unchanged: true
5. No review or Take text in the bundle or migrations: true today (the guard has the gaps above)
6. Design files byte-equal to the audit branch: true

## What I ran

- `pnpm install --frozen-lockfile` (exits 1 on ignored build scripts, packages linked), then built fixtures, ui-web, analytics, geo, huddle-engine, ranking and payments.
- apps/web guest and brand-assets tests: 15 files, 178 tests, all pass.
- apps/web typecheck and lint: clean once the packages are built. This confirms the builder's 35 errors came from unbuilt packages.
- apps/mobile `src/features/ask`: 12 files, 331 tests, all pass once analytics is built. This confirms the builder's claim about the 6 files that did not load.
- Viewed all 68 audit screenshots: nothing to report.
- Read `oracle/plsdemo` only to check whether the guard would catch its data. Nothing was merged or copied from it.

## Founder said

(nothing)
