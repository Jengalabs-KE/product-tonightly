# pxsignedout-fix1: nothing one person typed at sign-up stays for the next

Status: finished

Ran as: the model and effort the brief set (its header line; effort medium), no helpers. The model name is left out, because nothing pushed may name an AI tool.
Branch: `claude/pxsignedout-fix1-viisa6`, from `claude/pxsignedout-redirect-qabvw4` with main at 11a3e8cd5 merged in (no conflict). Web only: no API, database or contract change.
Review answered: `.review/pxsignedout-r1.md` (copied into this branch).

## What changed

1. **Major: answers left in the sign-up form.** `src/consumer/session/SignIn.tsx`: the whole form starts afresh whenever the account it was filled in for is gone. That covers the API ending the sign-in, a sign-out in this or another tab, and someone else signing in. It replaces the lists of fields to clear by hand, so a field added later is covered too.
   - The usual spend and areas are also kept in browser storage. `SessionProvider.tsx` now removes them whenever a sign-in ends. Nothing reads them today.
   - Found on the way: a tab opened signed out never listened to other tabs, so it missed a sign-out there. It listens now.
2. **Minor: a chosen sign-out could still open sign-in.** `SessionProvider.tsx`: from the moment the person taps Sign out, a refused call no longer counts as "ended by the API". This includes a renewal already on its way.
3. **Minor: Ask asked twice.** `app/(consumer)/ask/AskAnswer.tsx`: when the sign-in ends while the page is open, nothing more is asked. Someone who comes back without signing in still gets a visitor's answer, with the notice that their saved allergies and diet were not used.

## Tests run

- `src/consumer/test/signed-out.test.tsx`, new cases, before the fix: `Tests  17 failed | 29 passed (46)`. After: `Tests  46 passed (46)`.
  - The new cases end the sign-in at the name, taste, food needs, food consent and done steps, both by the API and from another tab. A second made-up person then signs up on the same page. Every step is empty, they are asked for their own food consent, and nothing of the first person's is sent.
- Web, every test: `Test Files  148 passed (148)`, `Tests  2300 passed (2300)`
- Type check, web: exit 0. Lint, whole web app: exit 0.
- Production build: exit 0.
- First screens: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.2 KB.`

Three older cases in `test/ask-signed-in.test.tsx` expected the second Ask that finding 3 removes. They now check that nothing more is asked while sign-in opens, and that the notice shows when the person comes back. **Please look at this change in review:** it is a safety notice.

Not run: the Playwright suite, a hand-driven browser, the API and database tests (nothing there changes), and nothing against the real API.

## Done when

- The major fixed, with a test that failed first: **done**.
- Minors 2 and 3 fixed: **done**, each with a test that failed first.
- All web tests, type check, production build and first-screen check: **done**, all pass.
- The review copied into this branch: **done**.

## Known limits

- When the sign-in ends mid sign-up, the page goes back to the phone number without saying why, as before.
- A tab open on sign-in now goes on by itself when the person signs in from another tab, as every other page does.
- The limits in `.handover/pxsignedout.md` still hold.

## What is left

- A review of this fix.
- From the review, already on main and not part of this task: "Suggest to plan" (`src/consumer/components/PlaceActions.tsx`) does not check that someone is signed in. It needs its own small task.
- `docs/legal/19-tester-privacy-check.md` row 23 still says the spend and areas stay after sign-out. Not edited here; it can be updated once this lands.
- `STATUS.md` was not edited: the orchestrator lands the work.
