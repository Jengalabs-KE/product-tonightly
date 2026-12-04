Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the four dead lines in the F-2 spec (27, 37, 43, 52) to match text the finder and page really produce.
Line 37: the page drew a check time only when a source had a time, so AskCard.tsx now always draws one ("Checked 2h ago", or "Not checked").
Added two unit tests in apps/web/test/ask-page.test.ts.

Files changed:
- apps/web/src/consumer/e2e/specs/f02-home-and-ask.spec.ts
- apps/web/app/(consumer)/ask/AskCard.tsx
- apps/web/test/ask-page.test.ts
- .handover/pex43-fix2.md

Wiring files touched: none

Tests run and result:
- `vitest run test/ask-page.test.ts test/ask-tilly.test.ts`: pass, 2 files, 58 tests.
- `pnpm --filter @tonightly/web lint`: pass, no output after `eslint .`.
- `pnpm --filter @tonightly/web typecheck`: fails with 19 errors, the same 19 with my change stashed. They are TS2307/TS7006 in `../api/src/modules/*` and `app/(consumer)/seen/*`: `zod` and `@tonightly/contracts` are not resolvable in this sandbox (contracts has no build script). None are in files I touched.
- f02, weight and lowend-layout e2e: not run. This session has no running API or seeded database.

Line 37 and the other lines, with the source of the text they match:
- Line 27 is now `/^Here (is 1 pick|are \d+ picks) for /`. The text comes from `introLine` in services/agents/src/finder/router.ts:1030, and the page shows it as `answer.intro` (`ask/page.tsx:28`, drawn in a TillyBubble at line 72). The "My pick" check was changed, not dropped.
- Line 37 keeps `/Checked|Not checked/`. `AskCard.tsx` draws `card.checked ?? "Not checked"` on every card, for own-listing and web cards alike. The unit tests show "Checked 2h ago", "Checked 2 days ago" and "Not checked" in the markup.
- Line 43 is now `/^Directions/`. The link text is "Directions" (AskCard.tsx), and its accessible name is "Directions (opens in a new tab)".
- Line 52 is now `/^Nothing on our list yet/`. The text comes from `noResultsMessage` (router.ts:1036) and `NOTHING_YET` (level1.ts:128), and the page shows `answer.message` (`ask/page.tsx:37,41`).

Self-check against the brief:
- Lines 27, 43 and 52 match real text: yes, with the quoted source lines above. This was not checked by an e2e run.
- Line 37 passes for every card kind: yes, shown by unit tests, not by an e2e run.
- No other assertion removed or loosened: yes. Line 27's regex was changed to the intro wording, not dropped.
- Unit tests and lint pass: yes. Typecheck does not pass, for the reasons given above and not because of this change.

Known limits: no e2e run. A visible "Checked ..." line on each card now sits next to the "Found on X, checked ..." source line.
What is left or risky: the f02 spec should be run once on the server with the API and seeded database. Other lines (24, 40-42, 44-47) need the pick to be one of our own records.

## Founder said
nothing
