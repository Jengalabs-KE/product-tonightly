Round: 2
Findings: 6
Blockers: 0
Majors: 1

Reviewed: the fix2 diff only, `git diff 71a719042e07 0aee6ee50`: `screens/NewPlan.tsx`, `logic/copy.ts` and `__tests__/loopScreens.test.tsx` under `apps/mobile/src/features/plan/`, plus `.handover/plg47-fix2.md`. Other files were read only to follow what the diff calls or where the same plan is shared or opened again: `logic/simple.ts`, `logic/invite.ts`, `screens/Members.tsx`, `screens/PlanHome.tsx`, `logic/cards.ts`, `apps/api/src/modules/plans/routes.ts` (createPlan), `packages/huddle-engine/src/v2/plan.ts` and `packages/ui-native/src/components/Button.tsx`. The web part is out of scope, as in round 1. Reviewer: a fresh session that did not write this code.

Earlier major (round 1, finding 1, "Let Tilly pick" locks an unseen place and the message hides it): fixed.
- Tilly now picks only a ticked place: `keptPlaces[0]` (NewPlan.tsx:128-131). The button is off when nothing is ticked (:166). Picking from one ticked place works.
- Nothing is created until a separate confirm tap. "Confirm <place>" calls `createPlan` (:133-135, :160). "Go back" and the header back both drop the pick (:161, :175), so you can untick, re-tick or change step 1 and the pick is made again from scratch. The ticked list is hidden while the pick is shown, and places load only once, so a held pick cannot go stale under you.
- Step 3 shares `simpleShareMessage` with the one place. The text reads "At <place>. Say if you're in." with the day, the agreed window, the link and the code, and no vote wording (:140-144, simple.ts:55). The step 2 caption, the confirm hint and the step 3 heading and hint are now true.
- 4 taps to share (Next, Let Tilly pick, Confirm, Share), within 6.
- Each ask has a test. All four new tests fail on the old code: the `tilly-confirm` step did not exist, the old code took `places[0]` (the unticked one), and the old button was on whenever any place was listed.
- Two edge paths are still open: findings 2 and 3, both minor. Finding 1 is a separate defect the fix did not cause.

fix2 "Known limits", judged:
- "Members.tsx and the plan home still use `inviteMessage`" for a shape D plan: not true, and the real gap is worse. A shape D plan is `locked` at creation, so Members never shows any share for it (finding 1).
- The "counted in by the organiser" line on step 3 for shape D was there before fix2 and the fix did not make it worse. Not counted.
- "36 typecheck errors": not reproduced. Here typecheck exits 0 with no errors, so none comes from this diff. The 36 were most likely from the fix2 session's setup.

"Use these 3 / these 2": unchanged in behaviour. For a non-RSVP plan `shareNames` is `optionNames` and the window is `proposedWindow`, as before. The old test "a Simple mode plan is shared in 4 steps and at most 6 taps" passes unchanged.

Findings:
1. [major] apps/mobile/src/features/plan/screens/Members.tsx:40, :141, :179-182 (with NewPlan.tsx:169) After step 3, a "Let Tilly pick" plan can never be shared or added to again.
   - Shape D is `locked` the moment it is made (routes.ts:562-570). Members shows the link, the WhatsApp share, the keycode and "Add from crews / contacts" only when `isOpen(plan.status)`, and `locked` is not open.
   - Real case: the organiser taps "Let Tilly pick", confirms, then taps "Skip sharing for now" (NewPlan.tsx:169), which promises sharing later. Plan home's "Who's coming … Invite more" opens Members with no link, no code and no way to add anyone. A "Just you for now" Tilly plan can then never reach a friend. A friend who missed the first message cannot be sent it again, even though shape D takes late joiners (plan/12 1.1, row 44).
   - fix2 did not cause this: it was already true at round 1's head. It is reported here because this round checks every place the plan can be shared afterwards. fix2's "Known limits" describes it wrongly.
   - Fix: on Members, show the share block and the add rows for a locked shape D plan too (`open || (isRsvp(plan) && plan.status === "locked")`). Share the shape D message there, not `inviteMessage`: the one place, "Say if you're in", no vote, one helper used by both screens. Add a test that opens Members on a locked shape D plan and checks the message.
