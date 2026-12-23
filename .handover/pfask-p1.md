# pfask-p1: Book on every bookable answer

Status: finished

Run: pfask-p1-a1. Model: Sonnet 5.6 (claude-sonnet-5-6), effort medium. Branch: `oracle/pfask-p1-a1`. Nothing pushed.

## Founder said

(nothing)

## What changed

People can now book from any of Tilly's answers that can be booked, not only the first big card.

- `4b9b995ca` (minor 3): each row has a small Book button, by the same rule as the card (`hasBookingAction`, and the caller passes `onBook`). A screen reader hears "Book <place name>". It opens the same sheet; nothing is sent until Send request. `TurnView.tsx` needed no change: it already hands `onBook` to the rows.
- `3a97f9c30` (minor 2): the Ask-screen test now proves the sheet opens with that answer's title and reason.
- Minor 1 (place page test): left alone, as ordered.

main already had neither item. My base is `76cfb9e5c`; `origin/main` has moved on. In this feature only `model/useTilly.ts` changed there (`11a3e8cd5`, pxnightm), a file I did not touch. I did not merge main.

## Tests

- Item 1 failed first: `bookRow.test.tsx` before the button, `Tests  8 failed | 1 passed (9)`.
- Item 2 is a test of code that was already right, so it could only fail on broken code. With the sheet's reason deliberately broken, the new test failed (`1 failed | 1 passed | 17 skipped (19)`). The break was reverted and is not committed.
- After item 1: `bookRow`, `screen`, `plan/__tests__/sheet`, `anywhere`: `Test Files  4 passed (4)`, `Tests  106 passed | 2 skipped (108)`.
- After item 2: `screen`, `bookRow`: `Test Files  2 passed (2)`, `Tests  28 passed (28)`.
- Mobile lint and typecheck on the final code: `Tasks:    6 successful, 6 total`.
- One old assertion changed on purpose: the Ask-screen test expected exactly one Book on the screen. Rows now have their own.

## Done when

- Chat row, with and without a booking action: `bookRow.test.tsx`, "a chat row has Book…", light and dark.
- Second result, with and without: "the second result has Book only where…", light and dark.
- Level 2 result, with and without: "a first result found further out (level 2)…", light and dark.
- Screen reader hears the name with Book: the same tests look the button up by the name "Book Amani Grill".
- Light and dark snapshots updated on purpose: 8 screenshots in `ask/dev/shots/{light,dark}` (03, 04, 06, 08), re-shot from a web build with the made-up Tilly. No page errors. The old pictures dated from 30 Nov, so they also show design changes made since then.

## Left (not in this task's files or rule)

- The other 11 screenshots per theme are still the 30 Nov ones. `ask/dev/walk.mjs` can no longer run past its voice step (voice now says "coming soon"), and the README still describes that walk. I re-shot the 4 row screens with a short script of my own, not committed.
- The pick card's Book is still spoken as just "Book". Adding the name would break two tests in `plan/__tests__/sheet.test.tsx`, which the plan feature owns. Small follow-up: add `label={`Book ${o.title}`}` to the card and update those two tests together.
- The Tilly sheet on other screens (`ask/anywhere/TillyAnywhere.tsx`) passes no `onBook`, so it has no Book anywhere, card or rows. Spec 2.6 may want it there too. It would need `onBook` and a `BookingSheetHost`.

## For the orchestrator

- `STATUS.md` line: "pfask p1: Book now shows on every bookable Tilly answer on the Ask screen (rows too), spoken with the place's name. Follow-ups: the card's spoken name; Book in the Tilly sheet on other screens."
- `docs/OPEN-ITEMS.md`: I found no row for this (searched for pui19, OptionRow and the Book wording), so none to delete.
- Also for the record: CLAUDE.md rule 4 puts feature builds on Opus; this run was launched on Sonnet, as the brief said.
