Round: 2
Findings: 3
Blockers: 0
Majors: 0

Reviewed: `origin/oracle/pui19` at `9cb24eeba1035f982805f9742b57207152a1956b`. Diff read: `git diff 582fa223 origin/oracle/pui19` (8 files, the fix only). Also read: `.review/pui19-r1.md`, `.handover/pui19-fix1.md`, and the code the fix calls into (`TurnView.tsx`, `PlaceScreen.tsx`, `Result.tsx`, `booking/Sheet.tsx`, `booking/item.ts`, `packages/huddle-engine/src/decide.ts`).

## Round 1 majors

1. **Fixed.** The brief's "Done when" had no tests. The fix answers it with tests that go through the real entries:
   - `apps/mobile/src/features/ask/__tests__/screen.test.tsx:111` renders `AskScreen`, taps `book-this` on Tilly's pick card and finds the sheet.
   - `apps/mobile/src/features/plan/__tests__/sheet.test.tsx:412` renders `PlaceScreen`, taps Book, finds the sheet with the page's venue, and checks 0 approvals.
   - It's on: the existing end-to-end test, unchanged and passing.
   Two of these assert less than their names say (findings 1 and 2). That is minor, not a reason to reopen the major.

2. **Fixed.** In the running app, Tilly's pick card now shows Book, and Book opens the sheet.
   - `AskScreen.tsx:172` passes `onBook: openBookFromOption`. `TurnView.tsx:73` spreads the handlers into the card unchanged.
   - `OptionCard.tsx:84` shows Book only for a place that carries `request_table`, `book`, `message_venue` or `call_yourself` (`hasBookingAction`, `:23`). An event never shows it, even with a `request_table` action.
   - There is one `BookingSheetHost`, at `AskScreen.tsx:277`, and none in the card.
   - Tests: "Tilly's pick card, as the Ask screen draws it..." (`screen.test.tsx:111`); "an event pick has no Book on it" (`screen.test.tsx:124`); "a place with no booking action, and an event, show no Book" and "one host serves the screen..." (`sheet.test.tsx`, the "Book on Tilly's answer" block).
   - The one-host test would catch a per-card host coming back. A second host would take over the sheet, remount it and lose the typed name.
   - Book shows only on the big pick card, not on the rows (finding 3).

Minor 7 (real-entry tests and a plan filter for reasons) is fixed in part: the place page is rendered, but its reasons are not checked (finding 1). Low 11 (one host) is fixed.

## Round 1 attacks run again

- **Book on Tilly's answer, in the real screen:** it works. Handlers go from `AskScreen` through `TurnView` to `PickCard`, and the sheet opens. Nothing is sent when it opens: `openBookFromOption` only calls `openBookingSheet`.
- **Book ignores the answer's actions:** fixed. A place with only `plan_this` and `directions` shows no Book.
- **A host per card:** gone. The card mounts no host. One host is mounted for the Ask screen.
- **Host order across screens:** `Sheet` renders in a React Native `Modal`, so the newest host draws the sheet over whatever screen is showing. `ask.tsx` is a stack route, not a tab. A place page pushed from Ask registers a newer host and gets the sheet. When it is popped, Ask's host takes over again. Nothing here got worse.
- **Personal reason on a plan's sheet:** see the next section.

## Can a personal reason reach a plan's sheet?

No, not from any real entry today. There are three real callers of `openBookingSheet`:
- Place page (`PlaceScreen.tsx:184`): no `plan`.
- Tilly's answer (`OptionCard.tsx:32`): no `plan`.
- It's on (`Result.tsx:142`): has a `plan`. Its reasons are `result.reasons` from the Huddle engine (`packages/huddle-engine/src/decide.ts:197-209`). Those are group sentences only: "Most liked", "nobody said no", "fair travel for all", "fits everyone's budget", "easy to book", "Best fit for the group's taste", and "The organiser picked it after a tie". None is about one member.

`visibleReasons` (`booking/item.ts:61`) is an opt-in filter. It drops a reason only when the caller flags it `personal: true`, and no caller does. So it protects nothing today, and a future plan entry that passes plain strings would get past it. The hand-over says this plainly. I do not count it as a finding: no current path leaks, and the rule is in the one function every entry goes through.

