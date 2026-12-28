# pxvenue2

Status: finished, not landed. Built on main `38d5ae279`. Code commit: `3c575e1`.
Model and effort I ran as: the model the brief names, effort medium. No helpers.

## What changed

All seven findings of `.review/pvven-r1.md` were still open on main. All seven are done, in `apps/web/app/(venue)/` only.

1. **Signing out clears the unsent claim from the tab**, for every venue, also when the API cannot be reached. It also goes when another tab signs out, when a session is ended by the API or has run out, and when another account takes over. A reload, or a renewed token for the same person, keeps it. The claim steps now start fresh for each person, so nothing typed by one shows for the next. (`_lib/session.tsx`, `_lib/draft.ts`, `ClaimFlow.tsx`)
2. **Tag names (finding 2):** "Gluten-free", "Kid-friendly" and "Self-serve". The test reads the tags from the migrations, not a made-up list. (`_lib/format.ts`)
3. **Reload (finding 3):** goes back to "How will you prove it" when the way picked is no longer open, or a claim by link has no link. (`ClaimFlow.tsx`)
4. **Arrows (finding 4):** left alone while Alt, Ctrl or Cmd is held, on the choice cards and in the sidebar. The sidebar now handles Left and Right itself, because the shared kit takes them with Alt too. (`_lib/radios.ts`, `Shell.tsx`)
5. **Tests for the five breaks (finding 5):** see below.
6. **Down then Up at once (finding 6):** the page follows the focus; Right then Left too. Also, "stay" with unsaved changes now keeps the focus in place for Left and Right. (`Shell.tsx`)
7. **A refused call (finding 7):** tried again only for the account it was sent with. A late refusal of the first person's call no longer signs the next person out. (`_lib/session.tsx`)

## Tests

- Before the repair, with the new tests in: `Tests  22 failed | 156 passed (178)`.
- After, the venue tests: `Test Files  23 passed (23)`, `Tests  178 passed (178)`. There were 146 before.
- After, with three files beside them (`test/no-device-number`, `test/stale-page`, `src/legal-links`): `Test Files  26 passed (26)`, `Tests  208 passed (208)`.
- Type check of `apps/web`, and lint of the venue folder: clean.
- No existing test was weakened. `dom.ts` can now press a key with another held, and `claim.tsx` exports its made-up session.

The five breaks, each made again and then undone:

| Break | Result |
| --- | --- |
| Arrows off "How guests book" | `Tests  2 failed \| 2 passed (4)` |
| Arrows off "Remove or correct" | `Tests  2 failed \| 2 passed (4)` |
| No Tab stop on "Remove or correct" while nothing is picked | `Tests  1 failed \| 3 passed (4)` |
| The sidebar leaves without asking | `Tests  3 failed \| 15 passed (18)` |
| A claim by documents stays on its step after a reload | `Tests  1 failed \| 7 passed (8)` |

## Done when

- Each item has a test that failed first and passes now: **yes** for 1, 2, 3, 4, 6 and 7. For 5 the page already worked, so its tests pass on main and fail on each break, as in the table.
- No existing test was weakened: **yes**.
- The hand-over lists what was not reached: **yes**, next.

## Not reached, and known limits

- **Not played in a real browser**, on a phone or with a screen reader. Component tests only. `_e2e/f10.mjs` and the first-screen check were not run.
- **Someone whose session runs out in the middle of a claim starts the claim again.** That is the price of never leaving it on a shared computer.
- **A claim that is being sent takes several calls.** Item 7 covers a refused call only. If the account changes between two of those calls, the later one goes out as the new account. Found by reading, there before, not changed.
- **An open venue page (listing, menu) is not reloaded when another tab changes the account.** The API still decides each save. Found by reading, there before, not changed.
- The shared kit's tab bar still takes Alt+Left on other pages. It is outside this brief's folder.

## Left for others

- `docs/legal/06-cookie-note.md` speaks of drafts in local storage only. The claim draft is in the tab's session storage. The review asks for an entry; the file is outside this brief's folder.
- The database labels of the three tags are unchanged, so any page that shows a label as stored still says "Gluten free".
- No database step, no switch changed. Web only; it can land alone.

## Line for STATUS.md

> ## 28 Dec 2026: the venue page on a shared computer (pxvenue2), tested, not yet landed
>
> Signing out clears an unsent claim from the tab, and a refused call is never tried again as another person. Three tag names read well, a reload never lands on the terms without a link, and the sidebar and choice cards leave browser shortcuts alone. No database step, no switch changed. Not played in a real browser. Limits: `.handover/pxvenue2.md`.
