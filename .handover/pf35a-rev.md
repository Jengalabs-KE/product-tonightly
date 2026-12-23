# pf35a-rev: review of the one guest count (pf35a)

Status: finished

Model: as named in the brief. Effort: high.

## Result

**Ready to land: 0 blockers, 0 majors, 9 minors.** The review is `.review/pf35a-r1.md`.

## For the orchestrator

1. Land pf35a. It merges cleanly on the new `main` (f086470a8, with pf27 in it), and the checks pass there.
2. Then settle pf20 on top of it: keep pf35a's field `coming` and drop pf20's `going`. The steps are in the review. The two counts agree except when a count is set by hand, where pf35a follows `plan/12` 1.4 and pf20 does not.
3. **All three together break the page-weight limit:** `/plans/[id]` is 299.8 KB with pf27 and pf35a, and 300.2 KB once pf20 is added. pf20 has to save some weight there first.
4. F3 stays open on the web until pf20 lands: the plan page still asks for a table for 1 when 3 are coming.
5. Do not follow the pf35a hand-over's advice for `SelfBooking.tsx`: it breaks a test. Use finding 4 in the review.

The assigned branch does not follow the naming rule in the repository rules. I pushed only to it, as told. Cherry-pick the `pf35a-rev:` commits to keep the name out of `main`.

## What changed

Two files: this one and `.review/pf35a-r1.md`. No product code.

## Tests run

pf35a merged locally with the new `main`:

```
packages/contracts   Test Files  25 passed (25)   Tests  346 passed (346)
apps/api             Test Files  6 passed (6)     Tests  102 passed (102)
apps/web             Test Files  20 passed (20)   Tests  602 passed (602)
apps/mobile          Test Files  19 passed (19)   Tests  313 passed | 2 skipped (315)
First screens: 61 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.8 KB.
```

Type check is clean for contracts, API, web, phone and tests.

On the earlier `main` (0f6436e4c): lint is clean on the changed files, and the browser journey's fault file gave `10 passed (52.0s)`.

## Done when

- **Independent review on a local merge, not pushed:** yes.
- **Tests of the changed files, type check and the first-screen check:** yes, above.
- **Say whether pf20 agrees and how to settle a conflict:** yes. I also tried the settlement locally.
- **`.review/pf35a-r1.md` with the report lines:** yes.
- **Report only, no fixes:** yes.

## Known limits

- The phone was checked by its tests, not on a real phone.
- The full test suites and `groups.journey.ts` were not run.
- Finding 7 comes from reading the code, not from a run.
- The browser journey was not run on the trial with pf20.
- In this container `turbo` could not start `pnpm`, so I built the shared packages and ran each check directly.

## What is left

Nothing for this review.
