# pxrows2

Status: finished

Effort: medium. Model: as set in the brief; not named here, as the repository is public and names no AI tool.
Started from main at e15619795. Main had not moved when the rows were done.

## Said first: nine rows, not ten

docs/OPEN-ITEMS.md had nine rows beginning "pfp7 round 2": #1 to #8 and point 2. All nine are closed and taken out.

## What changed (phone app only; one commit a row)

| Row | Change | Test in `apps/mobile/src/features/me/__tests__/takenBack.test.tsx` |
| --- | --- | --- |
| #1 | Each consent has its own queue, so each withdrawal goes out in its own tap. | "several permissions taken back in a row" |
| point 2 | Tilly, Explore's location and the picks do not use a yes that is being taken back, also from a read that set out before it was saved, and on pages that stay open. | "a permission on its way off is not used" |
| #6 | A next page asked for before a block or a deleted Take is dropped (Seen, Activity, a place's Takes, your Takes, the Takes tab). | "a next page that was asked for before a block" |
| #2 | "That wasn't saved" only for 400 to 499; otherwise "We couldn't confirm that was saved". | "what the line says after an error" |
| #3 | Today and Explore show the line, above the tab bar. | "the line about a choice that was not saved" |
| #4 | A read is not used when the signed-in state changed since it set out. | "I'm under 18" |
| #5 | A given-up choice that fails late is read again; a saved newer choice takes the line away; no old "Saved" note after food details are deleted. | "a choice that was given up" |
| #7 | A 403 or 404 that is not from our API keeps what is on screen. | "a 403 or a 404 that is not from our API" |
| #8 | Find friends and an invite say "Saving…" while an unfollow is on its way. | "an unfollow on its way" |

## Older tests touched (no assertion changed, none skipped)

- Six refusals that expect "That wasn't saved" now refuse with 400, not 500 (four in keptChoices, two in premiumFeel), as row #2 asks.
- onePersonStores: two new stores added to its list. harness: one new helper, `foreign`.

## Tests run

New file: 25 tests. 22 were seen red with that row's change taken out. The other three pass either way and only guard:
Explore measuring again after a refused withdrawal, and the line's words for a 400 and a 429.

The whole phone app, `vitest run` in four parts, one after the other, nothing beside them, on the last code commit:

    Part 1   Test Files  47 passed (47)    Tests  649 passed (649)
    Part 2   Test Files  47 passed (47)    Tests  665 passed (665)
    Part 3   Test Files  47 passed (47)    Tests  846 passed (846)
    Part 4   Test Files  46 passed (46)    Tests  758 passed | 2 skipped (760)

That is 187 files, 2918 passed, 2 skipped, none failed. apps/mobile types (both tsconfigs) and lint: clean.
An earlier run of part 3 had one failure, an old colour role in the new line; fixed, then all four parts run again.
No database step, no GitHub Actions. No test is still running.

## Done when

- Every row closed with its test or named as left: yes, nine closed; "pfp7 round 1, #11" left for a real phone.
- Counts in the hand-over: above.
- Pushed, and no test running: yes.

## Known limits

- Nothing was looked at on a phone, simulator or browser. New to look at: the line on Today and Explore.
- The line is still not on other pages that draw their own frame (row #3 asked for the two tabs).
- A Tilly page opened while a withdrawal is on its way asks again even if the server then refuses it. It errs on the careful side.
- The assigned branch's name does not follow the naming rule in the repository's rules file. It was used as assigned; rename when landing.

## What is left

Landing by the orchestrator, and the phone check.
