# pfrankm-main: the ranking and picks fixes, brought onto main

Status: finished

Model and effort: the tier set in the brief's header, effort medium. The tier is not named here because the brief and rule 8 ask for no AI names in files.
Branch: the one this session was assigned (`...pfrankm-main-slf34l`), from `main` at `40d5c1d1a`. Its name breaks rule 8, so rename or drop it at landing.

## What I settled

- **No conflicts.** Only this part's five code commits were picked onto `main`, none of pf20's. All five applied cleanly, and the code change is line for line the same as on the fix branch.
- **Two files were also changed on main by pf20 or later work:** `ask/suggest.ts` and `finder/router.ts` (`ask/catalog.ts` too, in other places). Both sides are kept: main's late check after Tilly's picks are saved and its area limit in saved answers, and this part's rule on places not open yet.
- The earlier hand-overs and both reviews came along. In three of them I took out an AI model name and shortened branch names. Nothing else in them changed.

## What changed beyond keeping both

One behaviour, asked for by the brief (minor 1 of the check):

- **Confirming "Let Tilly pick"** (`plans/tilly-pick.ts`) now checks the place's status at the tap. If it is closed for now, closed for good or opening soon, nothing is saved and Tilly offers another place, as an expired offer already does. Before, the plan was locked on it.
- A place no longer listed still gets "That place isn't listed any more.", as before.
- New test: three cases in `apps/api/test/contract/plans-lifecycle.test.ts`. Each also checks that no plan, pitch or invitation is kept, and that the fresh pick can be confirmed.

`STATUS.md` has a new entry at the top, with the wording the check suggested.

## Tests run

The new test before the fix: `Tests  3 failed | 22 skipped (25)`. After, the whole file: `Tests  25 passed (25)`.

The brief names all tests of each changed package, so these are whole packages:

- `services/agents`: `Test Files  52 passed (52)`, `Tests  2379 passed (2379)`
- `packages/ranking`: `Test Files  18 passed (18)`, `Tests  353 passed (353)`
- `apps/api`, main suite in three parts, each on its own database:
  - `Test Files  49 passed (49)`, `Tests  600 passed | 1 expected fail (601)`
  - `Test Files  1 failed | 48 passed (49)`, `Tests  1 failed | 636 passed | 9 expected fail (646)`
  - `Test Files  48 passed (48)`, `Tests  658 passed (658)`
- `apps/api` WhatsApp: `Test Files  10 passed (10)`, `Tests  82 passed (82)`
- `apps/api` WhatsApp offline, with the real-database part on: `Test Files  4 passed (4)`, `Tests  29 passed (29)`
- `apps/api` other modules, all passed: ask 118, takes 143, advisory 39, consents 31, seen 20, freshness 20, editorial 6
- Type checks and lint of the API, the agents and ranking: no errors
- Web first screens: `63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB`. **The plan page is 295.5 KB.**

## Fails on main too

1. `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". Run three times here and three times on `main`: `Tests  1 failed | 32 passed (33)` every time. The runs were at about 21:00 Nairobi. `docs/OPEN-ITEMS.md` lists evening failures in this file, but I did not check that this one has the same cause.
2. The ranking package's separate database tests (`pnpm test:db`) cannot start: loading the made-up data stops with `menu_items_menu_id_fkey`. Here and on `main`: `Test Files  8 failed | 1 passed (9)`, `Tests  2 passed | 135 skipped (137)`. So those 135 tests prove nothing either way. This part changes no SQL.

## Done when

- Branch from `main` with only this part's own work: **yes**.
- Both behaviours kept where they clash: **yes**, no clash found.
- Minor 1 fixed, with a test that failed first: **yes**.
- All tests of each changed package, WhatsApp tests, type checks, web first screen: **run**. All pass but the two above, which fail the same on `main`.
- Nothing wider changed: **yes**.

## Known limits

- Minors 2 to 8 of `.review/pfrankm-c2.md` are still open. Fix 3 before the live web search key goes in, and 5 before the booking agent is wired in.
- `/me` is 0.2 KB under its 300 KB limit. No web code changed here.
- In this container the test stack's Docker network had to be made by hand, and `turbo` could not start `pnpm`, so packages were built with `pnpm` directly. No script was changed.

## Left

1. The merge session tests the merged result and lands the branch.
2. Someone who owns ranking: the made-up data load for its database tests.
