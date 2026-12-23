# pf35d-p1: "Simply decide" shows only what it takes (F6)

Status: finished
Model: Sonnet (claude-sonnet-5-6), effort medium. Run pf35d-p1-a1.
Base: origin/main f086470a8. The branch had no commits, so it was fast-forwarded there before the first one ("Start from origin/main").

## Was the fault still there?
Yes. `Pitches.tsx` showed In, Maybe and Pass (and the swipe view) on Simply decide plans, and the server refuses all but In.

## What changed
- `apps/web/src/consumer/plan/Pitches.tsx`, Simply decide only:
  - One button per place: "I'm in", and "Picked" with a tick on the chosen one.
  - One tap changes the pick. Tapping the picked one takes it back (`clearVote`; the server allows it). The person stays "in".
  - No swipe view or List/Swipe switch. Heading "Which works for you?", and the choices are a named group.
  - Picks and take-backs are sent one after another. A failed one puts the mark back and says so.
  - A one-place plan (RSVP or pick-a-time) offers no pick, because the server would refuse it.
- `kit.tsx`: `Chip` takes an `aria-label`. `plan.css`: the single button does not take the three-button column width.
- The full vote draws exactly as before (its snapshots are unchanged).

## One judgement call: the words
The order quotes "This one works for me" and says guests already see this. They do not: that phrase is nowhere in the code. Guests see "I'm in", "Picked" and "Which works for you?", so I used those ("use the same words"). If the quoted phrase was meant, it is a one-line change in `PitchRow`.

## Tests
- New: `_tests/simple-pick.test.tsx` (choices, group name, change, take back, failed save, one-place plan).
- `pnpm --filter @tonightly/web exec vitest run src/consumer/plan`: "Test Files 15 passed (15)", "Tests 497 passed (497)".
- Four snapshots updated: `plan-note-member`, `-organiser`, `-empty`, `-editing`. Their fixture is a Simply decide plan (`views.tsx:23`). No other snapshot moved.
- `pnpm turbo run typecheck lint --filter=@tonightly/web --filter=@tonightly/tests`: "Tasks: 9 successful, 9 total" (before the last class-name change).
- Journey, whole run: "16 passed (3.1m)", F6 among them. **It passed only with a temporary, uncommitted change to `createAccount` (below).** It ran before the last CSS class change, which touches no selector.
- Keyboard: the journey changes the pick with Enter and takes it back with Space. Screen reader: roles, names and pressed state are tested; no real screen reader was used, and nothing was looked at by eye.
- The first run used 4 browsers. Later runs were to use `--workers=1` (orchestrator's message); none was needed.

## Done when
- F6 journey case passes: yes, with the temporary change below. It does not pass on a clean checkout until that is fixed.
- No choice on the page can be refused for its kind: yes. Simply decide sends only "in" or a take-back, and one-place plans offer nothing. (A plan that is decided or closed meanwhile is still refused, with the server's words.)
- Full vote's tests unchanged and green: yes. No test of the full vote was edited.

## Journey is broken on origin/main (not fixed here)
`createAccount` in `tests/journey/support/steps.ts` waits for `getByTestId("account-ask")`. Signed out, `/plans` now shows `NoAccountPlans` (`apps/web/app/(consumer)/plans/page.tsx:9`), which has no such box, so 13 of 16 cases failed there, full vote included. Likely from pf27, which landed after the journey (inference from the commit order). For the run I used `page.getByRole("link", { name: "Create account" }).filter({ visible: true }).first().click()` and then put the line back. That one line would fix it.
Also: this Playwright version's browser is not installed; I set `PW_CHROMIUM=/home/ubuntu/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome`.

## Journey files changed
- `faults.journey.ts`: the F6 case is now a normal passing case (its old steps clicked the removed "Pass").
- `support/steps.ts` `memberVote`: in Simply decide it presses "I'm in"; the group journeys need this.

## Phone (report only, not fixed)
Same fault. `apps/mobile/src/features/plan/screens/Vote.tsx` never checks the mode: the list draws `HuddleVote` (line 197) and the swipe view In, Maybe and Pass (lines 154 to 165) on Simply decide plans too. It already takes a vote back (`cast(p, null)`, line 197).

## Left, and shared lines
- `main` has moved (4 commits, to f4032ee60). None of the files changed here moved. Not merged.
- STATUS.md was not edited. Suggested line: "pf35d-p1 (F6): web Simply decide shows one pick per place, change and take back. Open: phone vote screen has the same fault; journey `createAccount` is broken on main since the signed-out plans page changed."
- No shared-type or contract lines changed.

## Founder said
Nothing.