2. [minor] apps/mobile/src/features/plan/screens/NewPlan.tsx:140 with :175 Step 3 can share the wrong message on a Tilly plan.
   - The header back stays live while `createPlan` is running ("Go back" is off while busy, the header back is not). It clears `tillyPick`.
   - Case: tap "Confirm <place>" on a slow network, then the header back. The request still completes, so step 3 opens on the locked one-place plan with `tillyPick` null. `shareNames` then falls back to every ticked place, and the message reads "Pick the one that works: A, B, C." under the "Friends say if they're in" hint.
   - Fix: take the shared place from the created plan (its one option or locked place), not from screen state. Also turn off the header back while `busy`. Add a test with a held `createPlan`.
3. [minor] apps/mobile/src/features/plan/screens/NewPlan.tsx:112-118 and :133-135 A double tap on "Confirm <place>" can make two locked plans.
   - Neither `create` nor `confirmTilly` checks a guard set at once. The button turns off only after `busy` re-renders, so two presses in the same frame each call `createPlan`.
   - "Use these" had the same gap before, and the old direct Tilly tap did too, so this is not worse. It is still open on the new confirm.
   - Fix: a ref that is set at once (`if (inFlight.current) return`) in `create`.
4. [minor] apps/mobile/src/features/plan/logic/simple.ts:44-47 with packages/huddle-engine/src/v2/plan.ts:31 A Tilly plan is stored with lock reason `organiser_pick`, not `concierge_pick`.
   - So plan home's why line reads "<Organiser> picked <place>." It never reads "Plansy's pick, confirmed by <organiser>." (plan/12 1.0, and acceptance row 8: "Shape D with reason `concierge_pick` and an honest line"). `COPY.tillyPickLine` is never used.
   - fix2 did not cause this. Now that a confirm tap exists, the honest line could be shown.
   - Fix: let `createPlan` take `concierge_pick` for a shape D plan made by "Let Tilly pick" (contract and API, outside features/plan). Send it from `tillyBody`, and test the line on plan home.
5. [low] apps/mobile/src/features/plan/__tests__/loopScreens.test.tsx:164-177 The new tests use only the "Go back" button. None covers the header back on the confirm step, going back to step 1 and changing the day or occasion before a new pick, or a failed `createPlan` that is retried. The code handles these today (apart from finding 2), but nothing guards them. Fix: one test per path.
6. [low] apps/mobile/src/features/plan/logic/copy.ts:24-30 and NewPlan.tsx:130
   - `shareTitleRsvp` is the same text as `shareTitle`, so the switch on :269 does nothing.
   - The caption says Tilly "chooses one of the places you kept", but it always takes the top ticked place. If the server refuses that place (409 "doesn't fit everyone's needs"), "Let Tilly pick" offers the same place again until the organiser unticks it.
   - Fix: drop the duplicate key. Either say "picks the top place you kept", or skip a refused place on the next pick.

Rules: the diff touches only `apps/mobile/src/features/plan/` and its hand-over. It has no personal data, secrets, hard-coded paths or workflow changes. No AI credit in its commits. `main` is not touched.

Tests run (this session, on 0aee6ee5, after `pnpm install --frozen-lockfile --config.strict-dep-builds=false` and `pnpm --filter "@tonightly/mobile^..." build`, both exit 0):
- `timeout 900 pnpm --filter @tonightly/mobile exec vitest run src/features/plan`: `Test Files  5 passed (5)`, `Tests  130 passed (130)`, exit 0.
- `timeout 900 pnpm --filter @tonightly/mobile typecheck`: `tsc --noEmit && tsc -p tsconfig.node.json`, exit 0, 0 errors.
- Not run: lint, the full suite, database tests, the browser walk and Maestro. No CI.

Tests: pass
Verdict: fix needed
