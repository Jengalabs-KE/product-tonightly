# pwfix-chkm-fix1

Status: finished
Model: the one the brief set, effort: medium
Branch: `pwfix-chkm-fix1-53618m`. From `pwfix-chk-m-3522q1` (`b56a18361`), with `origin/main` at `d81b4a092` merged in.

**`main` has moved since (`350d3fca9`, stack-f). That is not merged here.** A dry run shows clashes in `STATUS.md`, `apps/api/src/app.ts` and three phone onboarding files (`model.ts`, `save.ts`, `screens/FoodConsent.tsx`).

## What changed

- **Major 1 (API tests with parties off).** `security-t9.test.ts` runs with parties on. `parties/off.test.ts` puts off the other waiting notices before it adds its own.
- **Major 2 (phone, who sees a Take).** The Take page has a "Who sees this" line, and the line after posting follows the person's setting, in the web's words. The setting is read again on coming back to the page and on posting. If it can't be read, only the default is named. A Take held for a check says so.
- **Minor 5 (phone, nights out).** Seen's heading is "Takes from your people". The invite page says "Follow X to see their Takes in Seen."

## Found while merging `main`, and fixed

- `under-18-everywhere.test.ts` (from `main`) uses parties: it now runs with them on.
- The site's parties-off test: one expected privacy line now has `main`'s words. `main`'s community rules page has a "Parties and plans" section. Its words are the legal document's, so they were not changed: the test lets three phrases through on that page only.
- The branch's Want to go page had no screen name for tester feedback. It is now `saves`.

## For Nilay to decide

- With parties off, the community rules (site and web) still have a "Parties and plans" heading and name parties. Leave them, or change the legal text in `docs/legal/04-community-rules.md`?

## Merge choices to check

- A Take page and photo now send both the sign-in and the "I'm under 18" header. `loadTake` and `loadPhoto` take a set of headers instead of a sign-in string.
- The web Take's date ("wrote a Take on ...") moved into `TakeArticle`, so friends-only Takes show it too.
- Me: the branch's "Seen" row and blank-name errors, with `main`'s "I'm under 18" switch. Seen's empty state has `main`'s words.
- Privacy page: `main`'s version and rows, with the parties switch kept.
- Activity: both `main`'s expiry rule and the branch's parties filter.

## Tests run

The phone's new tests failed first on the old code (`6 failed` of 23 in `pb7takes.test.tsx`), as did the two for minor 5.

| What | Result |
|---|---|
| API, whole suite on a real database, once | `Test Files 1 failed \| 165 passed (166)`, `Tests 1 failed \| 2305 passed \| 9 expected fail (2315)` |
| The one failure, fixed, its file run again | `Tests 30 passed (30)` |
| `security-t9` and `parties/off` | `Tests 53 passed (53)` |
| Phone: takes, me, seen | `Test Files 11 passed (11)`, `Tests 232 passed (232)` |
| Web: takes, seen, `src/consumer` | `Test Files 74 passed (74)`, `Tests 1288 passed (1288)` |
| Web: me pages | `Test Files 9 passed (9)`, `Tests 33 passed (33)` |
| Notices, without a database | `Test Files 17 passed (17)`, `Tests 289 passed (289)` |
| Notices, on a database | `Test Files 9 passed (9)`, `Tests 125 passed (125)` |
| Website | `# pass 38`, `# fail 0` |
| Type checks: API, web, phone, notices; `astro check` for the site | no errors |
| Lint on the changed code | clean |

One phone test (`pb6.test.tsx`, "location off says distances stop") timed out once in one run and passed in the next. It was not changed here.

Phone screen snapshots updated: the two Take pages (the new block), Seen's heading and the invite line.

## Done when, line by line

- Start from the check branch and merge current `main`: done (see the note at the top).
- Major 1, the six API tests as written in the review: done.
- Major 2, the phone's words, with a test that failed first: done.
- Minor 5: done.
- Tests of changed files and neighbours, the whole API suite once, type checks: done. The suite was not run a second time after the one-line fix; only that file was.

## Known limits

- Not tried on a real phone. No web build or first-screen size check.
- The phone has no "Change who sees your Takes" link under the new line, as the web does.
- The phone and web each hold a copy of the two sentences. A change must be made in both.

## Left

- Minors 3 and 4 of the review (not in this task).
- Merging with stack-f.
