# pf24load-chk

Status: finished
Model and effort I ran as: the tier and effort set in the brief (effort high). The name is left out, because pushed files may not name a vendor or tool.

## Result

0 blockers, 1 major, 6 minors. Tests: pass. Report: `.review/pf24load-chk.md`.

The loader is safe to land. Before friends test, fix M1: the web home page cuts the made-up label off 5 of the 12 venues.

## What changed

- `.review/pf24load-chk.md` and this file.
- The branch holds the builder's work merged with `origin/main` at `1c6f4ed8b`. One clash, `STATUS.md`: both new sections are kept.
- No product code changed.

## Tests run

```
API          Test Files  5 passed (5)   Tests  106 passed (106)
API          Test Files  4 passed (4)   Tests  66 passed (66)
API          Test Files  6 passed (6)   Tests  97 passed (97)
Web          Test Files  5 passed (5)   Tests  49 passed (49)
Phone        Test Files  3 passed (3)   Tests  62 passed | 2 skipped (64)
Database     6 files, 419 ok, 0 not ok
Type check (apps/api) exit 0, lint (changed files) exit 0
```

## Done when

| Asked | State |
| --- | --- |
| Merge with main, say each clash | Done. One: `STATUS.md` |
| Loads 12, second run adds nothing | Yes |
| Takes away exactly its own 12, also after bookings | Yes. Venues in use are hidden, not deleted |
| Refuses a database not local or named; nothing about the test site in the repository | Yes. A misspelt "production" passes on a local database (m2) |
| Label on app, web and messages | **No.** Cut off on the web home page and on 320 px phones (M1) |
| No real spot, name, phone or picture | Yes, as far as the database and a web search can show |
| No message, WhatsApp or mail goes out | Yes |
| What a database step would do to real data | There is no database step. The command's own effect is in the report |
| Tests, database tests, type checks | Pass |
| Report written | Done |

## Known limits

- The test site and hosted databases were not tried.
- Real venues that are missing from the database can't be checked for a shared spot.
- Phone screens were checked in the app's web build, not on a phone.
- The full suites were not run.

## What is left

- Fix M1, then a short re-check of the web home page and the phone's "For you" list.
- The six minors. m3 (Karen filter) and m1 (plan after take-away) are the ones friends could notice.
- Land under a clean branch name.

## Founder said

Nothing.