## Other places that mount `OptionCard`

`PickCard` and `OptionRow` are mounted only by `TurnView.tsx:74-75`, and `TurnView` only by `AskScreen.tsx:272`. That screen has the host. No other screen draws these cards, so no Book button does nothing.

## The rewritten "Q11" tests

No check was weakened.
- "by default a card has no Book button" became "a card whose caller passes no onBook has no Book button". It is the same assertion.
- "when a caller turns it on..." became "a place with a booking action shows Book...". It still asserts the venue card and the reasons `["Open late"]`. It now mounts `<BookingSheetHost />` beside the card, because the card no longer mounts one. The option gained a `request_table` action, because Book now needs one.
- Two tests were added: no booking action or an event shows no Book, and one host keeps what was typed.

## Findings

1. [minor] `apps/mobile/src/features/plan/__tests__/sheet.test.tsx:412` The place-page test's name says "filled in with the page's venue and its reasons". It checks the venue name and 0 approvals, but no reason. Round 1 finding 7 asked for `placeReasons` and the hours rewrite in `PlaceScreen.tsx:186` ("Open now · until …" → "Open till …") to be tested through the page. They still are not, so a break in the page's reasons would pass. Fix: also assert `booking-reason` texts against the reasons the page shows for `PLACES[0]` (for example, a fixture that is open now gives "Open till …").

2. [minor] `apps/mobile/src/features/ask/__tests__/screen.test.tsx:111` The Ask-screen test's name says "Book opens the sheet filled in". It checks only that a `booking-venue` exists. It does not check that the sheet shows the pick's title, that the reason is the card's `why` line (the row's "the reasons match the card's"), or that nothing was sent. A wrong venue or reason through the real screen would pass. Only the card-level test in `sheet.test.tsx` checks the reason. Fix: inside `booking-venue`, assert the pick card's title and that the `booking-reason` texts equal the card's `why`. Assert 0 approvals.

3. [minor] `apps/mobile/src/features/ask/components/TurnView.tsx:74-75` and `apps/mobile/src/features/ask/components/OptionCard.tsx:116` Book shows only on `PickCard`. That is the first option, in results mode, at `level === 1`. In these real cases Tilly's answer has a bookable place but no Book:
   - In chat mode (`compact` rows), every option is an `OptionRow`, so no answer has Book.
   - The second and third results never have it.
   - A first result at `level` 2 or 3 never has it.
   Spec 2.6 puts Book on "a Tilly answer". The person can still reach Book through Details, then the place page, so this is not a broken rule. The hand-over lists it as a known limit. Fix: add a small Book action to `OptionRow` when `hasBookingAction(o)` and `h.onBook` are set, or record in the spec that Book on Tilly's answer means the pick card only.

## Rules (CLAUDE.md)

- No secrets, phone numbers or real personal data in the fix. A search for those patterns found nothing. The test name "Zawadi" is a made-up first name typed into a form.
- No workflow files changed, and `main` was not changed. The fix commit carries its own part trailer and no AI credit line.
- Note, not a finding: the fix hand-over says it ran as "sonnet, medium". The task was a feature fix, which CLAUDE.md rule 4 puts on Opus. The orchestrator should check whether the brief asked for that.

## Tests

These ran on a clean worktree at `9cb24ee`. Setup: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then `pnpm build` in `packages/{analytics,fixtures,geo,huddle-engine,ranking}`. All passed.

- `timeout 900 pnpm exec vitest run src/features/ask/__tests__/screen.test.tsx src/features/plan/__tests__/sheet.test.tsx` (in `apps/mobile`):
  `Test Files  2 passed (2)`
  `Tests  54 passed | 2 skipped (56)`
  The 2 skipped are the shots block, which runs only with `SHOTS_HTML`.
- `pnpm lint` (in `apps/mobile`, `eslint .`): exit 0, no output.
- `pnpm typecheck` (in `apps/mobile`, `tsc --noEmit && tsc -p tsconfig.node.json`): exit 0, no errors.
- Not run: the browser walks `plan/e2e/walk.mjs` and `night/e2e/walk.mjs` (round 1 finding 12, left on purpose). They need the app served in a browser. No test here needs a database.

Tests: pass
Verdict: minors only
