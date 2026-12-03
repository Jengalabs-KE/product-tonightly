Status: blocked
Model and effort I ran as: sonnet, medium
What I did: Fixed the 3 theme.test.ts failures (main added 15 colour roles; plan.css now maps all 35 in light and dark, test count 20 -> 35).
The nav.test.ts failure is NOT fixed: the plan pages need 3 icons the old kit does not have (see Blocked on). I reverted my icon attempt, so the tree is not left half-changed.
Files changed: apps/web/src/consumer/plan/plan.css, apps/web/src/consumer/plan/_tests/theme.test.ts, .handover/plwplan-fixm.md
Wiring files touched: none

Tests run and result:
- Before (nav): `vitest run src/consumer/test/nav.test.ts`: 1 failed | 50 passed (51). Offenders: plan/Decided.tsx, PlanHeader.tsx, PlansList.tsx, kit.tsx all import Icon from @tonightly/ui-web/v2.
- Before (plan set): 3 failed | 278 passed (281), all in theme.test.ts: "twenty colour roles" (kit now has 35), and "sets every role" in light and dark (`--primary-fill` unset).
- After (plan set): Test Files 5 passed (5), Tests 281 passed (281).
- After (nav): still 1 failed | 50 passed (51), unchanged. I did not fix it.
- Web typecheck: not green. It also fails without my change on e2e files and lib/areas.ts: modules @tonightly/fixtures and @tonightly/geo are not built here (unbuilt dist, not mine). I did not run `web run test` or `lint` to gating: stopped at the block.

Test file diff (no test deleted or weakened): theme.test.ts only, test title and `toHaveLength(20)` -> `toHaveLength(35)`. Reason: main's tokens (packages/ui-web/src/v2/tokens.ts) added 15 roles per theme: primary-fill, on-primary-fill, success-text, warning-text, error-text, control-edge, switch-on, focus, seg-thumb, on-status, knob, toast, on-toast, toast-icon, toast-action. plan.css maps them. All 35 roles are checked by the same unchanged "sets every role" test.

Self-check against the brief:
- nav.test.ts no failures: NOT MET (blocked).
- theme.test.ts no failures in light and dark: met.
- Every plan icon still draws: not changed (icon edit reverted), so unchanged.
- typecheck, web tests, lint: not completed.
- No test weakened: met.

Known limits: see Blocked on.
What is left or risky: nav fix. `kit.tsx` is the only file that may name the old kit, and kit-only.test.ts pins its old-kit import list exactly (Countdown, EMPTY_COPY, ERROR_COPY, EmptyKind, EmptyState, ErrorKind, HuddleVote, PlanCard, RoundVoteButtons, SwipeCard, Text, TimeRangeSlider, Vote). Moving to the old Icon also needs kit.tsx to import Icon and IconName from the old kit, and Decided/PlanHeader/PlansList to import Icon from ./kit (they may not import the old kit themselves). Add "Icon" and "IconName" to that list, with the reason that nav.test.ts now bans the v2 Icon.

Blocked on: three icon names used by plan/kit.tsx (via Disc, Chip, LinkButton) are not in the old kit's Icon (packages/ui-web/src/components/Icon.tsx, PHOSPHOR list), and packages/ui-web is not in my files:
- "hourglass-medium" (Decided.tsx:44 Disc, PlanSections.tsx:132 Chip; PlansList.tsx:59 uses it via the v2 Tag, which is fine)
- "chat-circle-text" (Decided.tsx:169, WhatsApp button)
- "export" (PlanSections.tsx:44, Share on WhatsApp button)
The other icons used (check, caret-right, info, seal-check, sparkle, fork-knife, moon-stars, music-notes, map-pin, plus) exist in the old kit; the old kit uses `weight="fill"` where v2 used `fill`. I checked names against the PHOSPHOR map and by typecheck (typecheck flagged exactly these three names).
To unblock: someone with packages/ui-web adds those three Phosphor icons (HourglassMedium, ChatCircleText, Export) to the old kit's PHOSPHOR map; then the plan-side change above finishes it. I did not swap in other icons because that changes what draws.

## Founder said
nothing
