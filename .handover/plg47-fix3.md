Status: finished
Model and effort I ran as: sonnet, medium
What I did: Members now shows the share block and add rows for a locked shape D plan, and shares "At <place>. Say if you're in." (place from the plan's decided pitch, window from the plan).
One helper, `rsvpShareMessage` (logic/simple.ts), is used by Members and New Plan step 3.
Added 3 tests in loopScreens.test.tsx (locked shape D, locked non-D, open plan). The first was red on the old code.
Files changed: apps/mobile/src/features/plan/screens/Members.tsx, apps/mobile/src/features/plan/screens/NewPlan.tsx, apps/mobile/src/features/plan/logic/simple.ts, apps/mobile/src/features/plan/__tests__/loopScreens.test.tsx, .handover/plg47-fix3.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/mobile exec vitest run src/features/plan`: pass. Test Files 5 passed (5), Tests 133 passed (133) (130 before, +3).
- `pnpm --filter @tonightly/mobile typecheck`: pass, 0 errors.
- `pnpm --filter @tonightly/mobile lint`: pass, no output.
- Red run on old code: "a locked Let Tilly pick plan still shows ..." failed (no invite-text); the other two new cases passed, as expected.
Self-check against the brief:
- Locked shape D shows link, WhatsApp share, keycode, add rows: new test checks invite-text, share-whatsapp, keycode, add-people, add-contacts.
- Message names the one place, "Say if you're in.", link, code, no "vote": same test checks the text.
- Locked non-D plan shows no share block or add rows: new test.
- Open plan shares from Members as before: new test (invite message, no "Say if you're in.").
- New Plan step 3 uses the same helper: the existing Tilly message test passes.
Known limits: The intro line above the message on Members now says "say they're in" for a locked shape D plan (small wording change beyond the finding). If the plan has no decided or active pitch, Members falls back to the invite message. I wrote the new tests with a shell append (not the Edit tool) by mistake; the content is plain test code.
What is left or risky: nothing. Findings 2 to 6 not touched.

## Founder said
nothing
