# pwfix-pages

Status: finished

Ran as: sonnet, effort medium.
Base: `origin/oracle/stack-1224a` (9f6e3dfc7f) with `origin/main` merged.
Branch: `claude/pwfix-pages-f0m5jv` (the branch this session was given).

## What changed

**M1, "Try again" on a place, event or thing-to-do page.** `app/(consumer)/error.tsx` now calls Next's
`retry`, which asks the server for the page again. `reset` only redrew the failed answer. The file covers
every page under `(consumer)`.

**M5, shared preview of a called-off event** (cancelled or postponed):
- Words: title, link-preview title and picture's alt text start with "Cancelled:" or "Postponed:". The
  description reads "Cancelled. It was set for <date, time> at <place>." The organiser's own text is left out,
  because it can still mention tickets.
- Picture: "Cancelled · was <date> · <time>", then "Cancelled: <title>". The foot line "Everyone's in." is left
  out on these cards only.
- The picture is now kept for 5 minutes, not an hour, the same as the page.
- Events that are on: words and picture are unchanged.

## Tests (made-up data only; the full suite was not run)

Failed first, before the fixes: `Tests  5 failed | 1 passed (6)`. The "no foot line" check was added after,
and also failed first: `Tests  2 failed | 3 passed (5)`.

After the fixes:
- `app/(consumer)/error.test.tsx`, `app/(consumer)/events`, `_lib`, `places`, `today*`, `src/consumer/lib`,
  `app/(guest)`: `Test Files  45 passed (45)`, `Tests  599 passed (599)`
- `src/consumer/test/brand-assets.test.ts`: `Tests  47 passed (47)`
- Type check (`tsc --noEmit`, web): passed. Lint on the changed folders: passed.
- Web first-screen check: `First screens: 63 measured, 0 over 300.0 KB; biggest /plans/… at 297.0 KB.`

Also checked by hand on a production build, with a small made-up API standing in for the real one:
- Server down, event page shows "Try again"; server back, one tap shows the page.
- Cancelled event: the page's preview tags and the drawn picture both say "Cancelled" first.

## Done when

- M1 fixed: yes. Unit test failed first; seen working in a browser on an event page. Place and thing-to-do
  pages share the same error page and were not walked separately.
- M5 fixed: yes, for cancelled and postponed, picture and words.
- Each fix has a test that failed first: yes.
- Tests of changed files and neighbours, type check, first-screen check: yes, as above.

## Known limits

- A chat app that already made a preview keeps its old one. We cannot change it.
- After an event is called off, our page and picture can show the old state for about 5 minutes.
- The `turbo` runner did not start in this container ("Exec format error"), so the shared packages were built
  with `pnpm --filter '@tonightly/web^...' run build`.

## What is left

Not in this task: M2, M3, M4 and the minors in the walk report (`.review/pwalk1-r1.md`). Minors m15 to m18
touch the same event page and error cases.
