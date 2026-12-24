# stack-k: two checked pieces put together

Base: `origin/main` at `738877d76`. One squashed commit for each piece, then one for these notes and the status.

## What is in

| # | Commit | Piece |
| --- | --- | --- |
| 1 | `caf7b4855` | pxvenwords, fix 1: venue pages promise only what works, with the report of its check |
| 2 | `db1a34a34` | pxdel, fix 1: delete-account words say what goes and what stays, with the report of its check |

Nothing was left out. Both started from an older main (`9da3f1079`); only their own changes were taken. Compared line by line: each piece changes the same lines of code here as on its own branch, plus the one test line below.

## Clashes, and what was kept

Git reported no conflict.

| Where | Clash | Kept |
| --- | --- | --- |
| Website `Faq.astro` (1, main) | Both changed it, in different answers. Git joined it | Both: main's new "What is Plansy?" answer, and piece 1's "How are listings checked?" answer |
| Web `_lib/test/consumer.test.ts` (2, main) | **A broken test, not a Git conflict.** It reads the privacy screen's source and looked for `<DataRights />`. Piece 2 passes the parties setting there, so it failed. The piece's own check did not run this file | Piece 2's screen. The test now looks for `<DataRights parties={parties} />`. One line, inside commit 2 |

The two pieces do not touch the same file.

- `STATUS.md`: only new entries were added at the top. `docs/OPEN-ITEMS.md` was not changed. Its row on menus, photos and bookings (walk list, 23 Dec) stays, for the missing features.
- In the notes the pieces brought, model names and the vendor part of branch names were taken out.
- `/privacy/` and `/privacy/app/`: all 219 table cells in the built pages have their role and data-label, the new row too.

## Database steps

None. Piece 2 changes one database test file only.

**Order of release:** any. Web and website need a new release, the phone words a new build.

## Counts

By the rule of 22 December only the changed parts and those beside them were run, plus all database rules.

| What | Result |
| --- | --- |
| Database rules (pgTAP), all 76 files | 5873 ok, 0 not ok (main's 5871, plus the two new ones) |
| Web: venue pages, consumer helpers, delete-account, me and privacy, terms, legal, and the other tests that read these files | 624 passed (45 files) |
| Web: party pages and listing reads | 59 passed (5 files) |
| Web first-screen check, with a production build | 67 pages measured, 0 over 300.0 KB. The plan page is the biggest: 298.8 KB, as before |
| Phone: me, settings | 207 passed (10 files) |
| Phone: store pictures | 26 passed (1 file) |
| Website, with `app-privacy`, after a build | 41 passed |
| Store text, store age and visible name | 87 passed (3 files) |
| Type checks | web, phone, website: no errors |
| Lint of every changed code file | no errors. The website's lint does not read page files; `astro check` does: 0 errors |

## Failures

- None is left. No failing test was found that main has too.
- One failed on the way: `consumer.test.ts`, above. Main does not have it; piece 2 caused it, and it is fixed.
- In the ranking script's small database, `015_b09_api_test` fails one line (its stand-in sign-in table lacks a column). Neither piece touches that test or that script. On the full local database it passes, and the count above is from there.

## Not run

- The rest of the web and phone suites, the API, notices, console, WhatsApp, payments, ranking and importers. No piece changes them.
- Browser journeys, a real phone and the full CI run.
- Nothing was loaded anywhere. The database was a local throw-away one.

## To know at landing

- **For Nilay:** an approval keeps the name and notes a person gave for 7 years, also after they delete their account. The words now say so. Clearing them needs a database step.
- **Were the website notice's earlier words of 24 December ever live?** If yes, move `CONSENT_VERSION` in `apps/site/src/lib/forms/schema.ts`. It was not moved here.
- **When the venue terms become final:** change the website's venue words by hand (it does not read the switch), look at `BookingCard.tsx:118`, and name the papers of a venue claim in the delete-account list.
- Not quite true yet, small: the website's FAQ says organisers can send a claim. Only venues can. Main's older sentence is worse.
- The other open minors are in `.review/pxvenwords-chk2.md` (7) and `.review/pxdel-chk2.md` (3). They were not fixed, and not added to `docs/OPEN-ITEMS.md`, as the brief did not ask for it.
- The first-round reports are not on this branch. The brief named only the second-round ones.
- `/delete-account` and `/me/privacy` on the web are now drawn on each request, so they follow the parties setting.
- No switch changed. Parties stay off, and the built website has no party words.

## Verdict

**Ready for the merge session.** Both pieces are in, both checks were clean, and no failure is left.
