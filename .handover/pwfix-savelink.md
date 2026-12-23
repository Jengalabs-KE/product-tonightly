# pwfix-savelink

Status: finished
Model and effort: sonnet, medium
Base: origin/oracle/stack-1224a with origin/main merged (a fast-forward to d08d1609e)

## What changed (walk report pwalk2, M1)

- `apps/web/app/(consumer)/save-link/SaveLink.tsx`: while the person is not signed in, the link, the place words and
  the picked place are kept in the tab's session storage. They are put back when the page opens again. They are
  forgotten on a successful save, when the link is edited, or after 30 minutes. A different share wins over them.
- "Sign in to save" now comes back to plain `/save-link`, so the shared link is not copied into the sign-in address.
- After signing in the person sees the link and place still there and taps "Save to Want to go". Nothing saves by itself.
- New test: `apps/web/app/(consumer)/save-link/sign-in-return.test.tsx`.

## Tests run

Before the fix, 3 of the 5 new tests failed (the other 2 are guards that already held):

    Test Files  1 failed | 1 passed (2)
    Tests  3 failed | 6 passed (9)

After, `vitest run "app/(consumer)/save-link"`:

    Test Files  2 passed (2)
    Tests  9 passed (9)

Web `typecheck` and `lint`: clean. Web first-screen check:

    First screens: 63 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.0 KB.

The full suite was not run.

## Done when

- Pasted link and picked place still there after signing in: yes (component test).
- Same for a share into the web app: yes (component test).
- Nothing private put in an address by this change: yes.
- Each fix has a test that failed first: yes.

## Known limits

- Not walked in a real browser against a running API. The tests stand in for the session, the router and the API.
- A share into the web app already carries the link in the page's own address (how the share target works). The
  header's "Sign in" also copies the page's address into the sign-in address, as on every page. Neither was changed.
- If someone leaves without saving, the link shows again in the same tab for up to 30 minutes, also after a sign-out.
- The phone app was not changed; the walk was web only.

## What is left

Landing by the orchestrator. M2 and the minors are not part of this task.
