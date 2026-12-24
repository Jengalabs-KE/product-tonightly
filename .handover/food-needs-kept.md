Status: repaired and checked, ready to land. The full run on the joined result is in `.handover/stack-m.md`
What: saved food needs stay in the account, wherever they are changed. Branch mac/food-needs-kept, from main.

## What holds now
- Server (`PUT /me/sensitive`): a save may carry `was`, the food facts it is based on. If the account holds others by then, it is refused (409) and nothing changes. One person's saves run one at a time. Builds that do not send `was` still work.
- Phone sign-up: nothing is saved before the account is read. Until then the page says it is checking and shows no chips. If it cannot be read, the page says so and offers Try again. What is saved and has no chip is shown in words.
- Web sign-up: the same. Everything saved is shown as a chip.
- Phone and web, Me, Privacy: saves carry `was`.
- A tap on the phone's food page starts from what the page shows at that moment.

- Phone sign-up builds a save from what the account holds, with only what the person did: a ticked need is added, and only a need tapped off is taken away.
- Older app builds (no `was`): the server never takes away an allergy that their sign-up page cannot show. The Privacy page of such a build cannot take off, say, shellfish: it stays, and is still shown. Turning food needs off deletes everything, as before.
- needsAnyOrder.test.tsx: 120 orders of reads, failures, taps, late and lost answers, leaving and coming back, and changes on another phone.

## Where food facts are written
Only `PUT /me/sensitive`, and deleting them when the yes is taken back. The callers: phone sign-up (2 pages), phone Privacy, phone Limits (limits only), web sign-up, web Privacy. Tilly, plans and the rest only read them.

## Earlier tests changed
- lostAnswer: after a save with no answer the account is read before the next save, so one write fewer is sent.
- screens, reskin: wait for the chips, which come after the read.
- one-account, signed-out, privacy-food (web): the stand-in API holds the food facts; the save carries `was`.

## After the first check (round 1: 0 blockers, 3 majors, 5 minors)
- A need tapped and not saved is kept with the sign-up answers, so it is still there when the page is opened again.
- A need put on and taken off again leaves what the account held before it.
- Food needs turned off on another device: Done says so and stays; the next Done goes on.
- The page no longer says "No food needs saved" when something without a chip is saved, and offers no Skip then.
- Phone Privacy: a save that was kept although its answer was lost is called saved.
- The sign-up answers have one current copy for all pages, so a save that is still running for a page that was left cannot undo a tap on the page opened after it.
- Tests for each, and for a refused save on the web.

## Known limits
- A build from before `was` can still take off nut allergy or gluten-free without having read the account.
- The API must be updated before the apps: an older API refuses the new field.

Tests: run on the joined result, see `.handover/stack-m.md`.
