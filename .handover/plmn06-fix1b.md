Status: finished
Model and effort I ran as: sonnet, medium
What I did: `asksComingOnly` is now true for `rsvp` and `pick_time` only, so an open `pick_both` plan shows the place options and a guest can vote on a place.
I corrected its comment and changed the finding 5 test to expect `pick_both` -> false.
`GuestApp.tsx` needed no change.
Files changed: apps/web/app/(guest)/_lib/guest/present.ts, tests/unit/guest-page-fix1.test.ts, .handover/plmn06-fix1b.md
Wiring files touched: none
Tests run and result:
- (tests) `pnpm exec vitest run unit/guest-page-fix1.test.ts`: pass. Before the fix it failed (expected true to be false). After: `Test Files 1 passed (1)`, `Tests 6 passed (6)`.
- (apps/web) `pnpm exec vitest run "app/(guest)"`: pass. `Test Files 14 passed (14)`, `Tests 147 passed (147)`. The first run failed to load 3 files until `@tonightly/ui-web`, `fixtures`, `geo` and `payments` were built with `pnpm --filter <pkg> build` (their own build scripts, no turbo).
- (apps/web) `pnpm exec tsc --noEmit`: pass, no output (after the same builds).
- Playwright e2e specs: not run (no browser stack).
Self-check against the brief:
- Open `pick_both` gets false: test case finding 5 asserts it, and passes.
- `pick_time` and `rsvp` true, `pick_place` false: same test case asserts all three.
- Decided `pick_both` still shows the decided view: `GuestApp.tsx:115` is `const rsvpOnly = asksComingOnly(card) || decided;`, and `decided = isDecidedStatus(card.status)` (line 114), so `decided` alone selects `ItsOn` (line 153). Line 207 in `ItsOn` is `const rsvp = card.shape === "rsvp" || (asksComingOnly(card) && !isDecidedStatus(card.status));`; for `pick_both` it is now false, so the heading is "It's on." (the winner view), not "You're invited.". Existing guest web tests pass.
- No file outside the list changed: only the three files above.
- This hand-over is pushed.
Known limits:
- Time slots are still not shown on `pick_both` (open feature). The guest sees the places only.
- A `pick_both` plan with no place options: `GuestApp.tsx` lines 155-182 render the options view with the heading and an empty option list (no special empty state), the same as `pick_place` with no options. In `mode === "open"` the "Are you coming?" panel still shows above the empty "Which places work?" list.
What is left or risky: nothing beyond the limits above. No file outside my list needs a change.

## Founder said
nothing
