# pfp8-main: premium feel on phone Ask and onboarding, brought onto main

Status: finished

Ran as: effort medium, model as the brief set (the name is not kept in the repo). No helpers were started.

Branch starts at `origin/main` `40d5c1d1a` (pf20 is in it as `8d423874d`).

## What changed

- Brought over only pfp8's own work: the difference `0b5d3b393..c0d989c33` of `pf8-build-wytz70`. The commits before that are pf20's and pxclosed's merge of it, so they were left out.
- 21 files in `apps/mobile`, one entry in `STATUS.md`, and the part's own `.handover/pfp8.md` and `.review/pfp8-r1.md`.
- No database step, no new library, no change to web, API or WhatsApp code.

## What I settled

1. `apps/mobile/src/features/ask/components/OptionCard.tsx`: the only app file both sides had changed. Git joined it without a conflict and I read the result. Both stay:
   - main's Book button on each row, with its spoken name.
   - pfp8's press feedback on the card and the row, and the shared photo and thumbnail sizes from `skeletons.tsx`.
2. `STATUS.md`: kept all of main's entries and put pfp8's at the top. Its words now say it is checked and on main's code; the old "lands only after pf20" line is gone.
3. The other 20 app files are byte for byte the reviewed ones.

**Did any behaviour change beyond keeping both? No.** Two things follow from having both:

- The Book button uses the kit's own press; pfp8 did not touch it.
- The loading skeleton was sized before rows had a Book button. A row that shows Book is taller than its placeholder. By reading, not measured. It adds to the review's finding 3.

## Tests run

| What | Result |
| --- | --- |
| `apps/mobile`, all, part 1 of 3 | `Tests  576 passed (576)` |
| `apps/mobile`, all, part 2 of 3 | `Tests  1 failed \| 735 passed (736)` (A below) |
| `apps/mobile`, all, part 3 of 3 | `Tests  1 failed \| 798 passed \| 2 skipped (801)` (B below) |
| `apps/mobile` against the real API and database (`test:api`) | `Tests  5 passed (5)` (the review could not run these) |
| API WhatsApp, on a database with all 143 steps | `Tests  82 passed (82)` |
| API WhatsApp, `test-offline` | `Tests  29 passed (29)` |
| `services/whatsapp` | `Tests  870 passed (870)` |
| Type check, every package that has one | clean |
| ESLint on `apps/mobile` | clean |
| Web first-screen check | `Budget kept.` Plan page 295.5 KB of 300.0 KB |

### Failures

- **A. Fails on main too, every time.** `src/ui/__tests__/screens.test.tsx`, "Ask (answer)" snapshot: 3 of 3 on this branch, 3 of 3 on a clean copy of main. The only difference is main's own Book button on the last row. It came with `b02aa08bb pfask: Book on every bookable Tilly answer on the Ask screen (checked, no majors` and the stored snapshot was not refreshed. pfp8 adds nothing to the difference. Not fixed here: it is main's, and the brief says change nothing wider.
- **B. Did not repeat.** `onboarding/__tests__/screens.test.tsx`, "saves the first name and goes on to the taste pick": a wait ran out while four test runs shared the machine. Alone: `Tests  32 passed (32)` three times on this branch and three times on main.
- **C. Did not repeat.** `me/__tests__/reskin.test.tsx`, "Take after a plan": failed once in an early run of the changed folders (`Tests  1 failed | 521 passed (522)`), before its tags had loaded. It is the flake named in `.review/pfp8-r1.md`. It passed in the whole run, and alone on this branch and on main (`Tests  35 passed (35)` each).
- **D. Fails on main too.** The build script of `services/whatsapp` stops with two "not under rootDir" errors, and leaves four generated files in `evals/`. I removed those. Its type check and tests pass.

## Done when

The brief has no list. Its asks, line by line:

- Branch from main with only this part's own work: yes.
- Both behaviours kept where they clash: yes, one file.
- Nothing wider changed: yes.
- All tests of each changed package: run. One failure remains, and it is main's (A).
- API WhatsApp tests, type checks, web first-screen check: yes, all pass.
- What fails on main too: A and D.

## Known limits

- The review's five minors are still open. The first is one line and people see it: a typed question shows as "Voice note" for a moment when the AI question comes up.
- Feel, haptics and frame rate need a real phone and a new app build.
- Database tests of the rest of the API were not run; this part changes no API code.

## Left

- Land it squashed.
- Refresh the "Ask (answer)" snapshot on main (A).

## Founder said

Nothing.
