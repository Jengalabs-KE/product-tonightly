# pxpriv1-rev: check of the three privacy pages, round 1

Status: finished

Model and effort: opus. The brief asks for high effort; this session can not read its own effort setting.

Reviewed commit: aea666a6d, against `origin/main` at 467162255.

## Result

- Report: `.review/pxpriv1-r1.md`.
- Blockers 0. Majors 0 new, 2 open from before (on main too, each has a row). Minors 9.
- May it land: **yes**, with the ready rows from the report.

## What changed

Two files, both new: the report and this hand-over. Report only: no page, test or row was touched.

## Tests run

```
website, all, at aea666a6d                 # tests 45   # pass 45   # fail 0
web app: privacy, legal, terms, consent    Test Files  19 passed (19)   Tests  182 passed (182)
website, main's pages (red wanted)         # tests 45   # pass 40   # fail 5
web app, main's page (red wanted)          Test Files  1 failed (1)   Tests  4 failed (4)
website, one line out (red wanted)         # pass 19   # fail 1
website, trial merge with main e3e7d0d6c   # tests 53   # pass 53   # fail 0
website build                              15 page(s) built, exit 0
web app build                              exit 0
```

Also: browser walks of the website and the web app (signed out, signed in, map, Tilly, sign-out, guest by plan link), and the nightly clean-up and one account deletion on a local test database with made-up people.

## Done when

- The report is pushed: yes, in the same push as this file.
- No test runs any more: yes. The two local servers, the test database and its container service are stopped. The test copy of the code is removed.

## Known limits

- The live server, the host's settings, contracts, server region and backups were not looked at.
- The phone apps were read in code, not opened on a device.
- I could not compare my open major on the website's page with the author's, because that detail is not in the repository.

## What is left

- Land the change with the ready rows.
- Round 2 checks the mended minors, if a fix round is made. Minors 2, 3, 5 and 6 are one-line word changes.
- The owner has the detail of major 1 and 2 and of minors 8 and 9 in this session's closing message.
