# pfw6 hand-over (rows PF33 and PF34, group W6: venue pages)

Status: finished

23 Dec 2026. Ran as: the model set in the brief, effort high. (Model names are left out of committed files; the model is given in the session's reply.) No helpers were started. Nilay typed nothing apart from the brief.

All three items of group W6 are done. Main had one part of one item already: the venue tabs.

## Item by item

| Item | What was wrong | Fix | Test (`apps/web/app/(venue)/_tests/motion.test.tsx`) |
| --- | --- | --- | --- |
| M4-11 press, tabs | Tabs showed nothing on press | **Already on main** (pfw1's kit press covers the tabs, segments, chips and buttons). No change | "the five venue tabs are the kit's tabs, which press" |
| M4-11 press, rows | List, checklist and tick rows showed nothing | Highlight and dim, no scale (MOTION.md rule for rows) | "list, checklist and tick rows are highlighted, not scaled" |
| M4-11 press, the rest | Choice cards (help, claim, booking method), file pickers, "more details", the logo and plain text links showed nothing | Scale 0.97 and dim 0.85 on the kit's times and curve. Plain text links dim only. Disabled and busy ones stay still. Reduce Motion: no scale | "choice cards, file pickers...", "Reduce Motion drops the scale..." |
| M8-14 progress bar | Animated its width | Full-width bar moved with `translateX`, on the shared curve, only when motion is allowed. A slide, not the scale the scores file suggests: a scale squashes the round end | "moves by transform only..." |
| M9-14 loading | Every venue page loaded as a small still ring | The shared `Loading` is grey blocks: a form by default, three rows where a list is coming (your venues, bookings, Takes, requests). The words stay for screen readers. The WhatsApp card's "Loading…" text uses it too | "is a form in grey blocks...", "is rows where a list is coming" |
| M9-14 waits | "Reading your menu" and "Waiting for your message" had a ring | A still clock. The menu reading also shows three rows where the dishes will land. The claim wait has no skeleton: it waits for the person, nothing is loading | "no venue page draws a still ring while it waits for the server" |

## What must land before this

Nothing that is not on main. pfw1 is already there (commit `426e6c277`), so its branch was not merged again, and no file of its was touched. pf27 landed during this work and is merged in here.

## Shared lines

None. Every changed file is inside `apps/web/app/(venue)/`, which W6 owns. `_lib/config.ts` was not touched (pf22). `venue.css` has a new block at the end.

## Tests run

Only the venue folder's tests, after the last merge of main:

```
npx vitest run --project web 'app/(venue)'
 Test Files  6 passed (6)
      Tests  77 passed (77)
pnpm typecheck (apps/web)        tsc --noEmit, exit 0
npx eslint 'app/(venue)'         exit 0
```

No database tests (nothing there changed). The full suite and the first-screen weight check were not run.

**In a browser** (local dev server, 390 px wide, light, made-up API answers), with Reduce Motion off and on:

- Pressed a venue row, the logo, a checklist row, a choice card, a tick row, a file picker and a tab: each changed. With Reduce Motion on, none scaled.
- The browser found one fault the first test missed: under Reduce Motion, choice cards, the logo and file pickers still scaled. Fixed, and the test now checks it.
- The bar moved by `transform` (180 ms; none under Reduce Motion). No sideways scroll.
- Looked at the home and listing pages, loading and loaded.

## Done when

- **Each item listed with its fix and its test:** yes, above.
- **Type check clean:** yes.
- **What needs a real phone listed, not claimed:** yes, below.

## Needs a real phone (not checked)

- Does a press show within 100 ms on an iPhone (Safari) and a mid-range Android (Chrome)?
- Do rows flash their highlight when you only mean to scroll the list?
- Is the row highlight clear enough in bright light, light and dark?
- Does the progress bar slide smoothly after a save?
- With the phone's own Reduce Motion on: no scale, no slide.
- On a slow phone network: how far does the page move when the content replaces the grey blocks?

## Known limits

- Bookings, menu, Takes, help and claim pages were not looked at in a browser; dark mode was not looked at. Their pressed parts and loading use the same classes and the same `Loading`.
- Page shift was not measured. The grey blocks are a general form or list, not the exact shape of each page. The row blocks have a picture square that booking, Take and request rows do not have.
- Content does not fade in over the grey blocks (MOTION.md asks for it; no W6 item does).
- A tapped venue link does not stay dimmed while the next page loads (that was M4-03, for the consumer shell only).
- The two upload buttons keep a still ring while files go up.

## What is left

- Nothing in W6. The scores on a real phone are the second half of PF32.
- `STATUS.md` was not touched (not a W6 file). Suggested line: "pfw6 (venue pages: press, progress bar, loading): finished, waiting for its check."
- The branch name the session was given breaks the branch-name rule in CLAUDE.md. Please rename it, or squash, when landing.
