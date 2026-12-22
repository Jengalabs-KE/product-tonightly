# pfw5-rev: review of the guest premium-feel work

Status: finished

22 Dec 2026. Ran as: the model set in the brief, effort high. (The model name is left out of committed files; it is given in the session's reply.) No helpers were started.

## Result

`.review/pfw5-r1.md`: 11 findings, 0 blockers, 3 majors, 8 minors. **Not ready to land.**

1. A fast change of mind can drop the guest's last tap and save the opposite answer.
2. A vote that was never sent looks saved, and leaving the page loses it.
3. With `idecide` also merged, the web app does not build. Git shows no conflict there.

## What changed

Only `.review/pfw5-r1.md` and this file. No product code. The trial merges were local and are gone.

## Tests run

```
main + pfw5
guest tests            Test Files  25 passed (25)    Tests  261 passed (261)
apps/web, all          Test Files  99 passed (99)    Tests  1722 passed (1722)
guest browser tests    48 passed (29.7s)
typecheck, guest lint, build: exit 0

main + pfw5 + pfgaps + guest-plan-persistence + idecide
typecheck and build    FAIL (finding 3)
with that one prop added locally:
guest browser tests    52 passed (31.0s)
plan view tests        Test Files  12 passed (12)    Tests  477 passed (477)
typecheck, build: exit 0
```

The guest tests (`27 passed`, `291 passed`) and contracts tests (`22 passed`, `308 passed`) on the combined tree ran before that prop was added.

## Done when, line by line

- **Independent review on a local merge, not pushed:** done.
- **Double taps, changes of mind, slow and failed requests, replies out of order, leaving or reloading, a removed guest, a decided plan:** done in a real browser with made-up plans. An ended plan was checked by reading only.
- **Skeletons, press on disabled controls, Reduce Motion, keyboard:** done. Screen reader by reading only.
- **Trial merges, with the files that conflict:** done, each alone and then one after another. `idecide` says finished, so it was included.
- **Guest tests and guest browser tests:** done.
- **`.review/pfw5-r1.md`:** written.

## Known limits

- No real phone and no real screen reader. No database tests, no real-API browser walks, no mobile tests.
- Slow and failed requests were made by holding or answering calls in the browser.
- This branch has the name it was given, not `cloud/tonightly-<task>` as the repository rules ask.

## What is left

- Fix findings 1 and 2 (and 4 with them) on the pfw5 branch, then a short check round.
- Whoever lands the second of pfw5 and `idecide` adds the missing prop (finding 3).
