# stack-e-build

Status: finished

Ran as: the model and effort the brief set (effort high). The name is left out, so that no vendor name goes into the repository.

Base: origin/main 232fbb6a3. Kind: build-plus.

## Result

All 15 named pieces are in, one squashed commit each, plus the new-plan fix (pwfix-chk-k). The full record is `.handover/stack-e.md`: every clash, every count, what was not run and the verdict.

**Verdict: ready for the merge session.**

## Founder said

Nothing typed in this session.

## Left out, and why

- **pwfix-chk-g** (squarephone, takeundo): the report has 1 major, on takeundo. Squarephone alone is clean and can land by itself.
- **pwfix-chk-j** (takedowns, pause, console facts): the report has 1 blocker for the three together and 2 majors. Console facts alone is clean and can land by itself.
- **pt3-chk2**, so `tester-data-loss-fixes`: the report has 1 major, the "View as" page.

## What changed

- 16 pieces, then small commits: database steps, status and open items, saved screens, two tests.
- Three database steps renumbered `20261224060400`, `060500` and `060600`. Two of them stopped on a second run and no longer do.
- Three pieces each took decision number 58. They are now 58, 59 and 60.
- Three open majors added to `docs/OPEN-ITEMS.md`, dated 24 Dec.
- Piece 14: the brief's branch holds only the check report. The three named commits are on `whatsapp-consent-retrying-da5jzo` and were taken from there by number.

## Tests run

```
Web, all                   Test Files  1 failed | 193 passed (194)   Tests  1 failed | 2706 passed (2707)
  that file, fixed         Test Files  1 passed (1)     Tests  7 passed (7)
Phone, all                 Test Files  156 passed (156) Tests  2372 passed | 2 skipped (2374)
API part 1                 Test Files  24 passed (24)   Tests  342 passed (342)
API part 2                 Test Files  24 passed (24)   Tests  292 passed | 4 expected fail (296)
API part 3                 Test Files  25 passed (25)   Tests  334 passed (334)
API part 4                 Test Files  24 passed (24)   Tests  281 passed (281)
API part 5                 Test Files  24 passed (24)   Tests  322 passed | 1 expected fail (323)
API part 6                 Test Files  24 passed (24)   Tests  304 passed | 4 expected fail (308)
API part 7                 Test Files  10 passed (10)   Tests  208 passed (208)
API part 8                 Test Files  10 passed (10)   Tests  203 passed (203)
Console test:db            10 files, 250 passed
pgTAP, 74 files            5815 ok, 2 not ok side by side; that file alone 38 ok, 0 not ok
Web first-screen check     66 measured, 0 over 300.0 KB; plan page 298.2 KB
Type checks                no errors
```

The other packages and services are in `.handover/stack-e.md`.

## Done when

- One squashed commit for each piece, both sides kept in every clash: yes.
- Later pieces only with a clean report: yes. One in, three out, named above.
- Database steps renumbered, run twice and on existing data: yes. Three runs on a filled copy of main; no old value changed.
- Every `STATUS.md` and `docs/OPEN-ITEMS.md` entry kept: yes, checked line by line.
- Three open majors added: yes.
- Tests in parallel parts with their own databases: yes for the API. The pgTAP files shared one database, which caused the 2 above.
- Failures checked on plain main: yes. Ranking's database and SQL tests fail the same way there.
- `.handover/stack-e.md` written: yes.

## Known limits

- Not walked in a browser or on a phone. Nothing on staging.
- The plan page has 1.8 KB left before its limit.
- The branch name was given to this session. It names a vendor, so rename it when it lands.

## What is left

1. Land this: database first, then API, then web and phone.
2. Land console facts and squarephone, which are clean alone.
3. Check `pwfix-takeundo-fix1-1zi208`. Fix the majors in takedowns, pause and the "View as" page, then check those again.
4. Fix the ranking tests' set-up, which main also needs.
