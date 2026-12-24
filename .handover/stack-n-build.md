# stack-n-build

Status: finished

Ran as: the model and effort the brief set (effort high). The name is left out, so that no vendor name goes into the repository. No helpers.

Base: `origin/main` at `f2e09489a`, with main at `8883cdf42` merged in. Kind: build-plus.

## Result

Both pieces are in, one squashed commit each, in the order given, with `stack-m` from main. The full record is `.handover/stack-n.md`: clashes, second read, database steps, release order, counts, failures and the verdict.

**Verdict: ready for the merge session.**

## Founder said

Nothing typed in this session, apart from the brief.

## What changed

- `1c0418a9e`: terms records (pxagreed, fix 1).
- `271bca42f`: vote totals (pfgapm). Its database step is now `20261224090100`.
- `8ae09a601`: main brought in (`stack-m` landed during the tests).
- Then one commit: status and these notes.

## Tests run

The brief has a rule for "just the diff" and also names the whole phone and web suites and all database tests. The named ones were run whole. All of these are on the final result, with main in.

```
Phone, whole suite         Test Files  172 passed (172)   Tests  2622 passed | 2 skipped (2624)
Web, whole suite           Test Files  227 passed (227)   Tests  2954 passed (2954)
Web first-screen check     67 measured, 0 over 300.0 KB; plan page 299.3 KB
pgTAP, all                 files 77, 5904 ok, 0 not ok
New steps, second run      both rc=0, same after
API, 39 files, 3 parts     Tests  179 passed (179) + 190 passed (190) + 216 passed (216)
Contracts, whole suite     Test Files  30 passed (30)     Tests  378 passed (378)
Type checks                contracts, api, web, phone: no errors
Lint                       47 changed code files: no errors
```

Before main came in: ranking and notices database tests 326 ok, 0 not ok (13 files). Neither piece nor `stack-m` changes them.

## Done when

- Carry on without `stack-m` unless ready; merge it if main has it: yes, merged, and said so.
- One squashed commit for each piece: yes.
- Fix commits of piece 1 read by a second reader and reported: yes, no blocker or major.
- `.handover/pxterms.md` as on main; piece 1's hand-over is `pxagreed.md`: yes.
- Piece 2's step renamed, every mention changed, `090000` kept for piece 1: yes.
- The first pfgapm minor in `docs/OPEN-ITEMS.md`, no steps: yes.
- Clashes settled, both sides kept, listed; every `STATUS.md` and `docs/OPEN-ITEMS.md` entry kept: yes.
- Neutral words, no model or vendor names, no site address: yes, in what this branch adds.
- No switch changed, nothing loaded on a real site: yes.
- All tests named, both steps in order and each run twice: yes.
- Failures main also has: listed in `.handover/stack-n.md`.

## Known limits

- Not tried in a browser or on a phone.
- No Docker here: the database was a local throw-away one with small stand-ins for the hosted parts.
- The plan page has 0.7 KB left under its limit.
- Two phone tests failed once under load, before main came in, and not since. Cause likely, not proved.
- The branch name was given to this session. It names a vendor, so rename it when it lands.

## What is left

1. Land this: database steps, API, web, phone.
2. The points under "To know at landing" in `.handover/stack-n.md`.
