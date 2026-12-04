Round: 1
Findings: 6
Blockers: 0
Majors: 1

Reviewed: `origin/oracle/plsterms` at 9c6cc472cf8c46254fce3aa32ca73ce2b423e653, against its fork point on main 801de84d (`git diff origin/main...origin/oracle/plsterms`). Main has since moved to e0b900dd; that does not change this diff.

## Was round 1 earned?

- Build "Done when" with a test per edge case: yes. The five lines are in the review brief, and each has named tests (see below).
- Builder ran the tests its diff touches and pasted counts: yes ("Test Files 16 passed (16)", "Tests 235 passed (235)"; rules-gate alone "Tests 49 passed (49)").
- Lint: yes, pasted as passing.
- Typecheck: run, but it failed in the builder's sandbox (36 errors, said to be missing workspace modules only). It passes here once the workspace packages are built (see Tests), so this is not a finding.
- Self-check and known limits: yes, both there and specific.

## Send paths checked

Every free-text post in the phone app (`git grep '.call("...")'` over `apps/mobile/src`, tests left out):
`createTake` and `updateTake` (Composer), `createTakeComment` (TakeView), `postMessage` in PlanHome chat, `postMessage` twice in Square up. All five buttons now go through `gate.guard`. No other screen calls `postMessage`, `postPartyMessage` or passes a pitch `note` or lock `thenNote`. The plan outbox sends only votes. Reading is untouched: no list or get call is gated.

## Findings

1. [major] apps/mobile/src/features/night/screens/SquareUp.tsx:145 with apps/mobile/src/features/rules-gate/useRulesGate.tsx:63-64. "Share in the plan chat" sits inside the "Before you share" sheet. On a first share the gate calls `onAsk` (closes that sheet) and `setOpen(true)` (opens the rules sheet) in the same render. Both sheets are React Native `Modal`s, and the kit's `Sheet` unmounts its Modal when closed (packages/ui-native/src/components/Sheet.tsx:22). On iOS, a Modal that mounts while another Modal is still being dismissed is often never presented. If that happens, the rules sheet is invisible, `asking.current` stays true, and every later tap on "Share in the plan chat" returns at useRulesGate.tsx:47 and does nothing until the person leaves the screen: the bill split cannot be shared at all. The jsdom tests cannot see this. Not proven on a phone; it is a known iOS pattern, and this is the only gated button that sits inside another sheet. Fix: ask for the rules on "Share the split" (`review`, SquareUp.tsx:135) before the "Before you share" sheet opens, so two sheets never swap; then check the flow once on an iPhone.

2. [minor] apps/mobile/src/features/rules-gate/useRulesGate.tsx:47,54. `asking` is reset only by "I agree" or "Not now". Any way the sheet goes away without one of those (finding 1, a sheet that fails to present, a re-render that drops it) leaves that screen's send button silently dead. Fix: reset `asking` whenever the sheet is not open (for example in the Sheet's close path and an effect on `open`), so a stuck gate asks again instead of doing nothing.

3. [minor] apps/mobile/src/features/rules-gate/useRulesGate.tsx:74-84, and gate.test.tsx "signed out: asks, and agreeing keeps nothing for nobody". With no signed-in account, "I agree" stores nothing and still runs the send (`null !== null` is false). The test locks this in. Not reachable in normal use (Composer shows "Sign in to write a Take"; the API refuses), but it is a path where something is sent with no recorded acceptance. Fix: with no account, do not send; send the person to sign in, and change the test to expect no send.

4. [minor] apps/mobile/src/features/rules-gate/RulesSheet.tsx:8 and rules.ts:22-33. The sheet is titled "Plansy community rules" and "I agree" is stored as acceptance of the rules, but it shows 10 of the document's rules and gives no way to read the rest. Left out, among others: "Review places and events you actually went to", "If you got something free ... say so in the review", "Venue owners and staff must not review their own venue or a competitor", "Post photos you took", the staff-naming limit, and the appeal and report lines. Nothing added is wrong (finding is about what is missing, not invented), but a person accepts rules they were not shown. Fix: label the list as the main points (for example "The main rules", using document words), and add "Read all the rules" once a rules page or link exists; record that link as a follow-up if it cannot be done now.

5. [minor] Scope note for the store checklist (docs/store/listing.md:352, item 4). The goal covers Takes, comments and plan chat, and that is done. Other user content still goes out with no acceptance: party details (`createParty`, NewParty.tsx:36), event poster submissions (`createSubmission`), and profile edits (`updateMyProfile`). Item 4 ("accept terms before posting") should not be marked ready on this part alone. Fix: a later part gates those, or the checklist says why they are out.

6. [low] apps/mobile/src/features/rules-gate/rules.ts:12. `RULES_VERSION = 1` is said to match "Version: CR-1", but the document's version is still the blank `[CR-1]` (and "Version 0.1" in its header). The word-for-word test catches a line removed from the document, not a version change or a new rule. Fix: when the document gets a real version, have rules.test.ts read the "Version:" line and fail if it does not match `RULES_VERSION`.

Process notes (not counted): the builder edited two test files outside its list (me/__tests__/screens.test.tsx, takes/__tests__/didYouGo.test.tsx), said so and why; the edits only seed acceptance before posting. It also used one Python command to edit a file, against the "Write/Edit only" brief rule, and says so. No secrets, personal data, workflow changes or `main` changes in the diff. No vendor or AI name in the diff.

## The build's "Done when", judged

- Each of the five send calls is blocked until acceptance (test per call): met. takes.test.tsx (createTake, createTakeComment), planChat.test.tsx (PlanHome postMessage), squareUp.test.tsx (share, post again). Each checks zero writes before "I agree", one after, and none on a double tap. Caveat: finding 1 on iOS.
- "Not now" loses no typed text and sends nothing (test): met. gate.test.tsx "Not now sends nothing, closes the sheet and keeps the typed text"; the five screen tests check the box still holds the value and zero writes.
- Acceptance is per account and per rules version (test): met. gate.test.tsx "another account on the same phone is asked again", "switching account while the screen is open", "a new rules version asks again"; rules.test.ts "keeps one yes per account", "a yes to another version of the rules does not count". Key is `tonightly.rules.accepted.<account id>` in the keychain, so a yes never carries to another account after sign-out.
- The summary adds no rule not in the community rules document: met. I checked each of the 13 pieces against docs/legal/04-community-rules.md by hand; all are word for word (bold marks removed), and rules.test.ts enforces it. See finding 4 for what is left out.
- The hand-over says `Status: finished` and is pushed: met (.handover/plsterms-build.md, in 9c6cc472).

## Tests

Setup: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then built analytics, geo, fixtures and huddle-engine with their own build scripts (the first test run failed to load `@tonightly/analytics` before that; nothing from the build is committed). All runs on 9c6cc472, each under `timeout`.

- `pnpm --filter @tonightly/mobile exec vitest run src/features/me/__tests__/screens.test.tsx src/features/night/__tests__/screens.test.tsx src/features/rules-gate src/features/takes/__tests__/didYouGo.test.tsx` (the eight files in the brief):
  "Test Files  8 passed (8)", "Tests  146 passed (146)".
- `pnpm --filter @tonightly/mobile typecheck`: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors).
- `pnpm --filter @tonightly/mobile lint`: pass (`eslint .`, no output).
- Not run: none of the listed files was skipped. Nothing here exercises a real phone, so finding 1 is untested by any run.

Tests: pass
Verdict: fix needed
