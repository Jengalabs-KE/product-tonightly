# pwfix-phonenewplan

Status: finished

Model and effort: sonnet (claude-sonnet-5-6), medium.

Base: `origin/oracle/stack-1224d` with `origin/claude/pwfix-phoneoffline-n84jbx` merged in first (no conflicts).
Branch: `claude/pwfix-phonenewplan-tn1e7e`.

## What changed (all in `apps/mobile/src/features/`)

- **M6, closing time.** `plan/logic/rules.ts`: at short notice the suggestion now follows the API's own rule (open at
  least 30 minutes, close 5 minutes before the start at the latest). `plan/screens/NewPlan.tsx`: rounding to a quarter
  hour is skipped when it would make the time too soon.
- **M7, people.** `plan/data/people.ts`: a person from a recent plan is offered only if they follow you (read with
  `listFollowers`). Crew members are offered as before. `plan/screens/Members.tsx`: a refusal from the server is shown
  on the "Add people" sheet, which reopens if the people-limit sheet had closed it.
- **M8, Tilly's picks.** New plan has no switch and sends `tillyPicks: false`, as the web does. Pitch shows the picks
  section only when there are picks, with no "once the time is set" line.
- **M10, saving a crew.** New words only, nothing built. Plans tab: "No crews yet. Start a plan and invite your friends
  by link." Who's coming: "No crews yet. Invite friends on the next screen." The same promise was also on
  `me/People.tsx` ("A crew forms when you plan with the same friends"), now "You can start a plan without one and invite
  your friends."
- Tests: new `plan/__tests__/pwfixNewPlan.test.tsx`; `fakePlanApi.ts` gained followers, a refused invite and no crews;
  one line in `screens.test.tsx` now expects `tillyPicks: false`. One line in `plan/README.md`.

## Tests run

Only the plan, me and onboarding feature folders of the phone app. Not the full suite.

New tests before the fix (`pwfixNewPlan`):

```
 Test Files  1 failed (1)
      Tests  12 failed | 1 passed (13)
```

The one that passed checks that a follower is still offered.

After the fix (`npx vitest run src/features/plan src/features/me src/features/onboarding`):

```
 Test Files  26 passed (26)
      Tests  458 passed | 2 skipped (460)
```

Type check (`pnpm run typecheck`): exit 0. Lint (`eslint src/features/plan src/features/me`): exit 0.
The shared packages had to be built one by one first: `turbo` fails in this cloud box with "Exec format error".

## Done when

- M6, the suggested closing time is never already past: done. Tested at 17:40, 18:10, 18:45, 21:45 and 23:00.
- M7, offer only people the server will accept, or show the refusal on the sheet: done, both.
- M8, no promise of Tilly's picks: done.
- M10, no promise of saving a crew, words only: done.
- A test that failed first for each: done.
- Tests of changed files and neighbours, type checks: done.

## Known limits

- The phone cannot tell who joined a crew by link. The server may refuse such a person. On Members the sheet says so.
  On New plan, choosing a whole crew is checked by the server's crew rule, which leaves them out without failing.
- Recent people now come only from followers, so the list is often empty. The share link still works.
- A follower you never shared a plan or crew with is still not offered.
- "1 hour before" can still give a time that is too soon. That is the person's own choice, and the warning shows.
- A plan already made with Tilly's picks on keeps that setting; the phone just no longer promises anything.

## Left

- Not walked in a browser or on a real phone.
- The other pwalk10 majors are not part of this task.
