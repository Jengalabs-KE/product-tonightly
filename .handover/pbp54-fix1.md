Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the three majors of review round 1 in both kits. "Not right" is now driven by an app-owned `reportState` (idle, sending, sent, failed). A Likely sheet is titled "Why it may suit {tag}?". `lineReasons` keeps one reason per doc 20 group (a code-to-group map in `trendRules.ts`), then cuts to 2.
Files changed: packages/ui-native/src/v2/goodForSheets.tsx, packages/ui-web/src/v2/goodForSheets.tsx, packages/ui-native/src/v2/trendRules.ts, packages/ui-web/src/v2/trendRules.ts (byte-identical), packages/ui-native/src/v2/trendStories.tsx, packages/ui-web/src/v2/trendStories.tsx, packages/ui-native/test/trend.test.tsx, packages/ui-web/test/trend.test.tsx, .handover/pbp54-fix1.md. No migration.
Wiring files touched: none (index.ts unchanged: `reasonGroup` is exported from trendRules.ts only)
Tests run and result:
- `pnpm --filter @tonightly/ui-native exec vitest run test/trend.test.tsx`: pass. "Test Files 1 passed (1) / Tests 167 passed (167)"
- `pnpm --filter @tonightly/ui-web exec vitest run test/trend.test.tsx`: pass. "Test Files 1 passed (1) / Tests 173 passed (173)"
- `pnpm --filter @tonightly/ui-native --filter @tonightly/ui-web typecheck`: pass (both "Done")
Self-check against the brief:
- Failed send: test "a failed send leaves Not right usable…" (per kit): idle → tap (1 call) → sending (second tap ignored) → failed shows "Couldn't send. Try again.", button enabled, two quick taps send once more (2 calls total) → sent shows "Thanks. We'll check this.".
- Likely sheet: test per kit checks the dialog name "Why it may suit quiet talk?" and that the text has no "good for". The `GoodForWhySheet-likely` story check was updated.
- Why-line: test per kit copies T1: signed out gives "Booked out last Saturday. Book ahead." · "Open till 03:00"; a member gives the friends line second. Same-group second reasons still fill the line when no other group has one (doc 20 part 4).
- Stories: new `GoodForWhySheet-send-failed` in both kits; the likely story shows the new title.
Known limits:
- I wrote the code before the tests, so I did not watch the new tests fail first (brief step 2 asked for test first).
- Group map: `goodfor.*` is in the Fit group (doc 21 part 4); `trend.*` is one Trend group; unknown codes are their own group. Without `reportState` the sheet keeps the old behaviour (first tap counts as sent), so older screens still work. The "Sending…" label is mine; Nilay may want other words.
- Web "Couldn't send" line sits in `.gp-pad` with no new CSS (v2.css is off limits); spacing was not checked by eye.
- Minors and lows of the review are left for the open items.
What is left or risky: nothing beyond the limits above.

## Founder said
nothing
