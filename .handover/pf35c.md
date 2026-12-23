# pf35c: Plan this keeps the place through sign-in and sign-up (journey fault F1)

Status: finished

Model: sonnet. Effort: medium (as named in the brief). Started from `origin/main`, then merged it once more (4fd225be1).

## The fault

Still on main at the start. The account ask read `window.location` while drawing. During a change of page inside the app the window still holds the page before, so sign-up came back to Ask. The path F1 takes is New plan's own ask (`NewPlanSignedOut.tsx`), which had the same line as `RequireSignIn.tsx`.

## What changed

- New `apps/web/src/consumer/session/useHere.ts`: path and query together, from the router.
- `RequireSignIn.tsx`: the account ask uses it (`AccountAsk` no longer takes a `here` prop). Going on without an account (pf27, pfw1) is unchanged.
- `NewPlanSignedOut.tsx`: same fix.
- The same fault in two more places, fixed the same way: the top bar's Sign in (`Nav.tsx`), and "Create an account" under a browser Save (`PlaceActions.tsx`).
- `safeNext` in `SignIn.tsx` is unchanged.
- Tests: new `return-address.test.tsx` (place, event, thing to do, day; tap, reload, Back; hostile addresses). One line in `sign-in.test.tsx` resets the mocked query left over from the case before, which the page now reads.
- `tests/journey`: removed F1's `test.fail` line and its workaround in `support/steps.ts`.

## Other pages checked

- Every page inside `RequireSignIn` gets the fix from the one change.
- Activity, Plans and Me with no account come back to fixed addresses with no query. Not changed.
- Links built at the tap (Save, freed table alert, save a link) or after the page has settled (name gate) were already right. The sign-in sheet in `PlaceActions.tsx` draws only after a tap on the same page. Seen invite and Ask build the address from their own values.

## Tests run

The new test against the old code:

```
 Test Files  1 failed (1)
      Tests  13 failed | 6 passed (19)
```

After the fix (`pnpm vitest run return-address page-loading age-declared pf27 lib.test nav.test save-button sign-in party/_tests page-fade vibes ticket-link activities`):

```
 Test Files  18 passed (18)
      Tests  244 passed (244)
```

One `age-declared` case failed once in an early run and passed in every run since, and alone on the old code too.

Journey, F1, F7, F5 and the six groups:

```
  9 passed (50.8s)
```

Before that, with a temporary journey file (not committed), in a real browser: links after a reload and Back for the four addresses, sign in from "Plan this" back to the place, and an outside address refused after sign-up, plus F1:

```
  4 passed (38.7s)
```

Web typecheck and lint of the changed folders passed. First screens: `63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB`. The `tests` type check shows errors in `services/agents` (not touched; packages it needs were not built here), none in `tests/journey`.

## Done when

- Journey case for F1 passes: yes.
- Place, event or day still there after sign-up and sign-in: yes. Sign-up and sign-in ran in a browser with a place; event, thing and day are checked on the links themselves.
- Outside address refused: yes.

## Known limits

- `/me` is 2 KB under the first-screen limit of 300 KB.
- `scripts/db-start.sh` fails on this machine's Docker when its network does not exist yet ("network ... not found"). I created the network by hand and did not change the script.
- The branch name carries a vendor name, against the repository rule. I pushed only to the assigned branch. The merge commit's message does not name it.

## What is left

Nothing for F1.

## Shared lines

STATUS.md not edited. Line for it:

```
## 23 Dec 2026: "Plan this" keeps the place through sign-in and sign-up (pf35c, journey fault F1)

The account ask takes the return address from the router, not the window. Also fixed on New plan, the top bar's Sign in and the Save line. F1's journey case passes.
```

Shared files other fault tasks may also touch: `tests/journey/faults.journey.ts` (F1 line only), `tests/journey/support/steps.ts` (`pickAndSignUp`).
