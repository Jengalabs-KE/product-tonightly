Status: finished
Model and effort I ran as: sonnet, medium
What I did: "Let Tilly pick" now picks only from ticked places, shows the named place with a confirm tap (and a go-back) before createPlan is called.
The shape D share message names the place ("At X. Say if you're in.") with link and keycode, no vote. Step 2 caption, confirm hint and step 3 heading and hint no longer promise votes or a wrong confirm.
Flow is 4 taps (next, Let Tilly pick, confirm, share). "Use these 3" is unchanged.
Files changed: apps/mobile/src/features/plan/screens/NewPlan.tsx, apps/mobile/src/features/plan/logic/copy.ts, apps/mobile/src/features/plan/__tests__/loopScreens.test.tsx, .handover/plg47-fix2.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter "@tonightly/mobile^..." build`: pass (needed, packages were not built).
- `pnpm --filter @tonightly/mobile exec vitest run src/features/plan`: pass. "Test Files  5 passed (5)", "Tests  130 passed (130)" (was 126).
- `pnpm --filter @tonightly/mobile lint`: pass (no output after `eslint .`).
- `pnpm --filter @tonightly/mobile typecheck`: fails with 36 errors, none under features/plan. The same 36 appear with my change stashed (implicit-any errors in features/takes and others; not mine, not touched).
- DB tests pending (server).
Self-check against the brief:
- First place unticked, pick is a ticked place: test "never picks an unticked place" (checks the name is not the unticked one, the plan has one option and the message does not contain the unticked name).
- None ticked, button cannot be pressed: test "cannot be pressed with no place ticked" (aria-disabled, click does nothing, no write).
- No plan until confirm, back makes none: test "no plan is made until the organiser confirms, and going back makes none" (zero writes to /plans before confirm and after back).
- Within 6 taps and `shape: "rsvp"`: updated test counts 4 taps, body has shape rsvp and one option.
- Message names place, "Say if you're in.", link, no "vote": new test.
- Step 3 and step 2 caption true: new assertions (caption has no "first one" or "vote"; step 3 text has no "vote"; hint reads "One message. Friends say if they're in.").
- "Use these 3" as before: existing test "a Simple mode plan is shared in 4 steps and at most 6 taps" passes unchanged.
Known limits:
- Members.tsx and the plan home still use `inviteMessage` for open plans; if it says "vote" for a shape D plan opened from there, that is not fixed here (not in this part's files).
- The step 3 line "Friends who don't answer are counted in by the organiser." (silentCounted) is shown for shape D too; left as is.
- Typecheck baseline errors (36) are pre-existing.
What is left or risky: nothing beyond the limits above.

## Founder said
nothing
