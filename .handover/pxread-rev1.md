# Hand-over: pxread-rev1 (review of pxread, round 1)

Status: finished
Run: pxread-rev1-a1
Model: opus (claude-opus-5-6), effort high
Branch: `oracle/pxread-rev1-a1` (committed, not pushed)
Reviewed: `oracle/pxread` at dc11886a8
Report: `.review/pxread-r1.md`

## Founder said

Nothing.

## Result

Verdict: minors only. No blocker, no major, 4 minor, 2 low. Tests: pass.

The page reader asks nothing of any site on the list, in 8,589 attack cases with a stand-in fetcher. The "they differ" tests fail each time discovery's lists or the reader's file change.

## What is left

1. **A task for `router.ts`:** a refused search result is dropped instead of linked, and Tilly may wrongly say sources were slow. Do it before the live reader is switched on.
2. **Small fix:** add the short social names (`fb.watch`, `instagr.am`, `m.me` and others) to the list.
3. **For Nilay:** should `quicket.co.za` be held like Quicket's other two names? I advise yes.
4. **For Nilay:** may Tilly read the 18 venue sites that discovery's venue-page job may not read yet?

## Please know

- One test in `cost-map.test.ts` hit its 5-second limit on the first run, while the server was busy. It passed when run again alone. This branch did not change that test.
- The submission form's use of the reader was checked by reading the code, not by a test.
- I read and tested only; no product file was changed.
