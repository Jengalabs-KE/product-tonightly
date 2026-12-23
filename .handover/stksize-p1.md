# stksize-p1: the first screen of the Me page stays in its size limit

Status: finished

Model: the one the brief set, effort high. Run: stksize-p1-a1. Start commit: 9f6e3dfc7f. Fix commit: 0b3465075.

## Founder said

(nothing)

## Result

`/me` is **291.5 KB** (was 300.1, limit 300.0, aim 295.0). The first-screen check passes. The limit and the check are unchanged. Nothing the person sees or can do is removed.

## Cause

- The two new parts added 0.2 KB (main 299.9 as the brief gives it, start commit 300.1). `optout2` changed no web files. Of `pt5`, the only thing found in `/me`'s first load is the small "is this a tester?" gate, in a file shared by the consumer pages. The feedback button and form already load later. The gate is left as it is.
- The room was taken by code `/me` never draws:
  - `Me.tsx` took one card from `plan/PlanSections`, so the page loaded the whole plan screen's code.
  - It took one row from `plus/Plus`, so it loaded all the Plus screens too.

## Change

- `Me.tsx` takes the same old-style card straight from `plan/kit` (`OldCard`).
- The plan row moved to `plus/PlanRow.tsx`, markup unchanged. `Plus.tsx` still exports `PlanRow` and `plusHref`, so other pages are as before.
- `/me` no longer loads `me/press.css` (came with `Plus.tsx`). Nothing on `/me` uses its one class.
- Tests changed, both as strict as before:
  - `kit-only.test.ts` pinned `Me.tsx` to the import through `PlanSections`. It now pins the exact new import of the old card.
  - `plus.test.tsx` "no payment" scan reads `PlanRow.tsx` as well as `Plus.tsx`.
- `kit.tsx`: one comment brought up to date.

## Sizes

Start commit (9f6e3dfc7f), pages at 295.0 or more:

```
ok   /activity: 296.0 KB of 300.0 KB
OVER /me: 300.1 KB of 300.0 KB
ok   /plans: 296.0 KB of 300.0 KB
ok   /plans/00000000-0000-4000-8000-000000000000: 297.0 KB of 300.0 KB
Budget broken: a first screen is over.
```

Fix commit (0b3465075):

```
ok   /activity: 296.0 KB of 300.0 KB
ok   /me: 291.5 KB of 300.0 KB
ok   /plans: 296.0 KB of 300.0 KB
ok   /plans/00000000-0000-4000-8000-000000000000: 297.0 KB of 300.0 KB
Budget kept.
```

All 63 measured pages, before and after. Only these moved:

```
/ask?q=rooftop%20for%206: 271.5 -> 271.6
/me: 300.1 -> 291.5
/me/plan: 271.9 -> 272.0
/me/privacy: 291.7 -> 290.7
/plus: 247.7 -> 247.8
/plus/not-open: 247.3 -> 247.4
```

`/activity`, `/plans` and a plan page are still over the 295.0 aim (within the limit, unchanged by this part, not in this task). The plan page has 3.0 KB left.

## Tests

On the fix commit:

- First-screen check: passed (above).
- `vitest related` for the six touched files: `Test Files 35 passed (35)`, `Tests 955 passed (955)`.

On the same files just before the commit (the commit holds exactly them):

- Web tests that read source files as text, which `vitest related` does not pick up: `18 passed` files, `250` tests; and `11 passed` files, `233` tests.
- Browser test that opens `/me`, `app/(guest)/_e2e/kept-plans.spec.ts`, phone and desktop: `4 passed`. Run on ports 5181 to 5183, as other sessions held 5180 and 5187.
- Web type check (`tsc --noEmit`) and lint (`eslint .`): clean.

Not covered in a browser: no browser test signs in and opens `/me`. The signed-in page is covered by `me-v3.test.tsx` only.

No database used.
