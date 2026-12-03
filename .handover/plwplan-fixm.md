Status: finished
Model and effort I ran as: sonnet, medium
What I did: Copied attempt 1's plan.css and theme.test.ts (both unchanged on oracle/plwplan since 6c6724e). Added three icons to the old kit's map. The plan's `Icon` (exported from kit.tsx) now wraps the old Icon with `className="p2-icon"`, default size 20 and `fill` -> weight "fill"; Decided, PlanHeader and PlansList take it from ./kit.
Files changed: apps/web/src/consumer/plan/plan.css, plan/_tests/theme.test.ts (from attempt 1); packages/ui-web/src/components/Icon.tsx; plan/kit.tsx, Decided.tsx, PlanHeader.tsx, PlansList.tsx; plan/_tests/kit-only.test.ts; plan/_tests/__snapshots__/views.test.tsx.snap; .handover/plwplan-fixm.md
Wiring files touched: packages/ui-web/src/components/Icon.tsx (PHOSPHOR: "chat-circle-text", export, "hourglass-medium")
Tests run and result:
- nav.test.ts before: 1 failed | 50 passed (51); after: 51 passed (51)
- plan set (vitest -c plan/vitest.config.ts): before my snapshot update, 23 snapshot mismatches (all from the icon wrapper); after: 5 files, 281 tests passed. Baseline without my change: 281 passed.
- ui-web: test 11 files / 993 passed; typecheck, lint, build pass
- web: typecheck pass; test 24 files / 308 passed; lint pass
- Build of @tonightly/fixtures, @tonightly/geo, @tonightly/payments, @tonightly/ui-web was needed first.
Self-check against the brief:
- nav.test.ts no failures: yes (51 passed)
- theme.test.ts light and dark: yes (in plan set)
- kit.tsx only plan file naming the old kit, "Icon" and "IconName" pinned: yes; comment in the test gives the reason
- three new names draw an icon: yes; typecheck passes and the snapshots hold non-empty svg paths
- filled icons stay filled, p2-icon and size kept: yes. Snapshot diff: I normalised both versions of the snap file (v2 `<svg class="p2-icon">` vs `<span class="tn-icon p2-icon" style="width:Npx;height:Npx"><svg>`) to size + path data: 234 icons before and after, 0 other differing lines. So every changed line is the wrapper span; path data (glyph and weight), size and p2-icon class are the same.
- web and ui-web typecheck, tests, lint: yes
- no test deleted or weakened: kit-only.test.ts list gained "Icon" and "IconName"; theme.test.ts count 20 -> 35 (attempt 1); snapshot updated as above
Known limits: Icons now sit in a `span.tn-icon` (inline-flex per old kit CSS) instead of a bare svg; the markup differs, the glyph does not. I did not view it in a browser; .p2-icon selectors like `.plw-notice > .p2-icon` now match the span, not the svg. The `p2-icon` class is still on the outer element, so colours and spacing should carry over, but the plan.css rules that target `svg` inside it (if any) were not checked visually.
What is left or risky: a visual check of notices and reason ticks in the browser.

## Founder said
nothing
